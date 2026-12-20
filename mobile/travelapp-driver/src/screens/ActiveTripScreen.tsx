import React, { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ActivityIndicator, Alert, Switch, Modal, TextInput, Linking, ScrollView, KeyboardAvoidingView, Platform, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { doc, onSnapshot, updateDoc, setDoc, Timestamp, collection, query, orderBy, addDoc, getDocs } from 'firebase/firestore';
import * as Location from 'expo-location';
import { useNavigation, useRoute } from '@react-navigation/native';
import { db, auth } from '../lib/firebase';
import { API_BASE_URL, Colors, GOOGLE_MAPS_KEY } from '../lib/constants';
import { InteractiveMapView } from '../components/InteractiveMapView';
import {
  playSeatbeltSafetyPrompt,
  playCustomVoiceNotification,
  playArrivalPrompt,
  playArrivingSoonPrompt,
  playRouteDeviationPrompt,
} from '../lib/audioService';
import { decodePolyline, distanceToPolylineKm, estimateEtaMinutes, haversineDistanceKm } from '../lib/geoUtils';
import { presentDriverLocalNotification } from '../lib/notificationsService';
import { PanicSosButton } from '../components/PanicSosButton';

const STEPS = [
  { status: 'accepted', label: 'Esperando confirmación de pago', action: 'Esperando pago Mercado Pago...', next: 'on_way' },
  { status: 'on_way', label: 'En camino al pasajero', action: 'Llegué al punto de encuentro', next: 'arrived' },
  { status: 'arrived', label: 'En punto de encuentro', action: 'Iniciar viaje', next: 'in_progress' },
  { status: 'in_progress', label: 'Viaje en curso', action: 'Completar viaje', next: 'completed' },
];

const isUnpaidMp = (t: any): boolean =>
  String(t?.paymentMethod || '').toLowerCase().includes('mercado') && t?.paymentStatus !== 'paid';

const QUICK_REPLIES_DRIVER = [
  '¡Hola! Ya salgo para tu ubicación 🚗',
  'Estoy llegando en 2 minutos 📍',
  'Ya estoy en el punto de encuentro ✅',
  'Hay un poco de tránsito, ya llego 🙏',
];

export default function ActiveTripScreen() {
  const insets = useSafeAreaInsets();
  const modalBottomPad = insets.bottom > 0 ? insets.bottom + 16 : (Platform.OS === 'android' ? 52 : 24);
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { tripId } = route.params;
  const [trip, setTrip] = useState<any>(null);
  const [driverLocation, setDriverLocation] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  // Switch de PIN de 4 dígitos (editable / obligatorio si se activa)
  const [requirePin, setRequirePin] = useState(false);
  const [showPinModal, setShowPinModal] = useState(false);
  const [inputPin, setInputPin] = useState('');
  const pinInitializedRef = useRef(false);
  const tripEndedRef = useRef(false);
  const [checkingMpPayment, setCheckingMpPayment] = useState(false);

  // Configuración dinámica y monitores de seguridad (2 min llegada + desvío)
  const [driverExpCfg, setDriverExpCfg] = useState<any>({
    securityPin: {
      enabled: true,
      requireByDefault: false,
      modalTitle: 'Código de Seguridad de 4 dígitos',
      modalSubtitle: 'Pedile al pasajero el PIN numérico de 4 cifras que figura en su aplicación para iniciar el viaje.',
    },
    arrivingSoonAlert: {
      enabled: true,
      minutesBefore: 2,
      voiceMessage: 'Estás a menos de {eta} minutos del punto de encuentro con {pasajero}.',
    },
    routeDeviationAlert: {
      enabled: true,
      voiceMessage: 'Atención conductor, se detectó un desvío de {km} kilómetros de la ruta recomendada.',
    },
    panicButton: { enabled: true, holdSeconds: 2 },
  });
  const [sharedDeviationCfg, setSharedDeviationCfg] = useState<any>({
    distanceKm: 1.5,
    durationSeconds: 45,
    recipients: 'both',
  });
  const [safetyWarningBanner, setSafetyWarningBanner] = useState<string | null>(null);
  const arrivingSoonNotifiedRef = useRef(false);
  const deviationStartedAtRef = useRef<number | null>(null);
  const deviationAlertedRef = useRef(false);

  // Chat en Vivo con el Pasajero (habilitado tras aceptar el viaje)
  const [showChatModal, setShowChatModal] = useState(false);
  const showChatModalRef = useRef(false);
  const lastReadCountRef = useRef(0);
  const [chatMessages, setChatMessages] = useState<any[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [unreadCount, setUnreadCount] = useState(0);
  const [liveRouteCoords, setLiveRouteCoords] = useState<any[] | null>(null);
  const [trafficAlertBanner, setTrafficAlertBanner] = useState<string | null>(null);
  const [hasSpokenTrafficAlert, setHasSpokenTrafficAlert] = useState(false);
  const lastDirectionsFetchRef = useRef<{ at: number; lat: number; lng: number; status: string } | null>(null);
  const [waitSeconds, setWaitSeconds] = useState(0);
  const [matchedTariff, setMatchedTariff] = useState<any>(null);
  const [actualDistanceKm, setActualDistanceKm] = useState(0);
  const actualDistanceKmRef = useRef(0);
  const lastInProgressCoordsRef = useRef<{ latitude: number; longitude: number } | null>(null);
  const tripStatusRef = useRef<string>('');
  const waitSecondsAtPickupRef = useRef(0);
  const [inProgressSeconds, setInProgressSeconds] = useState(0);
  const [showCashCollectModal, setShowCashCollectModal] = useState(false);
  const [cashCollectedInput, setCashCollectedInput] = useState('');

  useEffect(() => {
    showChatModalRef.current = showChatModal;
  }, [showChatModal]);

  useEffect(() => {
    const st = String(trip?.status || '');
    tripStatusRef.current = st;
    if (st !== 'in_progress') {
      lastInProgressCoordsRef.current = null;
    }
  }, [trip?.status]);

  useEffect(() => {
    if (trip?.status !== 'arrived' || !trip?.arrivedAt) {
      setWaitSeconds(0);
      return;
    }
    const arrivedMs =
      trip.arrivedAt?.toMillis?.() ??
      (trip.arrivedAt?.seconds ? trip.arrivedAt.seconds * 1000 : Date.now());
    const updateWait = () => {
      const nextWait = Math.max(0, Math.floor((Date.now() - arrivedMs) / 1000));
      waitSecondsAtPickupRef.current = nextWait;
      setWaitSeconds(nextWait);
    };
    updateWait();
    const t = setInterval(updateWait, 1000);
    return () => clearInterval(t);
  }, [trip?.status, trip?.arrivedAt]);

  useEffect(() => {
    if (trip?.status !== 'in_progress') {
      setInProgressSeconds(0);
      return;
    }
    const startedMs =
      trip.startedAt?.toMillis?.() ??
      (trip.startedAt?.seconds ? trip.startedAt.seconds * 1000 : Date.now());
    const updateElapsed = () => {
      setInProgressSeconds(Math.max(0, Math.floor((Date.now() - startedMs) / 1000)));
    };
    updateElapsed();
    const t = setInterval(updateElapsed, 1000);
    return () => clearInterval(t);
  }, [trip?.status, trip?.startedAt]);

  useEffect(() => {
    if (!trip?.id) return;
    let cancelled = false;
    const norm = (val: any) =>
      String(val || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    getDocs(collection(db, 'tariffs'))
      .then((snap) => {
        if (cancelled) return;
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() } as any))
          .filter((t) => t.isActive !== false && !String(t.id).endsWith('_active') && (!t.type || t.type === 'mu'));
        const targetCat = norm(trip.serviceType || trip.category || 'estandar');
        const found =
          list.find((t) => norm(t.category) === targetCat) ||
          list.find((t) => norm(t.category).includes('estandar') || norm(t.category).includes('standard')) ||
          list[0] ||
          null;
        setMatchedTariff(found);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [trip?.id, trip?.serviceType]);

  const dynamicFareInfo = useMemo(() => {
    const initialFare = Math.round(Number(trip?.estimatedPrice || trip?.price || 0));
    const toleranceKm = Math.max(0, Number(matchedTariff?.dynamicDistanceToleranceMeters ?? 400)) / 1000;
    const toleranceDurMins = Math.max(0, Number(matchedTariff?.dynamicDurationToleranceMinutes ?? 5));
    const courtesyWaitMins = Math.max(0, Number(matchedTariff?.courtesyTimeMinutes ?? 3));

    const arrivedMs =
      trip?.arrivedAt?.toMillis?.() ??
      (trip?.arrivedAt?.seconds ? trip.arrivedAt.seconds * 1000 : 0);
    const startedMs =
      trip?.startedAt?.toMillis?.() ??
      (trip?.startedAt?.seconds ? trip.startedAt.seconds * 1000 : 0);
    const waitMinsTotal =
      arrivedMs > 0 && startedMs > arrivedMs
        ? (startedMs - arrivedMs) / 60000
        : trip?.status === 'arrived'
          ? waitSeconds / 60
          : waitSecondsAtPickupRef.current / 60;

    const excessWaitMins = Math.max(0, Math.floor(waitMinsTotal - courtesyWaitMins));
    const estDistKm = Number(trip?.estimatedDistanceKm || trip?.routeDistance || 0);
    const estDurMins = Number(trip?.estimatedDurationMins || trip?.routeDuration || 0);
    const actualDurMins = trip?.status === 'in_progress' ? Math.floor(inProgressSeconds / 60) : 0;

    const billableExtraKm =
      estDistKm > 0 && actualDistanceKm - estDistKm > toleranceKm
        ? actualDistanceKm - estDistKm - toleranceKm
        : 0;
    const billableExtraDurMins =
      estDurMins > 0 && actualDurMins - estDurMins > toleranceDurMins
        ? actualDurMins - estDurMins - toleranceDurMins
        : 0;

    const extraWaitArs = Math.round(excessWaitMins * Number(matchedTariff?.waitMinutePrice || 0));
    const extraDistArs = Math.round(billableExtraKm * Number(matchedTariff?.pricePerKm || 0));
    const extraDurArs = Math.round(billableExtraDurMins * Number(matchedTariff?.travelMinutePrice || 0));
    const dynamicExtraArs = extraWaitArs + extraDistArs + extraDurArs;
    const finalDynamicFare = initialFare + dynamicExtraArs;

    return {
      initialFare,
      dynamicExtraArs,
      finalDynamicFare,
    };
  }, [trip, matchedTariff, waitSeconds, inProgressSeconds, actualDistanceKm]);

  useEffect(() => {
    const unsubDriverExp = onSnapshot(doc(db, 'system_config', 'driver_experience'), (snap) => {
      if (snap.exists()) {
        const d = snap.data() || {};
        setDriverExpCfg((prev: any) => ({
          ...prev,
          ...d,
          securityPin: { ...prev.securityPin, ...(d.securityPin || {}) },
          arrivingSoonAlert: { ...prev.arrivingSoonAlert, ...(d.arrivingSoonAlert || {}) },
          routeDeviationAlert: { ...prev.routeDeviationAlert, ...(d.routeDeviationAlert || {}) },
          panicButton: { ...prev.panicButton, ...(d.panicButton || {}) },
        }));
      }
    });

    const unsubSharedExp = onSnapshot(doc(db, 'system_config', 'passenger_experience'), (snap) => {
      if (snap.exists()) {
        const d = snap.data() || {};
        if (d.routeDeviationProtocol) {
          setSharedDeviationCfg(d.routeDeviationProtocol);
        }
        if (d.arrivingSoonAlert?.minutesBefore) {
          setDriverExpCfg((prev: any) => ({
            ...prev,
            arrivingSoonAlert: {
              ...prev.arrivingSoonAlert,
              minutesBefore: prev.arrivingSoonAlert?.minutesBefore || d.arrivingSoonAlert.minutesBefore,
            },
          }));
        }
      }
    });

    tripEndedRef.current = false;
    let interval: ReturnType<typeof setInterval> | null = null;
    let unsubMsgs: () => void = () => {};

    const unsub = onSnapshot(doc(db, 'trips', tripId), snap => {
      if (!snap.exists()) return;
      const data: any = { id: snap.id, ...snap.data() };
      setTrip(data);
      if (!pinInitializedRef.current) {
        pinInitializedRef.current = true;
        if (typeof data.requirePin === 'boolean') {
          setRequirePin(data.requirePin);
        }
      }

      if (data.status === 'cancelled') {
        if (tripEndedRef.current) return;
        tripEndedRef.current = true;
        if (interval) {
          clearInterval(interval);
          interval = null;
        }
        unsub();
        unsubMsgs();
        const uid = auth.currentUser?.uid;
        if (uid) {
          updateDoc(doc(db, 'drivers', uid), { currentTripId: null, updatedAt: Timestamp.now() }).catch(() => {});
          setDoc(doc(db, 'drivers_public', uid), { currentTripId: null, updatedAt: Timestamp.now() }, { merge: true }).catch(() => {});
        }
        if (data.cancelledBy !== 'driver') {
          Alert.alert(
            'Viaje cancelado',
            'El pasajero o la central canceló el viaje.',
            [
              {
                text: 'Volver al Panel',
                onPress: () => navigation.reset({ index: 0, routes: [{ name: 'Dashboard' }] }),
              },
            ],
            { cancelable: false }
          );
        }
        return;
      }

      if (data.status === 'completed') {
        tripEndedRef.current = true;
        if (interval) {
          clearInterval(interval);
          interval = null;
        }
      }

      // Solo avanzar a on_way cuando NO haya un cobro de Mercado Pago pendiente
      if (data.status === 'accepted' && !isUnpaidMp(data)) {
        updateDoc(doc(db, 'trips', tripId), { status: 'on_way', updatedAt: Timestamp.now() }).catch(() => {});
      }
    });

    // Suscripción en tiempo real a los mensajes del viaje
    const qMsgs = query(collection(db, 'trips', tripId, 'messages'), orderBy('createdAt', 'asc'));
    unsubMsgs = onSnapshot(qMsgs, snap => {
      const list = snap.docs.map(d => ({ id: d.id, ...d.data() }));
      setChatMessages(list);
      const passengerMsgs = list.filter((m: any) => m.senderRole === 'passenger');
      if (showChatModalRef.current) {
        lastReadCountRef.current = passengerMsgs.length;
        setUnreadCount(0);
      } else {
        setUnreadCount(Math.max(0, passengerMsgs.length - lastReadCountRef.current));
      }
    });

    // Tracking GPS frecuente (cada 4s) para alimentar aviso 2 min y desvío en ambas apps
    const trackLocation = async () => {
      if (tripEndedRef.current) return;
      try {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
        if (tripEndedRef.current) return;
        const coords = { latitude: loc.coords.latitude, longitude: loc.coords.longitude };
        if (tripStatusRef.current === 'in_progress') {
          if (lastInProgressCoordsRef.current) {
            const stepKm = haversineDistanceKm(lastInProgressCoordsRef.current, coords);
            if (stepKm >= 0.008 && stepKm <= 0.5) {
              actualDistanceKmRef.current += stepKm;
              setActualDistanceKm(actualDistanceKmRef.current);
            }
          }
          lastInProgressCoordsRef.current = coords;
        } else {
          lastInProgressCoordsRef.current = null;
        }
        setDriverLocation(coords);
        await updateDoc(doc(db, 'trips', tripId), { driverLocation: coords });
      } catch {}
    };
    trackLocation();
    interval = setInterval(trackLocation, 4000);

    return () => {
      tripEndedRef.current = true;
      unsubDriverExp();
      unsubSharedExp();
      unsub();
      unsubMsgs();
      if (interval) clearInterval(interval);
    };
  }, [tripId]);

  // Inicializar PIN por defecto si la config del dashboard lo requiere
  useEffect(() => {
    if (
      driverExpCfg?.securityPin?.requireByDefault &&
      trip &&
      typeof trip.requirePin !== 'boolean' &&
      !requirePin
    ) {
      setRequirePin(true);
    }
  }, [driverExpCfg?.securityPin?.requireByDefault, trip?.id]);

  // Monitoreo en vivo de aviso 2 minutos al origen y desvío de recorrido
  useEffect(() => {
    if (!trip || !driverLocation) return;

    // 1. Aviso de llegada al pasajero (2 min editables)
    if (
      trip.status === 'on_way' &&
      driverExpCfg.arrivingSoonAlert?.enabled &&
      !arrivingSoonNotifiedRef.current &&
      trip.originCoords
    ) {
      const distKm = haversineDistanceKm(driverLocation, trip.originCoords);
      const eta = estimateEtaMinutes(distKm);
      const thresholdMin = Number(driverExpCfg.arrivingSoonAlert.minutesBefore || 2);
      if (eta > 0 && eta <= thresholdMin) {
        arrivingSoonNotifiedRef.current = true;
        const paxName = trip.passengerName || trip.userName || 'el pasajero';
        const spoken = String(driverExpCfg.arrivingSoonAlert.voiceMessage || '')
          .replace(/\{eta\}/gi, String(eta))
          .replace(/\{pasajero\}/gi, paxName);
        playArrivingSoonPrompt(spoken);
        presentDriverLocalNotification({
          title: `⏱️ Estás a ${eta} min del pasajero`,
          body: `Próximo al punto de encuentro con ${paxName}.`,
          channelId: 'trip_updates',
        });
      }
    }

    // 2. Monitoreo de desvío de camino recomendado durante el viaje
    if (
      trip.status === 'in_progress' &&
      driverExpCfg.routeDeviationAlert?.enabled &&
      (sharedDeviationCfg.recipients === 'driver' || sharedDeviationCfg.recipients === 'both')
    ) {
      const routePts = liveRouteCoords || (trip.routePolyline ? decodePolyline(trip.routePolyline) : []);
      if (routePts.length > 1) {
        const devKm = distanceToPolylineKm(driverLocation, routePts);
        const limitKm = Number(sharedDeviationCfg.distanceKm || 1.5);
        const holdSec = Number(sharedDeviationCfg.durationSeconds || 45);
        if (devKm >= limitKm) {
          if (!deviationStartedAtRef.current) deviationStartedAtRef.current = Date.now();
          const elapsed = (Date.now() - deviationStartedAtRef.current) / 1000;
          if (elapsed >= holdSec) {
            setSafetyWarningBanner(
              `⚠️ Desvío detectado (${devKm.toFixed(1)} km del recorrido). Mantené la ruta sugerida.`
            );
            if (!deviationAlertedRef.current) {
              deviationAlertedRef.current = true;
              const voiceMsg = String(driverExpCfg.routeDeviationAlert.voiceMessage || '')
                .replace(/\{km\}/gi, devKm.toFixed(1));
              playRouteDeviationPrompt(voiceMsg);
              presentDriverLocalNotification({
                title: '⚠️ Desvío de recorrido detectado',
                body: `Te apartaste ${devKm.toFixed(1)} km de la ruta recomendada.`,
                channelId: 'safety_alerts',
              });
              addDoc(collection(db, 'safety_alerts'), {
                type: 'route_deviation',
                status: 'active',
                tripId,
                driverId: auth.currentUser?.uid || trip?.driverId || '',
                driverName: trip?.driverName || auth.currentUser?.displayName || 'Conductor',
                passengerId: trip?.passengerId || trip?.userId || '',
                passengerName: trip?.passengerName || trip?.userName || 'Pasajero',
                supervisorCode: trip?.supervisorCode || '',
                supervisorId: trip?.supervisorId || '',
                deviationKm: Number(devKm.toFixed(2)),
                location: driverLocation,
                createdAt: Timestamp.now(),
              }).catch(() => {});
            }
          }
        } else {
          deviationStartedAtRef.current = null;
          deviationAlertedRef.current = false;
          setSafetyWarningBanner(null);
        }
      }
    } else {
      setSafetyWarningBanner(null);
    }
  }, [trip?.status, driverLocation?.latitude, driverLocation?.longitude, driverExpCfg, sharedDeviationCfg]);

  // Cálculo de ruta y alerta de tránsito en tiempo real con Google Directions API (throttled 30s / 150m)
  useEffect(() => {
    const fetchTrafficRoute = async () => {
      if (!trip) return;
      const fromCoords = driverLocation || trip?.originCoords;
      const toCoords =
        trip.status === 'on_way' || trip.status === 'accepted'
          ? trip?.originCoords
          : trip?.destinationCoords;

      const oLat = Number(fromCoords?.latitude ?? fromCoords?.lat);
      const oLng = Number(fromCoords?.longitude ?? fromCoords?.lng);
      const dLat = Number(toCoords?.latitude ?? toCoords?.lat);
      const dLng = Number(toCoords?.longitude ?? toCoords?.lng);
      if (!oLat || !oLng || !dLat || !dLng) return;

      const now = Date.now();
      const prev = lastDirectionsFetchRef.current;
      if (
        prev &&
        prev.status === trip.status &&
        now - prev.at < 30000 &&
        haversineDistanceKm({ latitude: prev.lat, longitude: prev.lng }, { latitude: oLat, longitude: oLng }) < 0.15
      ) {
        return;
      }
      lastDirectionsFetchRef.current = { at: now, lat: oLat, lng: oLng, status: trip.status };

      try {
        const url = `https://maps.googleapis.com/maps/api/directions/json?origin=${oLat},${oLng}&destination=${dLat},${dLng}&departure_time=now&traffic_model=best_guess&language=es&key=${GOOGLE_MAPS_KEY}`;
        const res = await fetch(url);
        const json = await res.json();
        if (json.routes && json.routes.length > 0) {
          const routeObj = json.routes[0];
          if (routeObj.overview_polyline?.points) {
            setLiveRouteCoords(decodePolyline(routeObj.overview_polyline.points));
          }
          const leg = routeObj.legs?.[0];
          if (leg?.duration?.value && leg?.duration_in_traffic?.value) {
            const normalSec = leg.duration.value;
            const trafficSec = leg.duration_in_traffic.value;
            const extraMin = Math.round((trafficSec - normalSec) / 60);
            if (extraMin >= 3 || trafficSec > normalSec * 1.25) {
              const msg = `Congestión en ruta (${routeObj.summary || 'vía principal'}): +${Math.max(extraMin, 2)} min de demora por tránsito.`;
              setTrafficAlertBanner(msg);
              if (!hasSpokenTrafficAlert) {
                setHasSpokenTrafficAlert(true);
                playCustomVoiceNotification(`Atención conductor: ${msg}`);
              }
            } else {
              setTrafficAlertBanner(null);
            }
          }
        }
      } catch {}
    };
    fetchTrafficRoute();
  }, [trip?.status, driverLocation?.latitude, driverLocation?.longitude]);

  const isChatAllowed = ['accepted', 'on_way', 'arrived', 'in_progress'].includes(trip?.status);

  const handleOpenChat = async () => {
    if (!isChatAllowed) {
      Alert.alert('Chat no disponible', 'El chat solo está habilitado una vez que aceptaste el viaje.');
      return;
    }
    showChatModalRef.current = true;
    setShowChatModal(true);
    const passengerMsgs = chatMessages.filter((m: any) => m.senderRole === 'passenger');
    lastReadCountRef.current = passengerMsgs.length;
    setUnreadCount(0);
  };

  const handleSendDriverMessage = async (presetText?: string) => {
    const textToSend = (presetText !== undefined ? presetText : chatInput).trim();
    if (!textToSend || !isChatAllowed || !auth.currentUser?.uid) return;
    try {
      if (presetText === undefined) setChatInput('');
      await addDoc(collection(db, 'trips', tripId, 'messages'), {
        text: textToSend,
        senderId: auth.currentUser.uid,
        senderName: trip?.driverName || auth.currentUser.displayName || 'Conductor',
        senderRole: 'driver',
        readByDriver: true,
        readByPassenger: false,
        createdAt: Timestamp.now(),
      });
    } catch {
      Alert.alert('Error', 'No se pudo enviar el mensaje.');
    }
  };

  const handleVerifyMpPayment = async () => {
    if (checkingMpPayment) return;
    setCheckingMpPayment(true);
    try {
      const idToken = await auth.currentUser?.getIdToken().catch(() => null);
      const res = await fetch(
        `${API_BASE_URL}/api/checkout/verify-trip-payment?tripId=${encodeURIComponent(tripId)}`,
        {
          headers: idToken ? { Authorization: `Bearer ${idToken}` } : {},
        }
      );
      const data = await res.json().catch(() => ({}));
      if (res.ok && data?.paid) {
        Alert.alert('¡Pago confirmado!', 'El pago de Mercado Pago se acreditó correctamente. Ya podés iniciar el traslado.');
      } else {
        Alert.alert(
          'Todavía pendiente',
          'El pasajero aún no completó el pago en Mercado Pago. Cuando lo abone se habilitará automáticamente.'
        );
      }
    } catch {
      Alert.alert('Sin conexión', 'No pudimos consultar el estado del pago con el servidor.');
    } finally {
      setCheckingMpPayment(false);
    }
  };

  const advanceStep = async () => {
    const currentStep = STEPS.find(s => s.status === trip?.status);
    if (!currentStep) return;

    // Bloqueo estricto: si el pago es por Mercado Pago, exigir acreditación antes de avanzar cualquier paso
    if (isUnpaidMp(trip)) {
      Alert.alert(
        'Pago pendiente en Mercado Pago',
        'El pasajero todavía no confirmó el pago del viaje. Esperá la confirmación automática antes de ir a buscarlo o iniciar el viaje.',
        [{ text: 'Entendido', style: 'cancel' }]
      );
      return;
    }

    // Si estamos en punto de encuentro e ir a in_progress con PIN activado por el conductor
    if (trip?.status === 'arrived' && requirePin && currentStep.next === 'in_progress') {
      setShowPinModal(true);
      return;
    }

    if (currentStep.next === 'completed') {
      const methodLower = String(trip?.paymentMethod || '').toLowerCase();
      const isCashMethod =
        !methodLower.includes('mercado') &&
        !methodLower.includes('billetera') &&
        !methodLower.includes('wallet');
      if (isCashMethod && dynamicFareInfo.finalDynamicFare > dynamicFareInfo.initialFare) {
        setCashCollectedInput(String(dynamicFareInfo.finalDynamicFare));
        setShowCashCollectModal(true);
        return;
      }
    }

    executeStepAdvance(currentStep.next);
  };

  // Calificación del Pasajero Post-Viaje
  const [showPassengerRatingModal, setShowPassengerRatingModal] = useState(false);
  const [passengerStars, setPassengerStars] = useState(5);
  const [passengerTags, setPassengerTags] = useState<string[]>([]);

  const getTargetNavigationCoords = () => {
    const goingToPickup = trip?.status === 'accepted' || trip?.status === 'on_way';
    const targetCoords = goingToPickup ? trip?.originCoords : trip?.destinationCoords;
    const lat = Number(
      goingToPickup
        ? trip?.originLat ?? targetCoords?.latitude ?? targetCoords?.lat ?? -26.8326
        : trip?.destinationLat ?? targetCoords?.latitude ?? targetCoords?.lat ?? -26.8326
    );
    const lng = Number(
      goingToPickup
        ? trip?.originLng ?? targetCoords?.longitude ?? targetCoords?.lng ?? -65.2038
        : trip?.destinationLng ?? targetCoords?.longitude ?? targetCoords?.lng ?? -65.2038
    );
    return { lat, lng };
  };

  const handleOpenWaze = () => {
    const { lat, lng } = getTargetNavigationCoords();
    const url = `waze://?ll=${lat},${lng}&navigate=yes`;
    Linking.openURL(url).catch(() => {
      Alert.alert('Waze no instalado', 'Abriendo en navegador web...');
      Linking.openURL(`https://waze.com/ul?ll=${lat},${lng}&navigate=yes`);
    });
  };

  const handleOpenGoogleMaps = () => {
    const { lat, lng } = getTargetNavigationCoords();
    const url =
      Platform.OS === 'ios'
        ? `comgooglemaps://?daddr=${lat},${lng}&directionsmode=driving`
        : `google.navigation:q=${lat},${lng}`;
    Linking.openURL(url).catch(() => {
      Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`);
    });
  };

  const executeStepAdvance = async (nextStatus: string, cashCollectedOverride?: number) => {
    if (loading || (nextStatus === 'completed' && trip?.status === 'completed')) return;
    setLoading(true);
    try {
      const update: any = { status: nextStatus, updatedAt: Timestamp.now() };
      if (nextStatus === 'arrived') {
        update.arrivedAt = Timestamp.now();
      } else if (nextStatus === 'in_progress') {
        update.startedAt = Timestamp.now();
      } else if (nextStatus === 'completed') {
        if (isUnpaidMp(trip)) {
          Alert.alert(
            'Pago pendiente en Mercado Pago',
            'Este viaje está configurado con Mercado Pago y el pago todavía no figura acreditado.'
          );
          return;
        }
        const finalPrice = dynamicFareInfo.finalDynamicFare || Number(trip.estimatedPrice || trip.price || 0);
        const driverUid = auth.currentUser?.uid || trip?.driverId;
        const idToken = await auth.currentUser?.getIdToken().catch(() => null);
        let backendOk = false;
        let resErrMsg = '';

        if (idToken) {
          try {
            const res = await fetch(`${API_BASE_URL}/api/trips/complete`, {
              method: 'POST',
              headers: {
                'Content-Type': 'application/json',
                Authorization: `Bearer ${idToken}`,
              },
              body: JSON.stringify({
                tripId,
                finalPrice,
                ...(typeof cashCollectedOverride === 'number'
                  ? { cashCollectedArs: cashCollectedOverride }
                  : {}),
              }),
            });
            backendOk = res.ok;
            if (!res.ok) {
              const errJson = await res.json().catch(() => ({}));
              resErrMsg = errJson?.error || '';
            }
          } catch {}
        }

        if (!backendOk) {
          const isMercadoPagoTrip = String(trip?.paymentMethod || '')
            .toLowerCase()
            .includes('mercado');
          if (isMercadoPagoTrip) {
            Alert.alert(
              'No se pudo cerrar el viaje',
              resErrMsg || 'No se pudo verificar el pago de Mercado Pago con el servidor. Intentá nuevamente en unos segundos.'
            );
            return;
          }

          const isCashTrip =
            !trip?.paymentMethod ||
            String(trip.paymentMethod).toLowerCase() === 'efectivo';
          try {
            await updateDoc(doc(db, 'trips', tripId), {
              status: 'completed',
              completedAt: Timestamp.now(),
              finalPrice,
              ...(isCashTrip ? { paymentStatus: 'paid', paidAt: Timestamp.now() } : {}),
              updatedAt: Timestamp.now(),
            });
          } catch {}
          if (driverUid) {
            setDoc(
              doc(db, 'drivers', driverUid),
              { currentTripId: null, updatedAt: Timestamp.now() },
              { merge: true }
            ).catch(() => {});
          }
          Alert.alert(
            'Sincronización pendiente',
            'El viaje finalizó, pero hubo demora sincronizando tu liquidación con el servidor. Revisá tu billetera en unos minutos.'
          );
        }

        tripEndedRef.current = true;

        if (driverUid) {
          setDoc(
            doc(db, 'drivers_public', driverUid),
            { currentTripId: null, updatedAt: Timestamp.now() },
            { merge: true }
          ).catch(() => {});
        }

        playArrivalPrompt();
        setShowPinModal(false);
        setInputPin('');
        setShowPassengerRatingModal(true);
        return;
      }
      await updateDoc(doc(db, 'trips', tripId), update);
      if (nextStatus === 'in_progress') {
        playSeatbeltSafetyPrompt();
      }
      setShowPinModal(false);
      setInputPin('');
    } catch {
      Alert.alert('Error', 'No se pudo actualizar el estado. Intentá nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  const handleDriverCancelTrip = () => {
    Alert.alert(
      'Cancelar Viaje',
      '¿Estás seguro de que querés cancelar este viaje asignado?',
      [
        { text: 'No, continuar', style: 'cancel' },
        {
          text: 'Sí, cancelar viaje',
          style: 'destructive',
          onPress: async () => {
            tripEndedRef.current = true;
            setLoading(true);
            try {
              await updateDoc(doc(db, 'trips', tripId), {
                status: 'cancelled',
                cancelledBy: 'driver',
                cancelledAt: Timestamp.now(),
                updatedAt: Timestamp.now(),
              });
              const driverUid = auth.currentUser?.uid || trip?.driverId;
              if (driverUid) {
                updateDoc(doc(db, 'drivers', driverUid), {
                  currentTripId: null,
                  updatedAt: Timestamp.now(),
                }).catch(() => {});
                setDoc(
                  doc(db, 'drivers_public', driverUid),
                  { currentTripId: null, updatedAt: Timestamp.now() },
                  { merge: true }
                ).catch(() => {});
              }
              navigation.reset({ index: 0, routes: [{ name: 'Dashboard' }] });
            } catch {
              tripEndedRef.current = false;
              Alert.alert('Error', 'No se pudo cancelar el viaje.');
            } finally {
              setLoading(false);
            }
          },
        },
      ]
    );
  };

  const handleSubmitPassengerRating = async () => {
    try {
      await updateDoc(doc(db, 'trips', tripId), {
        driverRatedPassenger: true,
        passengerRatingByDriver: passengerStars,
        passengerTagsByDriver: passengerTags,
      });
      setShowPassengerRatingModal(false);
      Alert.alert('¡Viaje completado! 🎉', `Calificaste al pasajero con ${passengerStars} ⭐`);
      navigation.navigate('Dashboard');
    } catch {
      navigation.navigate('Dashboard');
    }
  };

  const togglePassengerTag = (tag: string) => {
    if (passengerTags.includes(tag)) {
      setPassengerTags(passengerTags.filter(t => t !== tag));
    } else {
      setPassengerTags([...passengerTags, tag]);
    }
  };

  const handleVerifyPin = () => {
    const cleanInput = inputPin.replace(/\D/g, '').trim();
    if (cleanInput.length !== 4) {
      Alert.alert(
        'Código incompleto',
        'Ingresá el código numérico completo de 4 dígitos del pasajero para iniciar el viaje.'
      );
      return;
    }
    const expectedPin = String(trip?.securityPin || trip?.pin || '').trim();
    if (!expectedPin && trip?.requirePin) {
      Alert.alert(
        'Código no disponible',
        'El PIN del pasajero aún no está disponible. Esperá unos segundos y volvé a intentar.'
      );
      return;
    }
    if ((expectedPin && cleanInput === expectedPin) || (!expectedPin && !trip?.requirePin)) {
      executeStepAdvance('in_progress');
    } else {
      Alert.alert(
        'Código Incorrecto',
        'El código de 4 dígitos no coincide con el del pasajero. Hasta no validarlo no podés iniciar el viaje.'
      );
    }
  };

  if (!trip) return (
    <View style={styles.center}>
      <ActivityIndicator size="large" color={Colors.primary} />
    </View>
  );

  const currentStep = STEPS.find(s => s.status === trip.status) || (trip.status === 'accepted' ? STEPS[0] : undefined);
  const passengerDisplayName = trip.passengerName || trip.userName || 'Pasajero';
  const passengerPhone = trip.passengerPhone || trip.userPhone || '';

  return (
    <View style={styles.container}>
      <InteractiveMapView
        style={styles.map}
        originCoords={driverLocation || trip?.originCoords || { latitude: -26.8326, longitude: -65.2038 }}
        destinationCoords={
          (trip?.status === 'on_way' || trip?.status === 'accepted'
            ? trip?.originCoords
            : trip?.destinationCoords) || null
        }
        routeCoordinates={liveRouteCoords || (trip?.routePolyline ? decodePolyline(trip.routePolyline) : null)}
        reportBtnTop={(insets.top > 0 ? insets.top + 10 : 40) + 64}
      />

      {/* Header + Botón Pánico SOS compacto */}
      <View style={[styles.header, { paddingTop: insets.top > 0 ? insets.top + 10 : 40, zIndex: 30 }]}>
        <View style={[styles.statusDot, { backgroundColor: Colors.success }]} />
        <Text style={[styles.headerTitle, { flex: 1 }]} numberOfLines={1}>
          {currentStep?.label || 'Viaje activo'}
        </Text>
        {driverExpCfg?.panicButton?.enabled !== false && (
          <PanicSosButton
            compact
            holdSeconds={driverExpCfg?.panicButton?.holdSeconds || 2}
            activeTrip={trip}
            currentLocation={driverLocation}
          />
        )}
      </View>

      {trafficAlertBanner && (
        <View style={{
          position: 'absolute',
          top: insets.top > 0 ? insets.top + 60 : 90,
          left: 16,
          right: 16,
          backgroundColor: '#DC2626',
          borderRadius: 14,
          paddingVertical: 10,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          elevation: 6,
        }}>
          <Ionicons name="warning" size={20} color="#FEF08A" />
          <Text style={{ flex: 1, color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
            🚦 {trafficAlertBanner}
          </Text>
        </View>
      )}

      {safetyWarningBanner && (
        <View style={{
          position: 'absolute',
          top: (insets.top > 0 ? insets.top + 60 : 90) + (trafficAlertBanner ? 52 : 0),
          left: 16,
          right: 16,
          backgroundColor: '#B45309',
          borderRadius: 14,
          paddingVertical: 10,
          paddingHorizontal: 14,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
          elevation: 6,
        }}>
          <Ionicons name="alert-circle" size={20} color="#FEF08A" />
          <Text style={{ flex: 1, color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>
            {safetyWarningBanner}
          </Text>
        </View>
      )}

      {/* Panel inferior */}
      <View style={[styles.panel, { maxHeight: '62%', paddingBottom: Math.max(insets.bottom + 14, 24), zIndex: 25 }]}>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ gap: 12 }}>
        {/* Pasajero (con foto), Chat y Llamada */}
        <View style={styles.passengerRow}>
          {trip.passengerPhoto || trip.userPhoto ? (
            <Image
              source={{ uri: trip.passengerPhoto || trip.userPhoto }}
              style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: Colors.primary }}
            />
          ) : (
            <View style={styles.passengerAvatar}>
              <Ionicons name="person" size={22} color={Colors.white} />
            </View>
          )}
          <View style={{ flex: 1 }}>
            <Text style={styles.passengerName}>{passengerDisplayName}</Text>
            <Text style={styles.passengerDest} numberOfLines={1}>📍 {trip.destination}</Text>
          </View>
          {isChatAllowed && (
            <TouchableOpacity style={styles.chatBtn} onPress={handleOpenChat}>
              <Ionicons name="chatbubble-ellipses" size={20} color={Colors.primary} />
              {unreadCount > 0 && (
                <View style={styles.unreadBadge}>
                  <Text style={styles.unreadBadgeText}>{unreadCount}</Text>
                </View>
              )}
            </TouchableOpacity>
          )}
          <TouchableOpacity
            style={styles.callBtn}
            onPress={() => {
              if (!passengerPhone) {
                Alert.alert('Teléfono no disponible', 'Podés escribirle al pasajero por el chat del viaje.');
                return;
              }
              Linking.openURL(`tel:${passengerPhone}`);
            }}
          >
            <Ionicons name="call" size={20} color={Colors.primary} />
          </TouchableOpacity>
        </View>

        {trip.status === 'arrived' && (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FEF3C7', paddingHorizontal: 12, paddingVertical: 6, borderRadius: 10 }}>
            <Ionicons name="time-outline" size={16} color="#B45309" />
            <Text style={{ fontSize: 12, fontWeight: '800', color: '#92400E' }}>
              Espera en punto: {String(Math.floor(waitSeconds / 60)).padStart(2, '0')}:{String(waitSeconds % 60).padStart(2, '0')}
            </Text>
          </View>
        )}

        {/* Botones de Navegación GPS Externa (1 Clic) */}
        <View style={styles.gpsRow}>
          <TouchableOpacity style={styles.wazeBtn} onPress={handleOpenWaze}>
            <Ionicons name="navigate-circle" size={18} color="#059669" />
            <Text style={styles.wazeBtnText}>Abrir en Waze</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.gmapsBtn} onPress={handleOpenGoogleMaps}>
            <Ionicons name="map" size={18} color="#2563EB" />
            <Text style={styles.gmapsBtnText}>Google Maps</Text>
          </TouchableOpacity>
        </View>

        {/* Progreso */}
        <View style={styles.stepsRow}>
          {STEPS.map((step, i) => {
            const currentIdx = STEPS.indexOf(STEPS.find(s => s.status === trip.status)!);
            const isDone = currentIdx > i;
            const isCurrent = step.status === trip.status || (trip.status === 'accepted' && i === 0);
            return (
              <React.Fragment key={step.status}>
                <View style={[styles.stepDot,
                  isDone && styles.stepDotDone,
                  isCurrent && styles.stepDotCurrent,
                ]} />
                {i < STEPS.length - 1 && (
                  <View style={[styles.stepLine, isDone && styles.stepLineDone]} />
                )}
              </React.Fragment>
            );
          })}
        </View>

        {/* Switch de PIN de 4 dígitos (una vez activado por el pasajero/sistema, no se puede desactivar) */}
        {(trip.status === 'arrived' || trip.status === 'on_way' || trip.status === 'accepted') && (
          <View style={styles.pinSwitchContainer}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={styles.pinSwitchTitle}>🔒 Solicitar código de 4 cifras</Text>
              <Text style={styles.pinSwitchSub}>
                {requirePin
                  ? 'Activo: hasta que no ingreses los 4 dígitos del pasajero no inicia el viaje'
                  : 'Activá esta opción para exigir el código numérico de 4 cifras al llegar'}
              </Text>
            </View>
            <Switch
              value={requirePin}
              disabled={trip?.requirePin === true}
              onValueChange={(val) => {
                if (trip?.requirePin === true && !val) return;
                setRequirePin(val);
                updateDoc(doc(db, 'trips', tripId), { requirePin: val }).catch(() => {});
              }}
              trackColor={{ false: Colors.border, true: Colors.primary }}
            />
          </View>
        )}

        {/* Ganancia Neta vs Total a Cobrar y Método de Pago */}
        <View style={styles.earningsRow}>
          <View>
            <Text style={styles.earningsLabel}>
              Tu viaje: ${Number(
                trip.driverNetAmount ||
                  Math.round(
                    Number(trip.estimatedPrice || trip.price || 0) *
                      (1 - Number(trip.driverCommissionPct ?? 15) / 100)
                  )
              ).toLocaleString('es-AR')}
            </Text>
            <Text style={{ fontSize: 11, fontWeight: '700', color: trip.paymentMethod === 'Rewards' ? '#D97706' : Colors.textSecondary }}>
              Pago: {trip.paymentMethod === 'Rewards' ? '✨ Puntos Rewards' : (trip.paymentMethod || 'Efectivo')}
            </Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontSize: 10, fontWeight: '700', color: Colors.textMuted }}>COBRAR</Text>
            <Text style={styles.earnings}>
              ${dynamicFareInfo.finalDynamicFare.toLocaleString('es-AR')}
            </Text>
            {dynamicFareInfo.dynamicExtraArs > 0 && (
              <View style={{ backgroundColor: '#FEF3C7', paddingHorizontal: 7, paddingVertical: 2, borderRadius: 6, marginTop: 2 }}>
                <Text style={{ fontSize: 10, fontWeight: '800', color: '#B45309' }}>
                  +${dynamicFareInfo.dynamicExtraArs.toLocaleString('es-AR')} ajuste dinámico (espera/recorrido)
                </Text>
              </View>
            )}
          </View>
        </View>

        {/* Estado de Pago Mercado Pago (bloqueo estricto previo a buscar/iniciar viaje) */}
        {String(trip.paymentMethod || '').toLowerCase().includes('mercado') && (
          <View
            style={{
              padding: 12,
              borderRadius: 14,
              borderWidth: 1.5,
              borderColor: trip.paymentStatus === 'paid' ? '#86EFAC' : '#FCD34D',
              backgroundColor: trip.paymentStatus === 'paid' ? '#F0FDF4' : '#FFFBEB',
              gap: 8,
            }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Ionicons
                name={trip.paymentStatus === 'paid' ? 'checkmark-circle' : 'time'}
                size={22}
                color={trip.paymentStatus === 'paid' ? '#16A34A' : '#D97706'}
              />
              <View style={{ flex: 1 }}>
                <Text
                  style={{
                    fontSize: 12,
                    fontWeight: '800',
                    color: trip.paymentStatus === 'paid' ? '#15803D' : '#B45309',
                  }}
                >
                  {trip.paymentStatus === 'paid'
                    ? trip.mpSplitApplied || trip.mpSplitConfirmed
                      ? '✅ Pago confirmado en Mercado Pago (Split acreditado)'
                      : '✅ Pago confirmado en Mercado Pago'
                    : '⏳ Esperando pago del pasajero en Mercado Pago'}
                </Text>
                <Text
                  style={{
                    fontSize: 11,
                    color: trip.paymentStatus === 'paid' ? '#166534' : '#92400E',
                    marginTop: 2,
                  }}
                >
                  {trip.paymentStatus === 'paid'
                    ? 'Fondos verificados. Podés ir al punto de encuentro e iniciar el viaje con seguridad.'
                    : 'El pasajero recibió el botón de pago. No te desplaces hasta que figure acreditado aquí.'}
                </Text>
              </View>
            </View>
            {trip.paymentStatus !== 'paid' && (
              <TouchableOpacity
                onPress={handleVerifyMpPayment}
                disabled={checkingMpPayment}
                style={{
                  backgroundColor: '#FEF3C7',
                  borderWidth: 1,
                  borderColor: '#F59E0B',
                  borderRadius: 10,
                  paddingVertical: 8,
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#92400E' }}>
                  {checkingMpPayment ? 'Consultando Mercado Pago...' : 'Verificar pago ahora'}
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {(String(trip.paymentMethod || '').toLowerCase().includes('billetera') ||
          String(trip.paymentMethod || '').toLowerCase().includes('wallet')) && (
          <View
            style={{
              padding: 12,
              borderRadius: 14,
              borderWidth: 1.5,
              borderColor: '#86EFAC',
              backgroundColor: '#F0FDF4',
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
            }}
          >
            <Ionicons name="checkmark-circle" size={22} color="#16A34A" />
            <Text style={{ flex: 1, fontSize: 11, fontWeight: '700', color: '#15803D' }}>
              ✅ Abonado con Billetera TravelCab — El pasajero ya pagó con saldo prepago. Tu ganancia neta se acredita automáticamente al finalizar.
            </Text>
          </View>
        )}

        {/* Botón de avance */}
        {currentStep && (
          <TouchableOpacity
            style={[
              styles.actionBtn,
              currentStep.next === 'completed' && styles.actionBtnComplete,
              isUnpaidMp(trip) && { backgroundColor: '#94A3B8' },
            ]}
            onPress={advanceStep}
            disabled={loading}>
            {loading ? (
              <ActivityIndicator color={Colors.white} />
            ) : (
              <>
                <Ionicons
                  name={
                    isUnpaidMp(trip)
                      ? 'lock-closed'
                      : currentStep.next === 'completed'
                        ? 'checkmark-done'
                        : 'arrow-forward'
                  }
                  size={20} color={Colors.white} />
                <Text style={styles.actionBtnText}>
                  {isUnpaidMp(trip)
                    ? 'Esperando pago Mercado Pago...'
                    : currentStep.action}
                </Text>
              </>
            )}
          </TouchableOpacity>
        )}

        {/* Opción para que el conductor cancele antes de iniciar el viaje */}
        {['accepted', 'on_way', 'arrived'].includes(trip.status) && (
          <TouchableOpacity
            style={{ marginTop: 6, paddingVertical: 10, alignItems: 'center' }}
            onPress={handleDriverCancelTrip}
            disabled={loading}
          >
            <Text style={{ color: '#EF4444', fontSize: 13, fontWeight: '700' }}>
              Cancelar viaje asignado
            </Text>
          </TouchableOpacity>
        )}
        </ScrollView>

        {/* Modal de Verificación Obligatoria de PIN (4 dígitos numéricos) */}
        <Modal visible={showPinModal} transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <View style={styles.modalContent}>
              <Ionicons name="shield-checkmark" size={48} color={Colors.primary} />
              <Text style={styles.modalTitle}>
                {driverExpCfg?.securityPin?.modalTitle || 'Código de Seguridad de 4 dígitos'}
              </Text>
              <Text style={styles.modalSub}>
                {driverExpCfg?.securityPin?.modalSubtitle ||
                  'Solicitá el PIN numérico de 4 dígitos que figura en el celular del pasajero. Es obligatorio para iniciar:'}
              </Text>

              <TextInput
                style={styles.pinInput}
                keyboardType="number-pad"
                maxLength={4}
                placeholder="••••"
                placeholderTextColor={Colors.textMuted}
                value={inputPin}
                onChangeText={(txt) => setInputPin(txt.replace(/\D/g, '').slice(0, 4))}
              />

              <View style={styles.modalBtnsRow}>
                <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowPinModal(false)}>
                  <Text style={styles.modalCancelText}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[
                    styles.modalConfirmBtn,
                    inputPin.replace(/\D/g, '').length !== 4 && { opacity: 0.5 },
                  ]}
                  onPress={handleVerifyPin}
                >
                  <Text style={styles.modalConfirmText}>Verificar & Iniciar</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Modal de Cobro Efectivo con Ajuste Dinámico y Deuda Parcial */}
        <Modal
          visible={showCashCollectModal}
          transparent
          animationType="slide"
          onRequestClose={() => setShowCashCollectModal(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalContent}>
              <Ionicons name="cash-outline" size={44} color="#15803D" />
              <Text style={styles.modalTitle}>Importe Cobrado en Efectivo</Text>
              <Text style={styles.modalSub}>
                Tarifa inicial: ${dynamicFareInfo.initialFare.toLocaleString('es-AR')} ARS · Tarifa dinámica actualizada: ${dynamicFareInfo.finalDynamicFare.toLocaleString('es-AR')} ARS
              </Text>

              <TextInput
                style={styles.pinInput}
                keyboardType="numeric"
                placeholder="Importe recibido"
                placeholderTextColor={Colors.textMuted}
                value={cashCollectedInput}
                onChangeText={(txt) => setCashCollectedInput(txt.replace(/[^0-9]/g, ''))}
              />

              <TouchableOpacity
                onPress={() => setCashCollectedInput(String(dynamicFareInfo.initialFare))}
                style={{
                  backgroundColor: '#FEF3C7',
                  borderWidth: 1,
                  borderColor: '#F59E0B',
                  borderRadius: 10,
                  paddingHorizontal: 12,
                  paddingVertical: 8,
                  marginBottom: 8,
                  width: '100%',
                  alignItems: 'center',
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '700', color: '#92400E' }}>
                  Solo pagó monto inicial (${dynamicFareInfo.initialFare.toLocaleString('es-AR')})
                </Text>
              </TouchableOpacity>

              <Text style={{ fontSize: 11, color: Colors.textSecondary, textAlign: 'center', marginBottom: 12 }}>
                Si cobrás menos de ${dynamicFareInfo.finalDynamicFare.toLocaleString('es-AR')}, la diferencia se acredita en tu saldo de comisión y se registra como saldo pendiente en la cuenta del pasajero.
              </Text>

              <View style={styles.modalBtnsRow}>
                <TouchableOpacity style={styles.modalCancelBtn} onPress={() => setShowCashCollectModal(false)}>
                  <Text style={styles.modalCancelText}>Volver</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.modalConfirmBtn}
                  onPress={() => {
                    const parsedAmount = Number(cashCollectedInput);
                    if (cashCollectedInput.trim() === '' || Number.isNaN(parsedAmount) || parsedAmount < 0) {
                      Alert.alert('Importe inválido', 'Ingresá un monto válido mayor o igual a 0.');
                      return;
                    }
                    setShowCashCollectModal(false);
                    executeStepAdvance('completed', parsedAmount);
                  }}
                >
                  <Text style={styles.modalConfirmText}>Confirmar & Finalizar</Text>
                </TouchableOpacity>
              </View>
            </View>
          </View>
        </Modal>

        {/* Modal de Chat en Vivo */}
        <Modal visible={showChatModal} transparent animationType="slide" onRequestClose={() => { showChatModalRef.current = false; setShowChatModal(false); }}>
          <KeyboardAvoidingView
            style={styles.modalBackdrop}
            behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          >
            <View style={[styles.modalContent, { maxHeight: '85%', padding: 18, paddingBottom: modalBottomPad, alignItems: 'stretch' }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: Colors.border, paddingBottom: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  <View style={styles.passengerAvatar}>
                    <Ionicons name="person" size={18} color={Colors.white} />
                  </View>
                  <View>
                    <Text style={{ fontSize: 16, fontWeight: '800', color: Colors.textPrimary }}>{passengerDisplayName}</Text>
                    <Text style={{ fontSize: 11, color: Colors.success, fontWeight: '600' }}>● Chat del viaje activo</Text>
                  </View>
                </View>
                <TouchableOpacity onPress={() => { showChatModalRef.current = false; setShowChatModal(false); setChatInput(''); }}>
                  <Ionicons name="close-circle" size={28} color={Colors.textMuted} />
                </TouchableOpacity>
              </View>

              {/* Respuestas rápidas del conductor */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ maxHeight: 40, marginVertical: 6 }} contentContainerStyle={{ gap: 8, alignItems: 'center' }}>
                {QUICK_REPLIES_DRIVER.map(reply => (
                  <TouchableOpacity
                    key={reply}
                    style={styles.quickReplyChip}
                    onPress={() => handleSendDriverMessage(reply)}
                  >
                    <Text style={styles.quickReplyText}>{reply}</Text>
                  </TouchableOpacity>
                ))}
              </ScrollView>

              {/* Lista de mensajes */}
              <ScrollView style={{ maxHeight: 300, marginVertical: 6 }} contentContainerStyle={{ gap: 10, paddingVertical: 8 }}>
                {chatMessages.length === 0 ? (
                  <Text style={{ textAlign: 'center', color: Colors.textMuted, fontSize: 13, marginVertical: 24 }}>
                    Aún no hay mensajes. Usá una respuesta rápida o escribile a {passengerDisplayName}.
                  </Text>
                ) : (
                  chatMessages.map((msg: any) => {
                    const isMe = msg.senderRole === 'driver' || msg.senderId === auth.currentUser?.uid;
                    return (
                      <View
                        key={msg.id}
                        style={[
                          styles.msgBubble,
                          isMe ? styles.msgBubbleMe : styles.msgBubbleOther,
                        ]}
                      >
                        <Text style={[styles.msgText, isMe && { color: Colors.white }]}>{msg.text}</Text>
                      </View>
                    );
                  })
                )}
              </ScrollView>

              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 4 }}>
                <TextInput
                  style={styles.chatInputBox}
                  placeholder="Escribir mensaje al pasajero..."
                  placeholderTextColor={Colors.textMuted}
                  value={chatInput}
                  onChangeText={setChatInput}
                />
                <TouchableOpacity style={styles.chatSendBtn} onPress={() => handleSendDriverMessage()}>
                  <Ionicons name="send" size={18} color={Colors.white} />
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Modal de Calificación al Pasajero Post-Viaje */}
        <Modal visible={showPassengerRatingModal} transparent animationType="slide">
          <View style={styles.modalBackdrop}>
            <View style={[styles.modalContent, { paddingBottom: modalBottomPad }]}>
              <Ionicons name="star" size={54} color="#F59E0B" />
              <Text style={styles.modalTitle}>¿Qué tal fue el pasajero?</Text>
              <Text style={styles.modalSub}>Calificá tu experiencia con {passengerDisplayName}:</Text>

              {/* Estrellas */}
              <View style={styles.starsRow}>
                {[1, 2, 3, 4, 5].map(star => (
                  <TouchableOpacity key={star} onPress={() => setPassengerStars(star)}>
                    <Ionicons
                      name={star <= passengerStars ? 'star' : 'star-outline'}
                      size={36}
                      color={star <= passengerStars ? '#F59E0B' : Colors.border}
                    />
                  </TouchableOpacity>
                ))}
              </View>

              {/* Tags de comportamiento */}
              <View style={styles.tagsGrid}>
                {['Puntual ⏱️', 'Respetuoso 😊', 'Buena comunicación 📱', 'Dejó propina 💵'].map(tag => {
                  const active = passengerTags.includes(tag);
                  return (
                    <TouchableOpacity
                      key={tag}
                      style={[styles.tagChip, active && styles.tagChipActive]}
                      onPress={() => togglePassengerTag(tag)}
                    >
                      <Text style={[styles.tagChipText, active && styles.tagChipTextActive]}>{tag}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <TouchableOpacity style={styles.modalConfirmBtn} onPress={handleSubmitPassengerRating}>
                <Text style={styles.modalConfirmText}>Enviar Calificación</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  map: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  driverMarker: {
    backgroundColor: Colors.primary, width: 38, height: 38, borderRadius: 19,
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: Colors.white,
  },
  header: {
    position: 'absolute', top: 0, left: 0, right: 0,
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingTop: 12, paddingHorizontal: 20, paddingBottom: 16,
    backgroundColor: Colors.white,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.08, elevation: 4,
  },
  statusDot: { width: 10, height: 10, borderRadius: 5 },
  headerTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  panel: {
    position: 'absolute', bottom: 0, left: 0, right: 0,
    backgroundColor: Colors.white, borderTopLeftRadius: 28, borderTopRightRadius: 28,
    padding: 24, paddingBottom: 44, gap: 14,
    shadowColor: '#000', shadowOffset: { width: 0, height: -4 }, shadowOpacity: 0.1, elevation: 10,
  },
  passengerRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  passengerAvatar: {
    width: 44, height: 44, borderRadius: 22,
    backgroundColor: Colors.primary, alignItems: 'center', justifyContent: 'center',
  },
  passengerName: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  passengerDest: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  chatBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: Colors.primary + '15', alignItems: 'center', justifyContent: 'center',
    position: 'relative',
  },
  unreadBadge: {
    position: 'absolute', top: -2, right: -2,
    backgroundColor: '#EF4444', borderRadius: 10, minWidth: 18, height: 18,
    alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
  },
  unreadBadgeText: { color: '#FFF', fontSize: 10, fontWeight: '800' },
  callBtn: {
    width: 40, height: 40, borderRadius: 20,
    backgroundColor: Colors.primary + '15', alignItems: 'center', justifyContent: 'center',
  },
  quickReplyChip: {
    backgroundColor: '#EFF6FF', borderWidth: 1, borderColor: '#BFDBFE',
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 16,
  },
  quickReplyText: { fontSize: 12, fontWeight: '600', color: '#1D4ED8' },
  msgBubble: {
    maxWidth: '82%', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16,
  },
  msgBubbleMe: {
    alignSelf: 'flex-end', backgroundColor: Colors.primary, borderBottomRightRadius: 4,
  },
  msgBubbleOther: {
    alignSelf: 'flex-start', backgroundColor: '#F1F5F9', borderBottomLeftRadius: 4,
  },
  msgText: { fontSize: 14, color: Colors.textPrimary },
  chatInputBox: {
    flex: 1, backgroundColor: Colors.background, borderRadius: 14,
    paddingHorizontal: 14, paddingVertical: 10, fontSize: 14, color: Colors.textPrimary,
    borderWidth: 1, borderColor: Colors.border,
  },
  chatSendBtn: {
    width: 44, height: 44, borderRadius: 14, backgroundColor: Colors.primary,
    alignItems: 'center', justifyContent: 'center',
  },
  
  gpsRow: { flexDirection: 'row', gap: 10 },
  wazeBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: '#ECFDF5', paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: '#A7F3D0',
  },
  wazeBtnText: { fontSize: 12, fontWeight: '700', color: '#047857' },
  gmapsBtn: {
    flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6,
    backgroundColor: '#EFF6FF', paddingVertical: 10, borderRadius: 12, borderWidth: 1, borderColor: '#BFDBFE',
  },
  gmapsBtnText: { fontSize: 12, fontWeight: '700', color: '#1D4ED8' },

  stepsRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  stepDot: { width: 14, height: 14, borderRadius: 7, backgroundColor: Colors.border },
  stepDotDone: { backgroundColor: Colors.success },
  stepDotCurrent: { backgroundColor: Colors.primary, width: 18, height: 18, borderRadius: 9 },
  stepLine: { flex: 1, height: 3, backgroundColor: Colors.border },
  stepLineDone: { backgroundColor: Colors.success },
  earningsRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  earningsLabel: { fontSize: 14, color: Colors.textSecondary },
  earnings: { fontSize: 22, fontWeight: '800', color: Colors.primary },
  actionBtn: {
    backgroundColor: Colors.primary, borderRadius: 16, paddingVertical: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
  },
  actionBtnComplete: { backgroundColor: Colors.success },
  actionBtnText: { color: Colors.white, fontSize: 16, fontWeight: '700' },
  pinSwitchContainer: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#F8FAFC', borderRadius: 14, padding: 12, borderWidth: 1, borderColor: '#E2E8F0',
  },
  pinSwitchTitle: { fontSize: 13, fontWeight: '700', color: Colors.textPrimary },
  pinSwitchSub: { fontSize: 11, color: Colors.textSecondary, marginTop: 2 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: {
    backgroundColor: Colors.white, borderRadius: 24, padding: 24, width: '100%', alignItems: 'center', gap: 12,
  },
  modalTitle: { fontSize: 18, fontWeight: '800', color: Colors.textPrimary },
  modalSub: { fontSize: 13, color: Colors.textSecondary, textAlign: 'center' },
  pinInput: {
    width: '60%', backgroundColor: Colors.background, borderRadius: 14, paddingVertical: 14,
    textAlign: 'center', fontSize: 24, fontWeight: '800', color: Colors.textPrimary,
    letterSpacing: 8, borderWidth: 2, borderColor: Colors.primary, marginVertical: 8,
  },
  modalBtnsRow: { flexDirection: 'row', gap: 12, width: '100%', marginTop: 8 },
  modalCancelBtn: { flex: 1, paddingVertical: 14, borderRadius: 12, alignItems: 'center', borderWidth: 1, borderColor: Colors.border },
  modalCancelText: { fontSize: 14, fontWeight: '700', color: Colors.textSecondary },
  modalConfirmBtn: { flex: 1.5, backgroundColor: Colors.primary, paddingVertical: 14, borderRadius: 12, alignItems: 'center', width: '100%' },
  modalConfirmText: { fontSize: 14, fontWeight: '700', color: Colors.white },
  
  starsRow: { flexDirection: 'row', gap: 8, marginVertical: 6 },
  tagsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, width: '100%', marginVertical: 4 },
  tagChip: {
    backgroundColor: Colors.background, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12,
    borderWidth: 1, borderColor: Colors.border,
  },
  tagChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  tagChipText: { fontSize: 12, fontWeight: '600', color: Colors.textPrimary },
  tagChipTextActive: { color: Colors.white },
});


