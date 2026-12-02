import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, ActivityIndicator, TextInput } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { collection, query, where, orderBy, doc, getDoc, setDoc, addDoc, serverTimestamp, onSnapshot } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { subscribeToRealFleet, FleetMetrics } from '../lib/supervisorService';

interface PayoutItem {
  id: string;
  shortId: string;
  amount: number;
  status: string;
  date: string;
  cbuAlias?: string;
}

export default function WalletSupervisorScreen({ route, navigation }: any) {
  const insets = useSafeAreaInsets();
  const [metrics, setMetrics] = useState<FleetMetrics>(
    route.params?.metrics || {
      totalRecruited: 0,
      activeDriversToday: 0,
      fleetRevenueMonth: 0,
      companyFee: 0,
      supervisorCommission: 0,
    }
  );

  const [payouts, setPayouts] = useState<PayoutItem[]>([]);
  const [cbuAlias, setCbuAlias] = useState('');
  const [loadingPayouts, setLoadingPayouts] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // Escuchar métricas en tiempo real si no vinieron por params
  useEffect(() => {
    const uid = auth.currentUser?.uid || '';
    if (uid) {
      getDoc(doc(db, 'users', uid))
        .then((snap) => {
          if (snap.exists() && snap.data().cbuAlias) {
            setCbuAlias(snap.data().cbuAlias);
          }
        })
        .catch(() => {});
    }
    const unsub = subscribeToRealFleet(uid, (_, realMetrics) => {
      setMetrics(realMetrics);
    });

    return () => unsub();
  }, []);

  // Escuchar solicitudes de liquidación reales en Firestore
  useEffect(() => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
      setLoadingPayouts(false);
      return;
    }

    try {
      const q = query(
        collection(db, 'payout_requests'),
        where('supervisorId', '==', uid),
        orderBy('createdAt', 'desc')
      );

      const unsub = onSnapshot(
        q,
        (snap) => {
          const list: PayoutItem[] = [];
          snap.forEach((docSnap) => {
            const data = docSnap.data();
            const createdAt = data.createdAt?.toDate ? data.createdAt.toDate() : new Date();
            const dateStr = createdAt.toLocaleDateString('es-AR', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
            });

            list.push({
              id: docSnap.id,
              shortId: docSnap.id.slice(0, 8).toUpperCase(),
              amount: Number(data.amount || 0),
              status: data.status === 'approved' ? 'Pagado' : data.status === 'rejected' ? 'Rechazado' : 'En Proceso',
              date: dateStr,
              cbuAlias: data.cbuAlias || '',
            });
          });

          setPayouts(list);
          setLoadingPayouts(false);
        },
        (err) => {
          console.warn('Error escuchando payout_requests:', err);
          setPayouts([]);
          setLoadingPayouts(false);
        }
      );

      return () => unsub();
    } catch (e) {
      console.warn('Catch payout listener:', e);
      setLoadingPayouts(false);
    }
  }, []);

  const totalRequestedOrPaid = payouts
    .filter((p) => p.status !== 'Rechazado')
    .reduce((acc, p) => acc + p.amount, 0);

  const availableCommission = Math.max(0, metrics.supervisorCommission - totalRequestedOrPaid);

  const handleRequestPayout = async () => {
    if (availableCommission <= 0) {
      return Alert.alert(
        'Saldo Insuficiente',
        'Tu comisión disponible actual para retiro es $0. A medida que tus choferes realicen viajes, se generarán haberes disponibles.'
      );
    }

    if (!cbuAlias.trim()) {
      return Alert.alert('CBU / Alias requerido', 'Ingresá tu CBU, CVU o Alias bancario para recibir la transferencia.');
    }

    const uid = auth.currentUser?.uid;
    if (!uid) return;

    setSubmitting(true);
    try {
      await setDoc(doc(db, 'users', uid), { cbuAlias: cbuAlias.trim() }, { merge: true });
      await addDoc(collection(db, 'payout_requests'), {
        supervisorId: uid,
        supervisorEmail: auth.currentUser?.email || '',
        supervisorName: auth.currentUser?.displayName || 'Supervisor',
        amount: availableCommission,
        cbuAlias: cbuAlias.trim(),
        status: 'pending',
        createdAt: serverTimestamp(),
      });

      Alert.alert(
        'Solicitud Enviada',
        `Tu solicitud de liquidación de haberes por $${availableCommission.toLocaleString(
          'es-AR'
        )} al destino (${cbuAlias.trim()}) fue registrada y transmitida al área de Finanzas.`
      );
    } catch (err: any) {
      console.warn('Error al solicitar retiro:', err);
      const isPermErr = String(err?.code || '').includes('permission-denied');
      Alert.alert(
        isPermErr ? 'CBU Guardado · Solicitud por Administración' : 'Error',
        isPermErr
          ? `Tu CBU/Alias (${cbuAlias.trim()}) quedó guardado en tu perfil. Para seguridad financiera, las liquidaciones las emite Administración Central (soporte@travelapp.ar).`
          : 'No se pudo registrar la solicitud. Verificá tu conexión.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={[
        styles.content,
        { paddingTop: Math.max(insets.top + 8, 24), paddingBottom: Math.max(insets.bottom + 24, 32) },
      ]}
    >
      {/* Top Navigation */}
      <View style={styles.navBar}>
        <TouchableOpacity style={styles.backBtn} onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={20} color="#0A2A5B" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Liquidación de Haberes</Text>
      </View>

      <Text style={styles.headerSub}>Administración de comisiones de supervisión de flota</Text>

      {/* Balance Card (100% Real) */}
      <View style={styles.card}>
        <Text style={styles.cardLabel}>COMISIÓN DISPONIBLE PARA RETIRO</Text>
        <Text style={styles.cardAmount}>
          ${availableCommission.toLocaleString('es-AR')}
        </Text>
        <Text style={styles.cardSub}>
          Acumulado Mes: ${metrics.supervisorCommission.toLocaleString('es-AR')} · Fee Empresa: ${metrics.companyFee.toLocaleString('es-AR')}
        </Text>

        <TextInput
          style={{
            backgroundColor: '#F8FAFC',
            borderRadius: 12,
            borderWidth: 1,
            borderColor: '#E2E8F0',
            paddingHorizontal: 14,
            paddingVertical: 11,
            color: '#0F172A',
            fontSize: 13,
            marginBottom: 14,
          }}
          placeholder="Ingresá tu CBU, CVU o Alias bancario..."
          placeholderTextColor="#94A3B8"
          value={cbuAlias}
          onChangeText={setCbuAlias}
          autoCapitalize="none"
        />

        <TouchableOpacity
          disabled={loadingPayouts || submitting}
          style={[
            styles.payoutBtn,
            { backgroundColor: availableCommission > 0 && !loadingPayouts ? '#10B981' : '#94A3B8' },
          ]}
          onPress={handleRequestPayout}
          activeOpacity={0.85}
        >
          {submitting ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <>
              <Ionicons name="card-outline" size={18} color="#FFFFFF" />
              <Text style={styles.payoutBtnText}>
                {availableCommission > 0
                  ? 'Solicitar Retiro / Transferencia'
                  : 'Sin saldo disponible para retirar ($0)'}
              </Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* History (100% Real) */}
      <Text style={styles.sectionTitle}>Historial de Liquidaciones</Text>

      {loadingPayouts ? (
        <ActivityIndicator size="small" color="#38BDF8" style={{ marginVertical: 20 }} />
      ) : payouts.length === 0 ? (
        <View style={styles.emptyCard}>
          <Ionicons name="receipt-outline" size={32} color="#64748B" />
          <Text style={styles.emptyTitle}>Sin liquidaciones solicitadas</Text>
          <Text style={styles.emptySub}>
            Cuando generes solicitudes de retiro de comisión, aparecerán registradas aquí.
          </Text>
        </View>
      ) : (
        payouts.map((item) => (
          <View key={item.id} style={styles.historyCard}>
            <View>
              <Text style={styles.itemTitle}>Liquidación #{item.shortId}</Text>
              <Text style={styles.itemId}>Fecha: {item.date}</Text>
            </View>

            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.itemAmount}>${item.amount.toLocaleString('es-AR')}</Text>
              <Text
                style={[
                  styles.itemBadge,
                  {
                    color:
                      item.status === 'Pagado'
                        ? '#10B981'
                        : item.status === 'Rechazado'
                        ? '#EF4444'
                        : '#F59E0B',
                  },
                ]}
              >
                ● {item.status}
              </Text>
            </View>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  content: { padding: 16 },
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
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 24,
    shadowColor: '#0F172A',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.05,
    shadowRadius: 8,
    elevation: 2,
  },
  cardLabel: { color: '#64748B', fontSize: 10, fontWeight: '800' },
  cardAmount: { color: '#059669', fontSize: 32, fontWeight: '900', marginVertical: 6 },
  cardSub: { color: '#475569', fontSize: 11, marginBottom: 16 },
  payoutBtn: {
    borderRadius: 14,
    paddingVertical: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  payoutBtnText: { color: '#FFFFFF', fontWeight: '800', fontSize: 13 },
  sectionTitle: { color: '#0F172A', fontSize: 15, fontWeight: '800', marginBottom: 12 },
  emptyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 24,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: { color: '#0F172A', fontSize: 14, fontWeight: '800', marginTop: 8 },
  emptySub: { color: '#64748B', fontSize: 12, textAlign: 'center', marginTop: 4, lineHeight: 18 },
  historyCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    marginBottom: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  itemTitle: { color: '#0F172A', fontSize: 14, fontWeight: '800' },
  itemId: { color: '#64748B', fontSize: 11, marginTop: 2 },
  itemAmount: { color: '#0A2A5B', fontSize: 15, fontWeight: '900' },
  itemBadge: { fontSize: 11, fontWeight: '800', marginTop: 2 },
});
