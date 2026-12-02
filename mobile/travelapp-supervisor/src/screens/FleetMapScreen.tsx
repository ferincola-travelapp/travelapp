import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Linking,
  Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { auth } from '../lib/firebase';
import { subscribeToRealFleet, DriverItem, normalizePhoneForWhatsApp } from '../lib/supervisorService';
import { FleetMapView, FleetVehicle } from '../components/FleetMapView';

function formatLastUpdate(isOnline: boolean, updatedAtMs?: number): string {
  if (!updatedAtMs) return isOnline ? 'En vivo' : 'Desconectado';
  const diffMin = Math.max(0, Math.round((Date.now() - updatedAtMs) / 60000));
  if (isOnline && diffMin < 2) return 'En vivo';
  if (diffMin < 60) return `Hace ${diffMin}m`;
  const diffHr = Math.round(diffMin / 60);
  return isOnline ? `Hace ${diffHr}h` : 'Desconectado';
}

export default function FleetMapScreen({ route, navigation }: any) {
  const insets = useSafeAreaInsets();
  const initialSelectedId = route.params?.driverId || null;
  const appliedInitialRef = useRef(false);
  const [fleet, setFleet] = useState<FleetVehicle[]>([]);
  const [rawDrivers, setRawDrivers] = useState<DriverItem[]>([]);
  const [selectedDriverId, setSelectedDriverId] = useState<string | null>(initialSelectedId);
  const [filter, setFilter] = useState<'all' | 'Activo' | 'En Ruta' | 'Inactivo'>('all');

  // Escuchar conductores reales asignados al supervisor (o todos si es Master Admin)
  useEffect(() => {
    const uid = auth.currentUser?.uid || '';
    const unsub = subscribeToRealFleet(uid, (realDrivers) => {
      setRawDrivers(realDrivers);
      const liveDrivers: FleetVehicle[] = [];
      realDrivers.forEach((d) => {
        if (typeof d.latitude === 'number' && typeof d.longitude === 'number') {
          liveDrivers.push({
            id: d.id,
            name: d.name,
            vehicle: d.vehicle,
            plate: d.plate,
            status: d.status,
            phone: d.phone,
            speed: typeof d.speed === 'number' ? d.speed : 0,
            location: {
              latitude: d.latitude,
              longitude: d.longitude,
            },
            heading: d.heading ?? 0,
            lastUpdate: formatLastUpdate(d.isOnline, d.updatedAtMs),
            vehiclePhotoUrl: d.vehiclePhotoUrl,
            profilePhotoUrl: d.profilePhotoUrl,
            registrationType: d.registrationType,
          });
        }
      });
      setFleet(liveDrivers);
    });

    return () => unsub();
  }, []);

  // Aplicar selección inicial solo una vez para no bloquear cierre o selección manual
  useEffect(() => {
    if (initialSelectedId && !appliedInitialRef.current && fleet.length > 0) {
      appliedInitialRef.current = true;
      const found = fleet.find((d) => d.id === initialSelectedId);
      if (found) setSelectedDriverId(found.id);
    }
  }, [initialSelectedId, fleet]);

  const selectedDriver = selectedDriverId
    ? fleet.find((d) => d.id === selectedDriverId) || null
    : null;

  const filteredDrivers = fleet.filter((d) => {
    if (filter === 'all') return true;
    return d.status === filter;
  });

  const activeCount = fleet.filter((d) => d.status === 'Activo').length;
  const enRutaCount = fleet.filter((d) => d.status === 'En Ruta').length;
  const inactivoCount = fleet.filter((d) => d.status === 'Inactivo').length;

  const handleWhatsApp = (driver: FleetVehicle) => {
    if (!driver.phone) return;
    const cleanPhone = normalizePhoneForWhatsApp(driver.phone);
    if (!cleanPhone) return;
    Linking.openURL(
      `https://wa.me/${cleanPhone}?text=Hola%20${encodeURIComponent(
        driver.name
      )},%20te%20contacto%20desde%20Supervisión%20TravelApp%20sobre%20tu%20móvil%20(${encodeURIComponent(
        driver.vehicle
      )}).`
    ).catch(() => {});
  };

  return (
    <View style={styles.container}>
      {/* Top Header Bar */}
      <View style={[styles.header, { paddingTop: Math.max(insets.top + 10, 44) }]}>
        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
          activeOpacity={0.7}
        >
          <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Geolocalización de Flota</Text>
          <View style={styles.liveBadgeRow}>
            <View style={styles.liveDot} />
            <Text style={styles.headerSub}>
              {activeCount + enRutaCount} móviles conectados en tiempo real
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.refreshBtn}
          onPress={() => setSelectedDriverId(null)}
          activeOpacity={0.7}
        >
          <Ionicons name="scan-outline" size={20} color="#38BDF8" />
        </TouchableOpacity>
      </View>

      {/* Filter Chips Bar */}
      <View style={styles.filterBar}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filterScroll}>
          <TouchableOpacity
            style={[styles.filterChip, filter === 'all' && styles.filterChipActive]}
            onPress={() => setFilter('all')}
          >
            <Text style={[styles.filterText, filter === 'all' && styles.filterTextActive]}>
              Todos ({fleet.length})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterChip, filter === 'Activo' && styles.filterChipActive]}
            onPress={() => setFilter('Activo')}
          >
            <Text style={[styles.filterText, filter === 'Activo' && styles.filterTextActive]}>
              🟢 Disponibles ({activeCount})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterChip, filter === 'En Ruta' && styles.filterChipActive]}
            onPress={() => setFilter('En Ruta')}
          >
            <Text style={[styles.filterText, filter === 'En Ruta' && styles.filterTextActive]}>
              🟡 En Viaje ({enRutaCount})
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[styles.filterChip, filter === 'Inactivo' && styles.filterChipActive]}
            onPress={() => setFilter('Inactivo')}
          >
            <Text style={[styles.filterText, filter === 'Inactivo' && styles.filterTextActive]}>
              ⚪ Inactivos ({inactivoCount})
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </View>

      {/* Map View */}
      <View style={styles.mapContainer}>
        <FleetMapView
          drivers={filteredDrivers}
          selectedDriverId={selectedDriver?.id}
          onSelectDriver={(d) => setSelectedDriverId(d.id)}
          centerCoords={selectedDriver ? selectedDriver.location : null}
        />
        {fleet.length === 0 && (
          <View style={styles.emptyFleetBanner}>
            <Ionicons name="radio-outline" size={18} color="#38BDF8" />
            <Text style={styles.emptyFleetText}>
              0 vehículos con GPS activo. Al iniciar sesión en la app Conductor, circularán en vivo en este mapa.
            </Text>
          </View>
        )}
      </View>

      {/* Floating Selected Driver Card */}
      {selectedDriver && (
        <View style={[styles.driverCard, { bottom: Math.max(insets.bottom + 14, 24) }]}>
          <View style={styles.driverCardHeader}>
            {selectedDriver.vehiclePhotoUrl ? (
              <Image
                source={{ uri: selectedDriver.vehiclePhotoUrl }}
                style={{ width: 52, height: 44, borderRadius: 12, borderWidth: 1, borderColor: '#38BDF8' }}
                resizeMode="cover"
              />
            ) : (
              <View style={styles.driverAvatar}>
                <Ionicons name="car-sport" size={24} color="#38BDF8" />
              </View>
            )}
            <View style={{ flex: 1, marginLeft: 12 }}>
              <Text style={styles.driverName}>{selectedDriver.name}</Text>
              <Text style={styles.driverVehicle}>{selectedDriver.vehicle}</Text>
            </View>
            <TouchableOpacity
              onPress={() => setSelectedDriverId(null)}
              style={styles.closeCardBtn}
            >
              <Ionicons name="close" size={20} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          {/* Quick Metrics */}
          <View style={styles.cardMetricsRow}>
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>ESTADO</Text>
              <Text
                style={[
                  styles.metricValue,
                  {
                    color:
                      selectedDriver.status === 'En Ruta'
                        ? '#F59E0B'
                        : selectedDriver.status === 'Activo'
                        ? '#10B981'
                        : '#94A3B8',
                  },
                ]}
              >
                {selectedDriver.status}
              </Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>VELOCIDAD</Text>
              <Text style={styles.metricValue}>{selectedDriver.speed} km/h</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>ACTUALIZACIÓN</Text>
              <Text style={styles.metricValue}>{selectedDriver.lastUpdate || 'En vivo'}</Text>
            </View>
          </View>

          {/* Action Buttons */}
          <View style={styles.actionButtonsRow}>
            <TouchableOpacity
              style={styles.btnWhatsApp}
              onPress={() => handleWhatsApp(selectedDriver)}
              activeOpacity={0.8}
            >
              <Ionicons name="logo-whatsapp" size={18} color="#FFFFFF" />
              <Text style={styles.btnActionText}>WhatsApp</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.btnDetail}
              onPress={() => {
                const fullDrv = rawDrivers.find((r) => r.id === selectedDriver.id) || selectedDriver;
                navigation.navigate('DriverDetail', { driver: fullDrv });
              }}
              activeOpacity={0.8}
            >
              <Ionicons name="person-circle-outline" size={18} color="#FFFFFF" />
              <Text style={styles.btnActionText}>Ver Ficha Completa</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 48,
    paddingHorizontal: 16,
    paddingBottom: 14,
    backgroundColor: '#0A2A5B',
    borderBottomWidth: 1,
    borderBottomColor: '#071D3F',
  },
  backBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerCenter: {
    flex: 1,
    marginHorizontal: 12,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  liveBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 2,
    gap: 6,
  },
  liveDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#10B981',
  },
  headerSub: {
    color: '#CBD5E1',
    fontSize: 11,
    fontWeight: '600',
  },
  refreshBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.14)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterBar: {
    backgroundColor: '#FFFFFF',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  filterScroll: {
    paddingHorizontal: 16,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  filterChipActive: {
    backgroundColor: '#0284C7',
    borderColor: '#0284C7',
  },
  filterText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '700',
  },
  filterTextActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  mapContainer: {
    flex: 1,
  },
  driverCard: {
    position: 'absolute',
    bottom: 24,
    left: 16,
    right: 16,
    backgroundColor: '#FFFFFF',
    borderRadius: 22,
    padding: 16,
    borderWidth: 1.5,
    borderColor: '#BAE6FD',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
    elevation: 10,
  },
  driverCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  driverAvatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    backgroundColor: '#E0F2FE',
    justifyContent: 'center',
    alignItems: 'center',
  },
  driverName: {
    color: '#0A2A5B',
    fontSize: 15,
    fontWeight: '800',
  },
  driverVehicle: {
    color: '#64748B',
    fontSize: 12,
    marginTop: 2,
  },
  closeCardBtn: {
    padding: 6,
  },
  cardMetricsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: '#F8FAFC',
    borderRadius: 12,
    padding: 10,
    marginVertical: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  metricItem: {
    flex: 1,
    alignItems: 'center',
  },
  metricDivider: {
    width: 1,
    backgroundColor: '#E2E8F0',
  },
  metricLabel: {
    color: '#94A3B8',
    fontSize: 9,
    fontWeight: '800',
  },
  metricValue: {
    color: '#0F172A',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 2,
  },
  actionButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  btnWhatsApp: {
    flex: 1,
    backgroundColor: '#25D366',
    borderRadius: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  btnDetail: {
    flex: 1.2,
    backgroundColor: '#0284C7',
    borderRadius: 12,
    paddingVertical: 11,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 6,
  },
  btnActionText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  emptyFleetBanner: {
    position: 'absolute',
    top: 16,
    left: 16,
    right: 16,
    backgroundColor: 'rgba(255, 255, 255, 0.96)',
    borderRadius: 14,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
  },
  emptyFleetText: {
    flex: 1,
    color: '#0A2A5B',
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '600',
  },
});
