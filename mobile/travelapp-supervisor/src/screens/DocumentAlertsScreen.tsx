import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity, Alert, Linking, ActivityIndicator } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { auth } from '../lib/firebase';
import { normalizePhoneForWhatsApp, subscribeToRealFleet } from '../lib/supervisorService';

interface RealAlertItem {
  id: string;
  driverName: string;
  driverPhone: string;
  documentType: string;
  expiryDate: string;
  daysLeft: number;
  status: 'critical' | 'warning' | 'ok';
}

export default function DocumentAlertsScreen({ navigation }: any) {
  const insets = useSafeAreaInsets();
  const [alerts, setAlerts] = useState<RealAlertItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const uid = auth.currentUser?.uid || '';
    const unsub = subscribeToRealFleet(uid, (drivers) => {
      const computedAlerts: RealAlertItem[] = [];
      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

      drivers.forEach((drv) => {
        const checkDoc = (docType: string, dateStr?: string) => {
          if (!dateStr) return;
          let exp: Date;
          if (/^\d{4}-\d{2}-\d{2}$/.test(dateStr.trim())) {
            const [y, m, d] = dateStr.trim().split('-').map(Number);
            exp = new Date(y, m - 1, d);
          } else {
            exp = new Date(dateStr);
          }
          if (isNaN(exp.getTime())) return;

          const diffMs = exp.getTime() - today.getTime();
          const daysLeft = Math.round(diffMs / (1000 * 60 * 60 * 24));

          let status: 'critical' | 'warning' | 'ok' = 'ok';
          if (daysLeft <= 5) {
            status = 'critical';
          } else if (daysLeft <= 20) {
            status = 'warning';
          }

          if (daysLeft <= 30) {
            computedAlerts.push({
              id: `${drv.id}-${docType}`,
              driverName: drv.name,
              driverPhone: drv.phone,
              documentType: docType,
              expiryDate: dateStr,
              daysLeft,
              status,
            });
          }
        };

        checkDoc('Seguro Comercial Automotor', drv.insuranceExpiry);
        checkDoc('Licencia de Conducir', drv.licenseExpiry);
        checkDoc('Revisión Técnica / RTO', drv.rtoExpiry);
      });

      // Ordenar por urgencia (menos días primero)
      computedAlerts.sort((a, b) => a.daysLeft - b.daysLeft);

      setAlerts(computedAlerts);
      setLoading(false);
    });

    return () => unsub();
  }, []);

  const handleNotify = (item: RealAlertItem) => {
    if (item.driverPhone) {
      const cleanPhone = normalizePhoneForWhatsApp(item.driverPhone);
      if (!cleanPhone) return;
      const expiryPhrase =
        item.daysLeft < 0
          ? `venció el ${item.expiryDate} (hace ${Math.abs(item.daysLeft)} días)`
          : `vence el ${item.expiryDate} (en ${item.daysLeft} días)`;
      Linking.openURL(
        `https://wa.me/${cleanPhone}?text=Hola%20${encodeURIComponent(
          item.driverName
        )},%20te%20escribo%20desde%20Supervisión%20TravelApp%20para%20recordarte%20que%20tu%20${encodeURIComponent(
          item.documentType
        )}%20${encodeURIComponent(expiryPhrase)}.%20Por%20favor%20gestioná%20la%20renovación.`
      ).catch(() => {});
    } else {
      Alert.alert(
        'Sin Teléfono',
        `El chofer ${item.driverName} no tiene teléfono registrado en el sistema.`
      );
    }
  };

  return (
    <View style={styles.container}>
      {/* Top Navigation */}
      <View style={[styles.navBar, { paddingTop: Math.max(insets.top + 8, 24) }]}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#0A2A5B" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Semáforo de Documentación</Text>
      </View>

      <Text style={styles.headerSub}>Control preventivo de seguros, licencias y RTO de la flota</Text>

      {loading ? (
        <View style={styles.centerContainer}>
          <ActivityIndicator size="large" color="#F59E0B" />
          <Text style={styles.loadingText}>Verificando documentación de flota...</Text>
        </View>
      ) : alerts.length === 0 ? (
        <View style={styles.emptyContainer}>
          <View style={styles.okIconBox}>
            <Ionicons name="shield-checkmark" size={48} color="#10B981" />
          </View>
          <Text style={styles.okTitle}>Flota al Día 🟢</Text>
          <Text style={styles.okSub}>
            No hay alertas de vencimientos pendientes ni documentos vencidos en este momento.
          </Text>
        </View>
      ) : (
        <FlatList
          data={alerts}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => {
            const isCritical = item.status === 'critical';
            const isWarning = item.status === 'warning';
            const color = isCritical ? '#EF4444' : isWarning ? '#F59E0B' : '#10B981';

            return (
              <View style={[styles.card, { borderColor: color }]}>
                <View style={styles.cardHeader}>
                  <View style={styles.statusIndicator}>
                    <View style={[styles.dot, { backgroundColor: color }]} />
                    <Text style={[styles.statusTag, { color }]}>
                      {item.daysLeft < 0
                        ? '🔴 Documento Vencido'
                        : isCritical
                        ? '🔴 Vence Próximamente (Urgente)'
                        : isWarning
                        ? '🟡 Vence en menos de 20 días'
                        : '🟢 Vence en menos de 30 días'}
                    </Text>
                  </View>
                  <Text style={styles.daysText}>
                    {item.daysLeft < 0 ? `Vencido hace ${Math.abs(item.daysLeft)}d` : `${item.daysLeft} días restantes`}
                  </Text>
                </View>

                <Text style={styles.driverName}>{item.driverName}</Text>
                <Text style={styles.docType}>{item.documentType}</Text>
                <Text style={styles.expiry}>Fecha de Vencimiento: {item.expiryDate}</Text>

                <TouchableOpacity
                  style={[styles.notifyBtn, { backgroundColor: isCritical ? '#EF4444' : '#0284C7' }]}
                  onPress={() => handleNotify(item)}
                  activeOpacity={0.8}
                >
                  <Ionicons name="logo-whatsapp" size={16} color="#FFFFFF" />
                  <Text style={styles.notifyBtnText}>Recordar por WhatsApp</Text>
                </TouchableOpacity>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC', paddingHorizontal: 16 },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 6,
  },
  backBtn: {
    padding: 8,
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  headerTitle: { color: '#0A2A5B', fontSize: 19, fontWeight: '900' },
  headerSub: { color: '#64748B', fontSize: 12, marginBottom: 16, marginTop: 2 },
  list: { paddingBottom: 32 },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 16,
    marginBottom: 12,
    borderWidth: 1.5,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.04,
    shadowRadius: 6,
    elevation: 2,
  },
  cardHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  statusIndicator: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  statusTag: { fontSize: 11, fontWeight: '800' },
  daysText: { color: '#475569', fontSize: 11, fontWeight: '700' },
  driverName: { color: '#0F172A', fontSize: 16, fontWeight: '800', marginTop: 4 },
  docType: { color: '#475569', fontSize: 13, marginTop: 2 },
  expiry: { color: '#64748B', fontSize: 11, marginTop: 4, marginBottom: 12 },
  notifyBtn: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingVertical: 11, borderRadius: 12 },
  notifyBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  centerContainer: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: '#64748B', fontSize: 13, marginTop: 12 },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 32,
  },
  okIconBox: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: '#ECFDF5',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#A7F3D0',
  },
  okTitle: { color: '#059669', fontSize: 18, fontWeight: '900', marginBottom: 6 },
  okSub: { color: '#64748B', fontSize: 13, textAlign: 'center', lineHeight: 20 },
});
