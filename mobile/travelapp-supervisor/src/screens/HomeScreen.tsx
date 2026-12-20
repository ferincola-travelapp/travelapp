import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Modal,
  Image,
  ActivityIndicator,
  Share,
  Alert,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { signOut } from 'firebase/auth';
import { doc, deleteDoc, onSnapshot, setDoc, addDoc, collection } from 'firebase/firestore';
import { auth, db } from '../lib/firebase';
import { clearSupervisorPushToken } from '../lib/notificationsService';
import {
  getOrInitSupervisorProfile,
  subscribeToRealFleet,
  SupervisorData,
  FleetMetrics,
  DriverItem,
} from '../lib/supervisorService';

export default function HomeScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [qrModalOpen, setQrModalOpen] = useState(false);
  const [qrLoading, setQrLoading] = useState(true);

  // Perfil del supervisor
  const [supervisor, setSupervisor] = useState<SupervisorData>({
    uid: auth.currentUser?.uid || '',
    name: auth.currentUser?.displayName || auth.currentUser?.email?.split('@')[0] || 'Supervisor',
    email: auth.currentUser?.email || '',
    phone: '',
    supervisorCode: 'CARGANDO...',
    downloadUrl: 'https://travelapp.ar/descargas/conductores',
    qrImageUrl: '',
    photoUrl: auth.currentUser?.photoURL || '',
    isAdmin: false,
  });

  // Métricas 100% REALES de Firestore (inician en 0)
  const [metrics, setMetrics] = useState<FleetMetrics>({
    totalRecruited: 0,
    activeDriversToday: 0,
    fleetRevenueMonth: 0,
    companyFee: 0,
    supervisorCommission: 0,
  });

  const [drivers, setDrivers] = useState<DriverItem[]>([]);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const supDocPhotoRef = useRef<string>('');
  const userDocPhotoRef = useRef<string>('');

  // 1. Cargar perfil real del supervisor + escuchar foto de perfil en tiempo real
  useEffect(() => {
    let isMounted = true;
    const pickValidPhoto = (...candidates: unknown[]) =>
      candidates
        .find((c): c is string => typeof c === 'string' && /^(https?:\/\/|data:image\/)/i.test(c.trim()))
        ?.trim() || '';

    const applySyncedPhoto = () => {
      if (!isMounted) return;
      const merged = pickValidPhoto(
        supDocPhotoRef.current,
        userDocPhotoRef.current,
        auth.currentUser?.photoURL
      );
      if (merged) {
        setSupervisor((prev) => (prev.photoUrl === merged ? prev : { ...prev, photoUrl: merged }));
      }
    };

    const uid = auth.currentUser?.uid || '';
    const unsubUser = uid
      ? onSnapshot(
          doc(db, 'users', uid),
          (snap) => {
            if (!snap.exists()) return;
            const uData = snap.data();
            userDocPhotoRef.current = pickValidPhoto(
              uData.photoURL,
              uData.photoUrl,
              uData.profilePhotoUrl,
              uData.profilePhoto,
              uData.avatar,
              uData.avatarUrl
            );
            applySyncedPhoto();
          },
          () => {}
        )
      : () => {};

    const unsubSup = uid
      ? onSnapshot(
          doc(db, 'supervisors', uid),
          (snap) => {
            if (!snap.exists()) return;
            const sData = snap.data();
            supDocPhotoRef.current = pickValidPhoto(
              sData.photoURL,
              sData.photoUrl,
              sData.profilePhotoUrl,
              sData.profilePhoto,
              sData.avatar,
              sData.avatarUrl
            );
            applySyncedPhoto();
          },
          () => {}
        )
      : () => {};

    (async () => {
      try {
        const prof = await getOrInitSupervisorProfile();
        if (prof && isMounted) {
          if (prof.photoUrl) supDocPhotoRef.current = prof.photoUrl;
          setSupervisor(prof);
          applySyncedPhoto();
        }
      } catch (err: any) {
        if (err?.message === 'SUPERVISOR_PENDING') {
          Alert.alert(
            'Solicitud en Revisión',
            'Tu alta como Supervisor está pendiente de habilitación por RRHH.'
          );
          await signOut(auth).catch(() => {});
          return;
        }
        if (err?.message === 'UNAUTHORIZED_ROLE' || err?.message === 'SUPERVISOR_SUSPENDED') {
          Alert.alert(
            'Acceso Restringido',
            'Tu cuenta no posee permisos activos de Supervisión de Flota.'
          );
          await signOut(auth).catch(() => {});
          return;
        }
        console.warn('Error cargando perfil de supervisor:', err);
      } finally {
        if (isMounted) setLoadingProfile(false);
      }
    })();

    return () => {
      isMounted = false;
      unsubUser();
      unsubSup();
    };
  }, []);

  // 2. Suscribirse a la flota real de Firestore
  useEffect(() => {
    const uid = auth.currentUser?.uid || '';
    const unsub = subscribeToRealFleet(uid, (realDrivers, realMetrics) => {
      setDrivers(realDrivers);
      setMetrics(realMetrics);
    });

    return () => unsub();
  }, []);

  // Compartir enlace con código único
  const handleShareLink = async () => {
    try {
      await Share.share({
        title: 'Alta de Conductor - TravelApp',
        message: `¡Hola! Descargá la app de conductores de TravelApp y quedá asignado a mi equipo con el código oficial ${supervisor.supervisorCode}:\n${supervisor.downloadUrl}`,
      });
    } catch (e) {
      console.warn('Share error:', e);
    }
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Eliminar Cuenta Definitivamente',
      '¿Estás seguro de que deseás eliminar tu cuenta de Supervisor y tus datos asociados? Esta acción es permanente.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar Mi Cuenta',
          style: 'destructive',
          onPress: async () => {
            try {
              const current = auth.currentUser;
              if (current) {
                const uid = current.uid;
                const now = Date.now();
                await Promise.all([
                  clearSupervisorPushToken(uid),
                  setDoc(
                    doc(db, 'users', uid),
                    {
                      deletionRequested: true,
                      deletionRequestedAt: now,
                      updatedAt: now,
                    },
                    { merge: true }
                  ).catch(() => {}),
                  setDoc(
                    doc(db, 'supervisors', uid),
                    {
                      deletionRequested: true,
                      deletionRequestedAt: now,
                      updatedAt: now,
                    },
                    { merge: true }
                  ).catch(() => {}),
                  addDoc(collection(db, 'leads'), {
                    type: 'derechos_arco_supresion',
                    app: 'travelapp_supervisor',
                    uid,
                    email: current.email || '',
                    createdAt: now,
                  }).catch(() => {}),
                ]);
                await current.delete();
              }
            } catch (e: any) {
              Alert.alert(
                'Seguridad de Cuenta',
                'Para eliminar tu cuenta definitivamente, cerrá sesión, volvé a ingresar y repetí la operación, o gestioná la baja desde nuestra web.',
                [
                  { text: 'Cerrar', style: 'cancel' },
                  {
                    text: 'Gestionar en Web',
                    onPress: () => Linking.openURL('https://travelapp.ar/eliminacion-de-datos').catch(() => {}),
                  },
                ]
              );
            }
          },
        },
      ]
    );
  };

  const handleLogout = () => {
    Alert.alert('Cuenta de Supervisión', 'Seleccioná una acción para tu sesión actual:', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Eliminar Cuenta',
        style: 'destructive',
        onPress: handleDeleteAccount,
      },
      {
        text: 'Cerrar Sesión',
        onPress: async () => {
          const uid = auth.currentUser?.uid;
          if (uid) {
            await clearSupervisorPushToken(uid).catch(() => {});
          }
          await signOut(auth).catch(() => {});
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 28, 36) }}
      showsVerticalScrollIndicator={false}
    >
      {/* Header Navy Corporativo Amigable */}
      <View style={[styles.heroHeader, { paddingTop: Math.max(insets.top + 14, 44) }]}>
        <View style={styles.header}>
          {supervisor.photoUrl ? (
            <Image
              source={{ uri: supervisor.photoUrl }}
              style={{
                width: 46,
                height: 46,
                borderRadius: 23,
                borderWidth: 2,
                borderColor: '#FDE68A',
                marginRight: 12,
              }}
            />
          ) : null}
          <View style={{ flex: 1, marginRight: 12 }}>
            <View style={styles.badgePill}>
              <Ionicons name="shield-checkmark" size={12} color="#FDE68A" />
              <Text style={styles.badge}>SUPERVISOR DE FLOTA</Text>
            </View>
            <Text style={styles.greeting} numberOfLines={1}>
              ¡Hola, {supervisor.name}!
            </Text>
            <Text style={styles.subgreeting}>
              Código Único:{' '}
              <Text style={{ color: '#FDE68A', fontWeight: '900' }}>{supervisor.supervisorCode}</Text>
            </Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 8 }}>
            <TouchableOpacity
              style={styles.qrButton}
              onPress={() => setQrModalOpen(true)}
              activeOpacity={0.8}
            >
              <Ionicons name="qr-code-outline" size={21} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.qrButton}
              onPress={handleLogout}
              activeOpacity={0.8}
            >
              <Ionicons name="log-out-outline" size={21} color="#E2E8F0" />
            </TouchableOpacity>
          </View>
        </View>
      </View>

      <View style={styles.content}>
        {/* KPI Balance Card (100% Real) */}
        <View style={styles.balanceCard}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Text style={styles.balanceLabel}>MI COMISIÓN ACUMULADA (MES)</Text>
            <View style={styles.commissionPill}>
              <Text style={styles.commissionPillText}>Sobre Comisión</Text>
            </View>
          </View>
          <Text style={styles.balanceAmount}>
            ${metrics.supervisorCommission.toLocaleString('es-AR')}
          </Text>
          <Text style={styles.balanceDetail}>
            Calculado sobre Fee Empresa (${metrics.companyFee.toLocaleString('es-AR')})
          </Text>

          <TouchableOpacity
            style={styles.actionBtn}
            onPress={() => navigation.navigate('WalletSupervisor', { metrics })}
            activeOpacity={0.85}
          >
            <Ionicons name="wallet-outline" size={17} color="#FFFFFF" />
            <Text style={styles.actionBtnText}>Solicitar Retiro de Haberes</Text>
          </TouchableOpacity>
        </View>

        {/* Stats Grid (100% Real) */}
        <View style={styles.grid}>
          <View style={styles.card}>
            <View style={[styles.statIconBox, { backgroundColor: '#ECFDF5' }]}>
              <Ionicons name="car-sport" size={20} color="#059669" />
            </View>
            <Text style={styles.cardValue}>
              {metrics.activeDriversToday} / {metrics.totalRecruited}
            </Text>
            <Text style={styles.cardLabel}>Choferes Activos Hoy</Text>
          </View>

          <View style={styles.card}>
            <View style={[styles.statIconBox, { backgroundColor: '#EFF6FF' }]}>
              <Ionicons name="cash" size={20} color="#0284C7" />
            </View>
            <Text style={styles.cardValue}>
              ${(metrics.fleetRevenueMonth / 1000).toFixed(0)}k
            </Text>
            <Text style={styles.cardLabel}>Recaudación del Mes</Text>
          </View>
        </View>

        {/* Hero Banner: Geolocalización en Tiempo Real */}
        <TouchableOpacity
          style={styles.mapHeroCard}
          onPress={() => navigation.navigate('FleetMap')}
          activeOpacity={0.85}
        >
          <View style={styles.mapHeroHeader}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
              <View style={styles.mapHeroIconBox}>
                <Ionicons name="map" size={24} color="#0284C7" />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.mapHeroTitle}>Geolocalización de Flota</Text>
                <Text style={styles.mapHeroSub}>Monitoreo satelital y rutas en vivo</Text>
              </View>
            </View>
            <View style={styles.mapLiveBadge}>
              <View style={styles.livePulseDot} />
              <Text style={styles.mapLiveText}>EN VIVO</Text>
            </View>
          </View>
          <View style={styles.mapHeroFooter}>
            <Text style={styles.mapHeroCta}>
              {metrics.activeDriversToday > 0
                ? `Ver ${metrics.activeDriversToday} choferes en mapa`
                : 'Abrir Mapa de Flota'}
            </Text>
            <Ionicons name="arrow-forward" size={16} color="#0284C7" />
          </View>
        </TouchableOpacity>

        {/* Action Quick Links */}
        <Text style={styles.sectionTitle}>Gestión de Flota</Text>

        <TouchableOpacity
          style={styles.menuRow}
          onPress={() => navigation.navigate('DriversList', { drivers })}
          activeOpacity={0.8}
        >
          <View style={[styles.menuIconContainer, { backgroundColor: '#EFF6FF' }]}>
            <Ionicons name="people" size={22} color="#2563EB" />
          </View>
          <View style={styles.menuTextContainer}>
            <Text style={styles.menuTitle}>Conductores a Cargo ({metrics.totalRecruited})</Text>
            <Text style={styles.menuSubtitle}>Ver choferes, saldos y viajes realizados</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.menuRow}
          onPress={() => navigation.navigate('DocumentAlerts', { drivers })}
          activeOpacity={0.8}
        >
          <View style={[styles.menuIconContainer, { backgroundColor: '#FFFBEB' }]}>
            <Ionicons name="alert-circle" size={22} color="#D97706" />
          </View>
          <View style={styles.menuTextContainer}>
            <Text style={styles.menuTitle}>Semáforo de Vencimientos</Text>
            <Text style={styles.menuSubtitle}>Control de licencias, seguros y RTO</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.menuRow}
          onPress={() => navigation.navigate('Messaging', { totalDrivers: metrics.totalRecruited })}
          activeOpacity={0.8}
        >
          <View style={[styles.menuIconContainer, { backgroundColor: '#FAF5FF' }]}>
            <Ionicons name="chatbubbles" size={22} color="#9333EA" />
          </View>
          <View style={styles.menuTextContainer}>
            <Text style={styles.menuTitle}>Centro de Mensajería</Text>
            <Text style={styles.menuSubtitle}>Enviar avisos broadcast a tu flota</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
        </TouchableOpacity>

        <Text style={styles.sectionTitle}>Legales & Privacidad</Text>

        <TouchableOpacity
          style={styles.menuRow}
          onPress={() => Linking.openURL('https://travelapp.ar/terminos/travelcab').catch(() => {})}
          activeOpacity={0.8}
        >
          <View style={[styles.menuIconContainer, { backgroundColor: '#F1F5F9' }]}>
            <Ionicons name="document-text-outline" size={22} color="#0A2A5B" />
          </View>
          <View style={styles.menuTextContainer}>
            <Text style={styles.menuTitle}>Términos y Condiciones</Text>
            <Text style={styles.menuSubtitle}>Condiciones de uso de TravelCab Flota</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.menuRow}
          onPress={() => Linking.openURL('https://travelapp.ar/privacidad/travelcab').catch(() => {})}
          activeOpacity={0.8}
        >
          <View style={[styles.menuIconContainer, { backgroundColor: '#F1F5F9' }]}>
            <Ionicons name="lock-closed-outline" size={22} color="#0A2A5B" />
          </View>
          <View style={styles.menuTextContainer}>
            <Text style={styles.menuTitle}>Política de Privacidad</Text>
            <Text style={styles.menuSubtitle}>Protección de datos personales (Ley 25.326)</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.menuRow, { borderColor: '#FECACA', backgroundColor: '#FEF2F2' }]}
          onPress={handleDeleteAccount}
          activeOpacity={0.8}
        >
          <View style={[styles.menuIconContainer, { backgroundColor: '#FEE2E2' }]}>
            <Ionicons name="trash-outline" size={22} color="#DC2626" />
          </View>
          <View style={styles.menuTextContainer}>
            <Text style={[styles.menuTitle, { color: '#DC2626' }]}>Eliminar mi cuenta y datos</Text>
            <Text style={styles.menuSubtitle}>Baja definitiva de cuenta y datos personales</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color="#DC2626" />
        </TouchableOpacity>
      </View>

      {/* QR & Código Único Modal 100% REAL */}
      <Modal
        visible={qrModalOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setQrModalOpen(false)}
      >
        <View style={styles.modalBg}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>QR Único de Alta</Text>
                <Text style={styles.modalSub}>
                  Los choferes que escaneen este código o abran el link quedarán asignados a tu
                  supervisión.
                </Text>
              </View>
            </View>

            {/* QR Real Generado */}
            <View style={styles.qrContainer}>
              {supervisor.qrImageUrl ? (
                <View style={{ width: 220, height: 220, justifyContent: 'center', alignItems: 'center' }}>
                  {qrLoading && (
                    <ActivityIndicator size="small" color="#F59E0B" style={{ position: 'absolute' }} />
                  )}
                  <Image
                    source={{ uri: supervisor.qrImageUrl }}
                    style={{ width: 220, height: 220, borderRadius: 12 }}
                    onLoadEnd={() => setQrLoading(false)}
                    resizeMode="contain"
                  />
                </View>
              ) : (
                <View style={{ width: 220, height: 220, justifyContent: 'center', alignItems: 'center' }}>
                  <ActivityIndicator size="large" color="#F59E0B" />
                </View>
              )}
            </View>

            {/* Código Único del Supervisor */}
            <View style={styles.codeBadge}>
              <Text style={styles.codeLabel}>CÓDIGO ÚNICO DE SUPERVISOR</Text>
              <Text style={styles.codeText}>{supervisor.supervisorCode}</Text>
            </View>

            <Text style={styles.urlText} numberOfLines={1}>
              {supervisor.downloadUrl}
            </Text>

            {/* Botones de acción */}
            <View style={styles.modalActionsRow}>
              <TouchableOpacity
                style={styles.shareBtn}
                onPress={handleShareLink}
                activeOpacity={0.8}
              >
                <Ionicons name="share-social-outline" size={18} color="#FFFFFF" />
                <Text style={styles.shareBtnText}>Compartir Enlace</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.closeBtn}
                onPress={() => setQrModalOpen(false)}
                activeOpacity={0.8}
              >
                <Text style={styles.closeBtnText}>Cerrar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  heroHeader: {
    backgroundColor: '#0A2A5B',
    paddingHorizontal: 20,
    paddingBottom: 28,
    borderBottomLeftRadius: 28,
    borderBottomRightRadius: 28,
  },
  content: { paddingHorizontal: 18, marginTop: -12 },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  badgePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(255,255,255,0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12,
    marginBottom: 6,
  },
  badge: { color: '#FDE68A', fontSize: 10, fontWeight: '800', letterSpacing: 0.8 },
  greeting: { color: '#FFFFFF', fontSize: 22, fontWeight: '900' },
  subgreeting: { color: '#CBD5E1', fontSize: 12, marginTop: 3 },
  qrButton: {
    backgroundColor: 'rgba(255,255,255,0.14)',
    padding: 11,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  balanceCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 16,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.08,
    shadowRadius: 12,
    elevation: 4,
  },
  balanceLabel: { color: '#64748B', fontSize: 10, fontWeight: '800', letterSpacing: 0.6 },
  commissionPill: {
    backgroundColor: '#ECFDF5',
    borderWidth: 1,
    borderColor: '#A7F3D0',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
  },
  commissionPillText: { color: '#059669', fontSize: 10, fontWeight: '800' },
  balanceAmount: { color: '#0A2A5B', fontSize: 34, fontWeight: '900', marginVertical: 4 },
  balanceDetail: { color: '#475569', fontSize: 12, marginBottom: 16 },
  actionBtn: {
    backgroundColor: '#0284C7',
    borderRadius: 14,
    paddingVertical: 13,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  grid: { flexDirection: 'row', gap: 12, marginBottom: 18 },
  card: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  statIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardValue: { color: '#0F172A', fontSize: 20, fontWeight: '900', marginTop: 10 },
  cardLabel: { color: '#64748B', fontSize: 11, fontWeight: '600', marginTop: 2 },
  sectionTitle: { color: '#0F172A', fontSize: 16, fontWeight: '800', marginBottom: 12 },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    padding: 15,
    borderRadius: 18,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  menuIconContainer: {
    width: 44,
    height: 44,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 14,
  },
  menuTextContainer: { flex: 1 },
  menuTitle: { color: '#0F172A', fontSize: 14, fontWeight: '800' },
  menuSubtitle: { color: '#64748B', fontSize: 11, marginTop: 2 },
  mapHeroCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 18,
    borderWidth: 1.5,
    borderColor: '#BAE6FD',
    marginBottom: 22,
    shadowColor: '#0284C7',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    elevation: 3,
  },
  mapHeroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  mapHeroIconBox: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#E0F2FE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  mapHeroTitle: { color: '#0A2A5B', fontSize: 16, fontWeight: '900' },
  mapHeroSub: { color: '#64748B', fontSize: 11, marginTop: 2 },
  mapLiveBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#ECFDF5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    gap: 5,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  livePulseDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981' },
  mapLiveText: { color: '#059669', fontSize: 9, fontWeight: '900', letterSpacing: 0.5 },
  mapHeroFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  mapHeroCta: { color: '#0284C7', fontSize: 13, fontWeight: '800' },

  // Modal QR
  modalBg: {
    flex: 1,
    backgroundColor: 'rgba(10, 42, 91, 0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 24,
    padding: 24,
    width: '100%',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  modalHeader: { marginBottom: 16 },
  modalTitle: { color: '#0A2A5B', fontSize: 19, fontWeight: '900', textAlign: 'center', marginBottom: 6 },
  modalSub: { color: '#64748B', fontSize: 12, textAlign: 'center', lineHeight: 18 },
  qrContainer: {
    backgroundColor: '#F8FAFC',
    padding: 14,
    borderRadius: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  codeBadge: {
    backgroundColor: '#FFFBEB',
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 18,
    alignItems: 'center',
    marginBottom: 8,
    borderWidth: 1,
    borderColor: '#FDE68A',
    width: '100%',
  },
  codeLabel: { color: '#92400E', fontSize: 9, fontWeight: '800', letterSpacing: 1, marginBottom: 2 },
  codeText: { color: '#B45309', fontWeight: '900', fontSize: 18, letterSpacing: 1.5 },
  urlText: { color: '#64748B', fontSize: 11, marginBottom: 18, textAlign: 'center' },
  modalActionsRow: { flexDirection: 'row', gap: 10, width: '100%' },
  shareBtn: {
    flex: 1,
    backgroundColor: '#FF5A19',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 13,
    borderRadius: 14,
  },
  shareBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  closeBtn: {
    backgroundColor: '#F1F5F9',
    paddingVertical: 13,
    paddingHorizontal: 20,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  closeBtnText: { color: '#475569', fontWeight: '800', fontSize: 13 },
});
