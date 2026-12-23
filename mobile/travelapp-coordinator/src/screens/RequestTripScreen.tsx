import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, TextInput,
  ScrollView, Alert, ActivityIndicator,
} from 'react-native';
import * as Location from 'expo-location';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { collection, addDoc, Timestamp } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { Colors, GOOGLE_MAPS_KEY } from '../lib/constants';
import {
  buildGeocodeUrl,
  buildPlacesAutocompleteUrl,
  formatDistanceMeters,
  GeoPoint,
  pickBiasCoords,
  sortPredictionsByProximity,
  URBAN_BIAS_RADIUS_METERS,
} from '../lib/placeSearch';

const SERVICES = [
  { id: 'travelcab', label: 'TravelCab', icon: 'car', desc: 'Viaje estándar', basePrice: 800 },
  { id: 'travelcab_plus', label: 'TravelCab Plus', icon: 'car-sport', desc: 'Mayor comodidad', basePrice: 1200 },
  { id: 'travelcab_xl', label: 'TravelCab XL', icon: 'bus', desc: 'Vehículo grande', basePrice: 1500 },
];

export default function RequestTripScreen() {
  const navigation = useNavigation<any>();
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [originCoords, setOriginCoords] = useState<GeoPoint | null>(null);
  const [destinationCoords, setDestinationCoords] = useState<GeoPoint | null>(null);
  const [deviceGpsCoords, setDeviceGpsCoords] = useState<GeoPoint | null>(null);
  const [originSuggestions, setOriginSuggestions] = useState<any[]>([]);
  const [destSuggestions, setDestSuggestions] = useState<any[]>([]);
  const [activeField, setActiveField] = useState<'origin' | 'destination' | null>(null);
  const searchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestSeqRef = useRef(0);
  const [selectedService, setSelectedService] = useState('travelcab');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let mounted = true;
    const loadDeviceLocation = async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') return;
        let loc: Location.LocationObject | null = null;
        try {
          loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        } catch {
          loc = await Location.getLastKnownPositionAsync({ maxAge: 120000 });
        }
        if (mounted && loc) {
          setDeviceGpsCoords({ latitude: loc.coords.latitude, longitude: loc.coords.longitude });
        }
      } catch {}
    };
    loadDeviceLocation();
    return () => {
      mounted = false;
      if (searchTimerRef.current) clearTimeout(searchTimerRef.current);
    };
  }, []);

  const fetchSuggestions = (text: string, field: 'origin' | 'destination') => {
    if (field === 'origin') {
      setOrigin(text);
      setOriginCoords(null);
    } else {
      setDestination(text);
      setDestinationCoords(null);
    }

    if (searchTimerRef.current) clearTimeout(searchTimerRef.current);

    if (!text || text.trim().length < 3) {
      requestSeqRef.current += 1;
      if (field === 'origin') setOriginSuggestions([]);
      else setDestSuggestions([]);
      return;
    }

    const reqId = ++requestSeqRef.current;
    searchTimerRef.current = setTimeout(async () => {
      try {
        const biasCoords = pickBiasCoords(deviceGpsCoords, originCoords);
        const url = buildPlacesAutocompleteUrl({
          input: text.trim(),
          apiKey: GOOGLE_MAPS_KEY,
          biasCoords,
          radiusMeters: URBAN_BIAS_RADIUS_METERS,
        });
        const res = await fetch(url);
        const data = await res.json();
        if (reqId !== requestSeqRef.current) return;
        const sorted = Array.isArray(data.predictions)
          ? sortPredictionsByProximity(data.predictions, 35000).slice(0, 6)
          : [];
        if (field === 'origin') setOriginSuggestions(sorted);
        else setDestSuggestions(sorted);
      } catch {
        if (reqId !== requestSeqRef.current) return;
        if (field === 'origin') setOriginSuggestions([]);
        else setDestSuggestions([]);
      }
    }, 320);
  };

  const handleSelectPlace = async (item: any, field: 'origin' | 'destination') => {
    if (field === 'origin') {
      setOrigin(item.description);
      setOriginSuggestions([]);
    } else {
      setDestination(item.description);
      setDestSuggestions([]);
    }
    setActiveField(null);

    try {
      let resolved: GeoPoint | null = null;
      if (item.place_id) {
        const detRes = await fetch(
          `https://maps.googleapis.com/maps/api/place/details/json?place_id=${item.place_id}&fields=geometry&key=${GOOGLE_MAPS_KEY}`
        );
        const detData = await detRes.json();
        const loc = detData.result?.geometry?.location;
        if (loc) resolved = { latitude: loc.lat, longitude: loc.lng };
      }
      if (!resolved) {
        const geoRes = await fetch(
          buildGeocodeUrl({
            address: item.description,
            apiKey: GOOGLE_MAPS_KEY,
            biasCoords: pickBiasCoords(deviceGpsCoords, originCoords),
          })
        );
        const geoData = await geoRes.json();
        const loc = geoData.results?.[0]?.geometry?.location;
        if (loc) resolved = { latitude: loc.lat, longitude: loc.lng };
      }
      if (resolved) {
        if (field === 'origin') setOriginCoords(resolved);
        else setDestinationCoords(resolved);
      }
    } catch {}
  };

  const selected = SERVICES.find(s => s.id === selectedService)!;

  const handleRequest = async () => {
    if (!origin || !destination) {
      return Alert.alert('Campos requeridos', 'Ingresá origen y destino.');
    }
    setLoading(true);
    try {
      const user = auth.currentUser!;
      const docRef = await addDoc(collection(db, 'trips'), {
        userId: user.uid,
        userName: user.displayName || user.email,
        origin,
        destination,
        ...(originCoords ? { originCoords } : {}),
        ...(destinationCoords ? { destinationCoords } : {}),
        serviceType: selectedService,
        estimatedPrice: selected.basePrice,
        status: 'searching',
        channel: 'app_client',
        createdAt: Timestamp.now(),
      });
      navigation.navigate('TripTracking', { tripId: docRef.id });
    } catch (err) {
      Alert.alert('Error', 'No se pudo crear el viaje. Intentá nuevamente.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Solicitar viaje</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {/* Origen / Destino */}
        <View style={styles.card}>
          <View style={styles.locationRow}>
            <View style={styles.dotGreen} />
            <TextInput
              style={styles.locationInput}
              placeholder="Desde... (tu ubicación actual)"
              placeholderTextColor={Colors.textMuted}
              value={origin}
              onFocus={() => setActiveField('origin')}
              onChangeText={(txt) => fetchSuggestions(txt, 'origin')}
            />
            {origin.length > 0 && (
              <TouchableOpacity onPress={() => { setOrigin(''); setOriginCoords(null); setOriginSuggestions([]); }}>
                <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>
          {activeField === 'origin' && originSuggestions.length > 0 && (
            <View style={styles.suggestionsList}>
              {originSuggestions.map((item) => (
                <TouchableOpacity
                  key={item.place_id}
                  style={styles.suggestionRow}
                  onPress={() => handleSelectPlace(item, 'origin')}
                >
                  <Ionicons name="location-outline" size={16} color={Colors.textSecondary} />
                  <Text style={styles.suggestionText} numberOfLines={1}>{item.description}</Text>
                  {typeof item.distance_meters === 'number' && (
                    <Text style={styles.suggestionDist}>{formatDistanceMeters(item.distance_meters)}</Text>
                  )}
                </TouchableOpacity>
              ))}
            </View>
          )}
          <View style={styles.divider} />
          <View style={styles.locationRow}>
            <View style={styles.dotRed} />
            <TextInput
              style={styles.locationInput}
              placeholder="¿A dónde vas?"
              placeholderTextColor={Colors.textMuted}
              value={destination}
              onFocus={() => setActiveField('destination')}
              onChangeText={(txt) => fetchSuggestions(txt, 'destination')}
            />
            {destination.length > 0 && (
              <TouchableOpacity onPress={() => { setDestination(''); setDestinationCoords(null); setDestSuggestions([]); }}>
                <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>
          {activeField === 'destination' && destSuggestions.length > 0 && (
            <View style={styles.suggestionsList}>
              {destSuggestions.map((item) => (
                <TouchableOpacity
                  key={item.place_id}
                  style={styles.suggestionRow}
                  onPress={() => handleSelectPlace(item, 'destination')}
                >
                  <Ionicons name="location-outline" size={16} color={Colors.textSecondary} />
                  <Text style={styles.suggestionText} numberOfLines={1}>{item.description}</Text>
                  {typeof item.distance_meters === 'number' && (
                    <Text style={styles.suggestionDist}>{formatDistanceMeters(item.distance_meters)}</Text>
                  )}
                </TouchableOpacity>
              ))}
            </View>
          )}
        </View>

        {/* Tipo de servicio */}
        <Text style={styles.sectionTitle}>Tipo de servicio</Text>
        {SERVICES.map(service => (
          <TouchableOpacity
            key={service.id}
            style={[styles.serviceCard, selectedService === service.id && styles.serviceCardSelected]}
            onPress={() => setSelectedService(service.id)}>
            <View style={[styles.serviceIcon, { backgroundColor: selectedService === service.id ? Colors.primary : Colors.background }]}>
              <Ionicons name={service.icon as any} size={24} color={selectedService === service.id ? Colors.white : Colors.textSecondary} />
            </View>
            <View style={styles.serviceInfo}>
              <Text style={[styles.serviceLabel, selectedService === service.id && styles.serviceTextActive]}>
                {service.label}
              </Text>
              <Text style={styles.serviceDesc}>{service.desc}</Text>
            </View>
            <Text style={[styles.servicePrice, selectedService === service.id && styles.serviceTextActive]}>
              ${service.basePrice}
            </Text>
          </TouchableOpacity>
        ))}

        {/* Resumen */}
        <View style={styles.summaryCard}>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Servicio</Text>
            <Text style={styles.summaryValue}>{selected.label}</Text>
          </View>
          <View style={styles.summaryRow}>
            <Text style={styles.summaryLabel}>Precio estimado</Text>
            <Text style={[styles.summaryValue, { color: Colors.primary, fontWeight: '700' }]}>
              ${selected.basePrice} ARS
            </Text>
          </View>
          <Text style={styles.summaryNote}>* El precio puede variar según la distancia y disponibilidad</Text>
        </View>

        {/* Botón */}
        <TouchableOpacity style={styles.button} onPress={handleRequest} disabled={loading}>
          {loading ? (
            <ActivityIndicator color={Colors.white} />
          ) : (
            <>
              <Ionicons name="car" size={20} color={Colors.white} />
              <Text style={styles.buttonText}>Buscar conductor</Text>
            </>
          )}
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 56, paddingHorizontal: 20, paddingBottom: 16,
    backgroundColor: Colors.white,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, elevation: 3,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: Colors.textPrimary },
  content: { padding: 20, gap: 16, paddingBottom: 40 },
  card: {
    backgroundColor: Colors.white, borderRadius: 16, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, elevation: 2,
  },
  locationRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8 },
  dotGreen: { width: 12, height: 12, borderRadius: 6, backgroundColor: Colors.success },
  dotRed: { width: 12, height: 12, borderRadius: 6, backgroundColor: Colors.danger },
  locationInput: { flex: 1, fontSize: 15, color: Colors.textPrimary },
  divider: { height: 1, backgroundColor: Colors.border, marginLeft: 24 },
  suggestionsList: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    marginTop: 4,
    paddingTop: 4,
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  suggestionText: { flex: 1, fontSize: 13, color: Colors.textPrimary },
  suggestionDist: { fontSize: 11, color: Colors.textMuted, fontWeight: '600' },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: Colors.textPrimary },
  serviceCard: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.white, borderRadius: 14, padding: 16,
    borderWidth: 2, borderColor: Colors.border,
  },
  serviceCardSelected: { borderColor: Colors.primary },
  serviceIcon: { width: 48, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  serviceInfo: { flex: 1 },
  serviceLabel: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  serviceDesc: { fontSize: 12, color: Colors.textSecondary, marginTop: 2 },
  servicePrice: { fontSize: 16, fontWeight: '600', color: Colors.textPrimary },
  serviceTextActive: { color: Colors.primary },
  summaryCard: {
    backgroundColor: Colors.white, borderRadius: 14, padding: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.06, elevation: 2,
  },
  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 8 },
  summaryLabel: { color: Colors.textSecondary, fontSize: 14 },
  summaryValue: { fontSize: 14, color: Colors.textPrimary },
  summaryNote: { fontSize: 11, color: Colors.textMuted, marginTop: 4 },
  button: {
    backgroundColor: Colors.primary, borderRadius: 16, paddingVertical: 18,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10,
  },
  buttonText: { color: Colors.white, fontSize: 17, fontWeight: '700' },
});
