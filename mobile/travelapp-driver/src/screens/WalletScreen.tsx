import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Alert, ActivityIndicator, FlatList, Modal, Linking, Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { doc, onSnapshot, collection, addDoc, query, where, orderBy, limit, Timestamp } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { API_BASE_URL, Colors } from '../lib/constants';

export default function WalletScreen() {
  const insets = useSafeAreaInsets();
  const modalBottomPad = insets.bottom > 0 ? insets.bottom + 16 : (Platform.OS === 'android' ? 52 : 24);
  const navigation = useNavigation<any>();
  const user = auth.currentUser;

  const [balance, setBalance] = useState(0);
  const [cashEarnings, setCashEarnings] = useState(0);
  const [digitalEarnings, setDigitalEarnings] = useState(0);
  const [rewardsEarnings, setRewardsEarnings] = useState(0);
  const [commissionPaid, setCommissionPaid] = useState(0);
  const [driverCommissionPct, setDriverCommissionPct] = useState(15);
  const [maxNegativeBalance, setMaxNegativeBalance] = useState(-10000);
  const [currentCommissionBalance, setCurrentCommissionBalance] = useState(0);

  const [expenses, setExpenses] = useState<any[]>([]);

  const [expenseModalVisible, setExpenseModalVisible] = useState(false);
  const [expenseConcept, setExpenseConcept] = useState('Combustible ⛽');
  const [expenseAmount, setExpenseAmount] = useState('');

  const [loadingData, setLoadingData] = useState(true);
  const [driverCbuAlias, setDriverCbuAlias] = useState('');
  const [withdrawals, setWithdrawals] = useState<any[]>([]);
  const [requestingWithdrawal, setRequestingWithdrawal] = useState(false);

  // Estado de vinculación Mercado Pago OAuth (Split de Pagos)
  const [mpLinked, setMpLinked] = useState(false);
  const [mpEmail, setMpEmail] = useState('');
  const [mpCollectorId, setMpCollectorId] = useState('');
  const [mpLinkedAt, setMpLinkedAt] = useState<number | null>(null);
  const [linkingMp, setLinkingMp] = useState(false);
  const [unlinkingMp, setUnlinkingMp] = useState(false);

  useEffect(() => {
    if (!user?.uid) {
      setLoadingData(false);
      return;
    }

    // 1. Escuchar datos financieros y estado Mercado Pago Split del conductor en Firestore
    const unsubDriver = onSnapshot(doc(db, 'drivers', user.uid), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        setBalance(data.balance ?? 0);
        if (typeof data.cashEarnings === 'number') setCashEarnings(data.cashEarnings);
        if (typeof data.digitalEarnings === 'number') setDigitalEarnings(data.digitalEarnings);
        if (typeof data.rewardsEarnings === 'number') setRewardsEarnings(data.rewardsEarnings);
        else if (typeof data.pendingRewardsArs === 'number') setRewardsEarnings(data.pendingRewardsArs);
        if (typeof data.commissionPaid === 'number') setCommissionPaid(data.commissionPaid);
        if (typeof data.commissionPct === 'number') setDriverCommissionPct(data.commissionPct);
        if (typeof data.maxNegativeBalance === 'number') setMaxNegativeBalance(data.maxNegativeBalance);
        if (typeof data.currentCommissionBalance === 'number') setCurrentCommissionBalance(data.currentCommissionBalance);
        if (data.cbuCvu || data.cbuAlias) setDriverCbuAlias(String(data.cbuCvu || data.cbuAlias || ''));

        setMpLinked(Boolean(data.mpLinked || data.mercadoPagoLinked || data.mpStatus === 'active'));
        setMpEmail(data.mpDriverEmail || data.mercadoPagoEmail || '');
        setMpCollectorId(String(data.mpDriverUserId || data.mpCredentials?.userId || ''));
        setMpLinkedAt(typeof data.mpLinkedAt === 'number' ? data.mpLinkedAt : null);
      }
      setLoadingData(false);
    });

    // 2. Calcular recaudación real del día desde viajes completados (acotado)
    const qTrips = query(
      collection(db, 'trips'),
      where('driverId', '==', user.uid),
      where('status', '==', 'completed'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const unsubTrips = onSnapshot(qTrips, (snap) => {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      let todayCash = 0;
      let todayDigital = 0;
      let todayRewards = 0;
      let todayCommission = 0;

      snap.forEach((docSnap) => {
        const t = docSnap.data();
        const completedDate = t.completedAt?.toDate ? t.completedAt.toDate() : (t.createdAt?.toDate ? t.createdAt.toDate() : new Date());
        if (completedDate >= startOfDay) {
          const fare = Number(t.finalPrice || t.finalFare || t.fare || t.estimatedPrice || 0);
          const commPct = Number(t.driverCommissionPct ?? t.commissionPct ?? driverCommissionPct) || 15;
          const tripComm = typeof t.commissionFee === 'number' ? Number(t.commissionFee) : Math.round(fare * (commPct / 100));
          todayCommission += tripComm;
          const method = String(t.paymentMethod || '').toLowerCase();
          if (method.includes('reward') || method.includes('punto')) {
            todayRewards += fare;
          } else if (method.includes('mercado') || method.includes('mp') || method.includes('tarjeta') || method.includes('digital') || method.includes('transferencia') || method.includes('billetera') || method.includes('wallet')) {
            todayDigital += fare;
          } else {
            todayCash += fare;
          }
        }
      });

      setCashEarnings(todayCash);
      setDigitalEarnings(todayDigital);
      setRewardsEarnings(todayRewards);
      setCommissionPaid(todayCommission);
    });

    // 3. Escuchar gastos reales cargados hoy por el conductor
    const qExpenses = collection(db, 'drivers', user.uid, 'expenses');
    const unsubExpenses = onSnapshot(qExpenses, (snap) => {
      const startOfDay = new Date();
      startOfDay.setHours(0, 0, 0, 0);
      const list: any[] = [];
      snap.forEach((d) => {
        const data = d.data();
        const expDate = data.createdAt?.toDate ? data.createdAt.toDate() : new Date();
        if (expDate >= startOfDay) {
          list.push({ id: d.id, ...data });
        }
      });
      list.sort((a, b) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
      setExpenses(list);
    });

    const qWithdrawals = query(
      collection(db, 'withdrawal_requests'),
      where('driverId', '==', user.uid),
      limit(20)
    );
    const unsubWithdrawals = onSnapshot(
      qWithdrawals,
      (snap) => {
        const list = snap.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a: any, b: any) => (b.createdAt?.seconds || 0) - (a.createdAt?.seconds || 0));
        setWithdrawals(list);
      },
      () => {}
    );

    return () => {
      unsubDriver();
      unsubTrips();
      unsubExpenses();
      unsubWithdrawals();
    };
  }, [user?.uid, driverCommissionPct]);

  const grossEarnings = cashEarnings + digitalEarnings + rewardsEarnings;
  const totalExpenses = expenses.reduce((acc, curr) => acc + Number(curr.amount || 0), 0);
  const netEarnings = grossEarnings - commissionPaid - totalExpenses;
  const normalizedNegativeLimit = -Math.abs(Number(maxNegativeBalance || 10000));
  const isOverNegativeLimit = currentCommissionBalance < normalizedNegativeLimit;
  const pendingWithdrawalTotal = withdrawals
    .filter((w) => w.status === 'pending')
    .reduce((acc, w) => acc + Number(w.amount || 0), 0);
  const availableCreditToWithdraw = Math.max(0, currentCommissionBalance - pendingWithdrawalTotal);

  const handleRequestWithdrawal = async () => {
    if (!user?.uid) return;
    if (availableCreditToWithdraw <= 0) {
      return Alert.alert(
        'Sin saldo disponible',
        'No tenés saldo positivo disponible para retirar (los cobros por MP Split ya se acreditan al instante en tu cuenta).'
      );
    }
    if (!driverCbuAlias.trim()) {
      return Alert.alert('CBU / Alias requerido', 'Ingresá tu CBU, CVU o Alias para recibir la transferencia.');
    }
    setRequestingWithdrawal(true);
    try {
      await addDoc(collection(db, 'withdrawal_requests'), {
        driverId: user.uid,
        driverName: user.displayName || 'Conductor',
        driverEmail: user.email || '',
        amount: availableCreditToWithdraw,
        cbuAlias: driverCbuAlias.trim(),
        status: 'pending',
        createdAt: Timestamp.now(),
      });
      Alert.alert(
        'Solicitud Enviada',
        `Se registró tu pedido de transferencia por $${availableCreditToWithdraw.toLocaleString('es-AR')} ARS a ${driverCbuAlias.trim()}.`
      );
    } catch {
      Alert.alert('Error', 'No se pudo registrar la solicitud de retiro. Intentá nuevamente.');
    } finally {
      setRequestingWithdrawal(false);
    }
  };

  const handleAddExpense = async () => {
    const amt = parseFloat(expenseAmount);
    if (isNaN(amt) || amt <= 0) {
      return Alert.alert('Monto inválido', 'Por favor ingresá un monto mayor a cero.');
    }
    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    try {
      if (user?.uid) {
        await addDoc(collection(db, 'drivers', user.uid, 'expenses'), {
          concept: expenseConcept,
          amount: amt,
          time: timeStr,
          createdAt: Timestamp.now(),
        });
      }
      setExpenseModalVisible(false);
      setExpenseAmount('');
      Alert.alert('Gasto registrado 📝', `Se descontaron $${amt.toLocaleString('es-AR')} ARS de tu control diario.`);
    } catch (err) {
      Alert.alert('Error', 'No se pudo guardar el gasto en la nube.');
    }
  };

  const handleLinkMercadoPago = async () => {
    if (!user?.uid) return;
    setLinkingMp(true);
    try {
      let idToken = await auth.currentUser?.getIdToken(true).catch(() => null);
      if (!idToken) {
        idToken = await auth.currentUser?.getIdToken().catch(() => null);
      }
      if (!idToken) {
        Alert.alert('Sesión requerida', 'Volvé a iniciar sesión para vincular Mercado Pago.');
        return;
      }
      const response = await fetch(`${API_BASE_URL}/api/checkout/wallet-connect`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          userId: user.uid,
          email: user.email || '',
          role: 'driver',
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data?.url) {
        Alert.alert(
          'Vinculación Mercado Pago',
          data?.error || 'No se pudo generar el enlace oficial de Mercado Pago OAuth. Intentá nuevamente en unos minutos.'
        );
        return;
      }
      try {
        await Linking.openURL(data.url);
      } catch {
        Alert.alert('Error', 'No se pudo abrir el navegador para autorizar Mercado Pago.');
      }
    } catch (err) {
      console.warn('Error iniciando MP OAuth conductor:', err);
      Alert.alert(
        'Sin conexión',
        'No pudimos conectar con el servidor de TravelApp para iniciar la vinculación de Mercado Pago.'
      );
    } finally {
      setLinkingMp(false);
    }
  };

  const handleUnlinkMercadoPago = () => {
    Alert.alert(
      'Desvincular Mercado Pago',
      '¿Querés desvincular tu cuenta de Mercado Pago? Mientras no esté vinculada, no recibirás Split instantáneo en viajes digitales.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Desvincular',
          style: 'destructive',
          onPress: async () => {
            if (!user?.uid) return;
            setUnlinkingMp(true);
            try {
              let idToken = await auth.currentUser?.getIdToken(true).catch(() => null);
              if (!idToken) {
                idToken = await auth.currentUser?.getIdToken().catch(() => null);
              }
              if (!idToken) {
                throw new Error('auth_required');
              }
              const unlinkRes = await fetch(`${API_BASE_URL}/api/checkout/wallet-connect`, {
                method: 'DELETE',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${idToken}`,
                },
              });
              if (!unlinkRes.ok) {
                throw new Error('unlink_api_failed');
              }
              Alert.alert('Cuenta desvinculada', 'Tu cuenta de Mercado Pago fue desconectada correctamente.');
            } catch (err) {
              console.warn('Error unlinking MP:', err);
              Alert.alert('Error', 'No se pudo desvincular la cuenta. Intentá nuevamente.');
            } finally {
              setUnlinkingMp(false);
            }
          },
        },
      ]
    );
  };
  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={Colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Control Financiero Diario</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {/* Tarjeta de Ganancia Neta Diaria */}
        <View style={styles.netBalanceCard}>
          <Text style={styles.netLabel}>GANANCIA NETA DEL DÍA</Text>
          <Text style={styles.netValue}>${netEarnings.toLocaleString('es-AR')} ARS</Text>

          <View style={styles.netMetricsRow}>
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Recaudación Bruta</Text>
              <Text style={[styles.metricVal, { color: Colors.success }]}>+${grossEarnings.toLocaleString('es-AR')}</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Comisión Plataforma</Text>
              <Text style={[styles.metricVal, { color: Colors.danger }]}>-${commissionPaid.toLocaleString('es-AR')}</Text>
            </View>
            <View style={styles.metricDivider} />
            <View style={styles.metricItem}>
              <Text style={styles.metricLabel}>Gastos Cargados</Text>
              <Text style={[styles.metricVal, { color: '#D97706' }]}>-${totalExpenses.toLocaleString('es-AR')}</Text>
            </View>
          </View>
        </View>

        {/* Tarjeta de Vinculación Mercado Pago OAuth (Split de Pagos) */}
        <View style={[styles.mpCard, mpLinked && styles.mpCardLinked]}>
          <View style={styles.mpCardHeader}>
            <View style={styles.mpIconCircle}>
              <Ionicons name="card" size={20} color="#009EE3" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.mpCardTitle}>Mercado Pago · Split Automático</Text>
              <Text style={styles.mpCardSub}>
                {mpLinked
                  ? 'Split activo en viajes digitales TravelCab'
                  : 'Vinculá tu cuenta para cobrar viajes con MP al instante'}
              </Text>
            </View>
            <View style={[styles.mpStatusPill, mpLinked ? styles.mpStatusPillOk : styles.mpStatusPillWarn]}>
              <Text style={[styles.mpStatusPillText, mpLinked ? styles.mpStatusPillTextOk : styles.mpStatusPillTextWarn]}>
                {mpLinked ? 'ACTIVO' : 'PENDIENTE'}
              </Text>
            </View>
          </View>

          {mpLinked ? (
            <View style={styles.mpConnectedBox}>
              <View style={styles.mpDetailRow}>
                <Ionicons name="checkmark-circle" size={16} color={Colors.success} />
                <Text style={styles.mpDetailText}>
                  {mpEmail ? `Cuenta: ${mpEmail}` : 'Cuenta autorizada por OAuth oficial'}
                </Text>
              </View>
              {mpCollectorId ? (
                <Text style={styles.mpCollectorText}>Collector ID MP: {mpCollectorId}</Text>
              ) : null}
              {mpLinkedAt ? (
                <Text style={styles.mpCollectorText}>
                  Vinculada el {new Date(mpLinkedAt).toLocaleDateString('es-AR')}
                </Text>
              ) : null}
              <Text style={styles.mpHelperNote}>
                Cada viaje abonado con Mercado Pago acredita tu parte neta directamente en tu cuenta al instante, descontando la comisión de plataforma.
              </Text>
              <View style={styles.mpActionsRow}>
                <TouchableOpacity
                  style={styles.mpReconnectBtn}
                  onPress={handleLinkMercadoPago}
                  disabled={linkingMp || unlinkingMp}
                >
                  {linkingMp ? (
                    <ActivityIndicator size="small" color="#009EE3" />
                  ) : (
                    <>
                      <Ionicons name="refresh" size={15} color="#009EE3" />
                      <Text style={styles.mpReconnectText}>Reconectar</Text>
                    </>
                  )}
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.mpUnlinkBtn}
                  onPress={handleUnlinkMercadoPago}
                  disabled={linkingMp || unlinkingMp}
                >
                  {unlinkingMp ? (
                    <ActivityIndicator size="small" color={Colors.danger} />
                  ) : (
                    <>
                      <Ionicons name="unlink-outline" size={15} color={Colors.danger} />
                      <Text style={styles.mpUnlinkText}>Desvincular</Text>
                    </>
                  )}
                </TouchableOpacity>
              </View>
            </View>
          ) : (
            <View style={{ gap: 10 }}>
              <Text style={styles.mpHelperNote}>
                Al autorizar tu cuenta de Mercado Pago con OAuth oficial, cada viaje pagado con Mercado Pago se divide automáticamente y recibís tu neto en el acto.
              </Text>
              <TouchableOpacity
                style={[styles.mpConnectPrimaryBtn, linkingMp && { opacity: 0.7 }]}
                onPress={handleLinkMercadoPago}
                disabled={linkingMp}
              >
                {linkingMp ? (
                  <ActivityIndicator size="small" color={Colors.white} />
                ) : (
                  <>
                    <Ionicons name="link" size={18} color={Colors.white} />
                    <Text style={styles.mpConnectPrimaryText}>Vincular Cuenta de Mercado Pago</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          )}
        </View>

        {/* Alerta de Saldo Negativo de Comisiones */}
        <View style={[styles.commissionCard, isOverNegativeLimit && styles.commissionCardDanger]}>
          <View style={styles.commHeader}>
            <Ionicons name={isOverNegativeLimit ? "alert-circle" : "card"} size={20} color={isOverNegativeLimit ? Colors.danger : Colors.primary} />
            <Text style={styles.commTitle}>Estado de Saldo de Comisión</Text>
          </View>
          <View style={styles.commRow}>
            <View>
              <Text style={styles.commSub}>Saldo adeudado actual:</Text>
              <Text style={[styles.commVal, { color: currentCommissionBalance < 0 ? Colors.danger : Colors.success }]}>
                ${currentCommissionBalance.toLocaleString('es-AR')} ARS
              </Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={styles.commSub}>Límite máximo permitido:</Text>
              <Text style={styles.commLimit}>${normalizedNegativeLimit.toLocaleString('es-AR')} ARS</Text>
            </View>
          </View>

          {isOverNegativeLimit ? (
            <View style={styles.warningBox}>
              <Ionicons name="warning" size={16} color={Colors.danger} />
              <Text style={styles.warningText}>
                ⚠️ Superaste el límite negativo. El sistema actualmente sólo te ofrece viajes con PAGOS DIGITALES para regularizar tu saldo.
              </Text>
            </View>
          ) : (
            <Text style={styles.normalNotice}>
              ✓ Estás dentro del límite. Tu cuenta puede recibir viajes en efectivo y pagos digitales.
            </Text>
          )}
        </View>

        {/* Desglose de Recaudación */}
        <Text style={styles.sectionHeading}>Desglose de Cobros del Día</Text>
        <View style={styles.breakdownGrid}>
          <View style={styles.breakdownCard}>
            <Ionicons name="cash-outline" size={24} color="#15803D" />
            <Text style={styles.breakdownTitle}>Efectivo</Text>
            <Text style={styles.breakdownAmount}>${cashEarnings.toLocaleString('es-AR')}</Text>
          </View>

          <View style={styles.breakdownCard}>
            <Ionicons name="card-outline" size={24} color="#2563EB" />
            <Text style={styles.breakdownTitle}>Pagos Digitales</Text>
            <Text style={styles.breakdownAmount}>${digitalEarnings.toLocaleString('es-AR')}</Text>
          </View>

          <View style={styles.breakdownCard}>
            <Ionicons name="gift-outline" size={24} color="#7C3AED" />
            <Text style={styles.breakdownTitle}>Viajes Rewards</Text>
            <Text style={styles.breakdownAmount}>${rewardsEarnings.toLocaleString('es-AR')}</Text>
            <Text style={{ fontSize: 9, color: Colors.textSecondary, marginTop: 2, textAlign: 'center', fontWeight: '600' }}>
              A liquidar en pesos
            </Text>
          </View>
        </View>

        {/* Información de Liquidación Automática */}
        <View style={styles.settlementInfoCard}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Ionicons name="shield-checkmark" size={16} color="#166534" />
            <Text style={styles.settlementInfoTitle}>Split Instantáneo MP + Liquidación Rewards</Text>
          </View>
          <Text style={styles.settlementInfoText}>
            Los viajes abonados por Mercado Pago se dividen automáticamente en tu cuenta vinculada al instante. Los viajes canjeados con Puntos Rewards se liquidan en pesos ($ ARS) a tu CBU/CVU registrado.
          </Text>
        </View>

        {/* Solicitud de Retiro de Saldo a Favor */}
        <View style={styles.commissionCard}>
          <View style={styles.commHeader}>
            <Ionicons name="cash-outline" size={20} color="#059669" />
            <Text style={styles.commTitle}>Retiro de Saldo a Favor</Text>
          </View>
          <Text style={styles.commSub}>
            Disponible para transferir (viajes sin Split o Rewards):{' '}
            <Text style={{ fontWeight: '800', color: '#059669' }}>
              ${availableCreditToWithdraw.toLocaleString('es-AR')} ARS
            </Text>
          </Text>
          <TextInput
            style={{
              backgroundColor: Colors.background,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: Colors.border,
              paddingHorizontal: 12,
              paddingVertical: 9,
              fontSize: 13,
              color: Colors.textPrimary,
            }}
            placeholder="CBU, CVU o Alias bancario"
            placeholderTextColor={Colors.textMuted}
            value={driverCbuAlias}
            onChangeText={setDriverCbuAlias}
            autoCapitalize="none"
          />
          <TouchableOpacity
            style={{
              backgroundColor: availableCreditToWithdraw > 0 ? '#059669' : '#94A3B8',
              borderRadius: 12,
              paddingVertical: 11,
              alignItems: 'center',
            }}
            disabled={requestingWithdrawal}
            onPress={handleRequestWithdrawal}
          >
            <Text style={{ color: '#FFFFFF', fontWeight: '700', fontSize: 13 }}>
              {requestingWithdrawal ? 'Enviando solicitud...' : 'Solicitar Retiro por Transferencia'}
            </Text>
          </TouchableOpacity>
          {withdrawals.slice(0, 3).map((w) => (
            <View
              key={w.id}
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                paddingTop: 6,
                borderTopWidth: 1,
                borderTopColor: '#F1F5F9',
              }}
            >
              <Text style={{ fontSize: 11, color: Colors.textSecondary }}>
                ${Number(w.amount || 0).toLocaleString('es-AR')} → {w.cbuAlias}
              </Text>
              <Text
                style={{
                  fontSize: 11,
                  fontWeight: '700',
                  color: w.status === 'approved' ? '#059669' : w.status === 'rejected' ? Colors.danger : '#D97706',
                }}
              >
                {w.status === 'approved' ? 'Pagado' : w.status === 'rejected' ? 'Rechazado' : 'En Proceso'}
              </Text>
            </View>
          ))}
        </View>

        {/* Gestor de Control de Gastos Diarios */}
        <View style={styles.expensesHeaderRow}>
          <Text style={styles.sectionHeading}>Control de Gastos Diarios</Text>
          <TouchableOpacity style={styles.addExpenseBtn} onPress={() => setExpenseModalVisible(true)}>
            <Ionicons name="add-circle" size={18} color={Colors.white} />
            <Text style={styles.addExpenseBtnText}>Cargar Gasto</Text>
          </TouchableOpacity>
        </View>

        {expenses.length === 0 ? (
          <Text style={styles.emptyExpensesText}>No registraste gastos el día de hoy.</Text>
        ) : (
          <View style={styles.expensesList}>
            {expenses.map(exp => (
              <View key={exp.id} style={styles.expenseItem}>
                <View style={styles.expIconContainer}>
                  <Ionicons name="receipt-outline" size={18} color="#92400E" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.expConcept}>{exp.concept}</Text>
                  <Text style={styles.expTime}>{exp.time}</Text>
                </View>
                <Text style={styles.expAmount}>-${exp.amount.toLocaleString('es-AR')}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Modal Cargar Gasto */}
      <Modal visible={expenseModalVisible} transparent animationType="slide">
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { paddingBottom: modalBottomPad }]}>
            <Text style={styles.modalTitle}>Cargar Gasto Diario</Text>
            <Text style={styles.modalSubtitle}>Seleccioná el concepto e ingresá el monto gastado:</Text>

            <Text style={styles.fieldLabel}>Concepto:</Text>
            <View style={styles.conceptChipsRow}>
              {['Combustible ⛽', 'Peaje 🛣️', 'Lavado 🧼', 'Comida 🍔', 'Mantenimiento 🔧'].map(cat => (
                <TouchableOpacity
                  key={cat}
                  style={[styles.conceptChip, expenseConcept === cat && styles.conceptChipActive]}
                  onPress={() => setExpenseConcept(cat)}
                >
                  <Text style={[styles.conceptChipText, expenseConcept === cat && styles.conceptChipTextActive]}>{cat}</Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Monto ($ ARS):</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Ej: 5000"
              placeholderTextColor={Colors.textMuted}
              keyboardType="numeric"
              value={expenseAmount}
              onChangeText={setExpenseAmount}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity style={styles.cancelModalBtn} onPress={() => setExpenseModalVisible(false)}>
                <Text style={styles.cancelModalText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmModalBtn} onPress={handleAddExpense}>
                <Text style={styles.confirmModalText}>Registrar Gasto</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingTop: 56, paddingHorizontal: 20, paddingBottom: 20,
    backgroundColor: Colors.primary,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  headerTitle: { fontSize: 18, fontWeight: '700', color: Colors.white },
  content: { padding: 20, gap: 16, paddingBottom: 40 },
  
  netBalanceCard: {
    backgroundColor: Colors.primary, borderRadius: 24, padding: 20, gap: 10,
    shadowColor: Colors.primary, shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.2, elevation: 6,
  },
  netLabel: { fontSize: 11, fontWeight: '800', color: 'rgba(255,255,255,0.7)', letterSpacing: 1 },
  netValue: { fontSize: 32, fontWeight: '900', color: Colors.white },
  netMetricsRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.1)', padding: 12, borderRadius: 14, marginTop: 4,
  },
  metricItem: { flex: 1, alignItems: 'center' },
  metricLabel: { fontSize: 10, color: 'rgba(255,255,255,0.7)', fontWeight: '600' },
  metricVal: { fontSize: 13, fontWeight: '800', marginTop: 2 },
  metricDivider: { width: 1, height: 24, backgroundColor: 'rgba(255,255,255,0.2)' },

  mpCard: {
    backgroundColor: Colors.white,
    borderRadius: 18,
    padding: 16,
    gap: 12,
    borderWidth: 1.5,
    borderColor: '#BAE6FD',
  },
  mpCardLinked: {
    borderColor: '#86EFAC',
    backgroundColor: '#F8FFFA',
  },
  mpCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  mpIconCircle: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#E0F2FE',
    alignItems: 'center',
    justifyContent: 'center',
  },
  mpCardTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  mpCardSub: {
    fontSize: 11,
    color: Colors.textSecondary,
    marginTop: 1,
  },
  mpStatusPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  mpStatusPillOk: {
    backgroundColor: '#DCFCE7',
  },
  mpStatusPillWarn: {
    backgroundColor: '#FEF3C7',
  },
  mpStatusPillText: {
    fontSize: 10,
    fontWeight: '800',
  },
  mpStatusPillTextOk: {
    color: '#15803D',
  },
  mpStatusPillTextWarn: {
    color: '#B45309',
  },
  mpConnectedBox: {
    gap: 8,
  },
  mpDetailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  mpDetailText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textPrimary,
    flex: 1,
  },
  mpCollectorText: {
    fontSize: 11,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  mpHelperNote: {
    fontSize: 11,
    color: Colors.textSecondary,
    lineHeight: 16,
  },
  mpConnectPrimaryBtn: {
    backgroundColor: '#009EE3',
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  mpConnectPrimaryText: {
    color: Colors.white,
    fontSize: 13,
    fontWeight: '800',
  },
  mpActionsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  mpReconnectBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#7DD3FC',
    backgroundColor: '#F0F9FF',
  },
  mpReconnectText: {
    color: '#0284C7',
    fontSize: 12,
    fontWeight: '700',
  },
  mpUnlinkBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#FECACA',
    backgroundColor: '#FEF2F2',
  },
  mpUnlinkText: {
    color: Colors.danger,
    fontSize: 12,
    fontWeight: '700',
  },

  commissionCard: {
    backgroundColor: Colors.white, borderRadius: 18, padding: 16, gap: 10,
    borderWidth: 1, borderColor: '#E2E8F0',
  },
  commissionCardDanger: { borderColor: Colors.danger, backgroundColor: '#FEF2F2' },
  commHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  commTitle: { fontSize: 15, fontWeight: '700', color: Colors.textPrimary },
  commRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  commSub: { fontSize: 11, color: Colors.textSecondary },
  commVal: { fontSize: 16, fontWeight: '800' },
  commLimit: { fontSize: 16, fontWeight: '800', color: Colors.textPrimary },
  warningBox: {
    flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: '#FEE2E2',
    padding: 10, borderRadius: 10, borderWidth: 1, borderColor: '#FCA5A5',
  },
  warningText: { flex: 1, fontSize: 11, color: Colors.danger, fontWeight: '700' },
  normalNotice: { fontSize: 11, color: Colors.success, fontWeight: '600' },

  sectionHeading: { fontSize: 16, fontWeight: '800', color: Colors.textPrimary, marginTop: 4 },
  breakdownGrid: { flexDirection: 'row', gap: 10 },
  breakdownCard: {
    flex: 1, backgroundColor: Colors.white, padding: 14, borderRadius: 16, alignItems: 'center', gap: 4,
    borderWidth: 1, borderColor: '#E2E8F0',
  },
  breakdownTitle: { fontSize: 11, color: Colors.textSecondary, fontWeight: '600' },
  breakdownAmount: { fontSize: 15, fontWeight: '800', color: Colors.textPrimary },

  settlementInfoCard: {
    backgroundColor: '#F0FDF4',
    borderRadius: 14,
    padding: 12,
    borderWidth: 1,
    borderColor: '#BBF7D0',
    gap: 4,
  },
  settlementInfoTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#166534',
  },
  settlementInfoText: {
    fontSize: 11,
    color: '#15803D',
    lineHeight: 16,
  },

  expensesHeaderRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  addExpenseBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: Colors.primary,
    paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10,
  },
  addExpenseBtnText: { color: Colors.white, fontSize: 12, fontWeight: '700' },
  emptyExpensesText: { fontSize: 12, color: Colors.textSecondary, fontStyle: 'italic', textAlign: 'center', marginVertical: 10 },
  expensesList: { gap: 8 },
  expenseItem: {
    flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: Colors.white,
    padding: 12, borderRadius: 14, borderWidth: 1, borderColor: '#E2E8F0',
  },
  expIconContainer: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#FEF3C7', alignItems: 'center', justifyContent: 'center' },
  expConcept: { fontSize: 13, fontWeight: '700', color: Colors.textPrimary },
  expTime: { fontSize: 11, color: Colors.textSecondary },
  expAmount: { fontSize: 14, fontWeight: '800', color: Colors.danger },

  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  modalContent: { backgroundColor: Colors.white, borderRadius: 24, padding: 20, width: '100%', gap: 12 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: Colors.textPrimary },
  modalSubtitle: { fontSize: 12, color: Colors.textSecondary },
  fieldLabel: { fontSize: 12, fontWeight: '700', color: Colors.textPrimary, marginTop: 4 },
  conceptChipsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  conceptChip: {
    backgroundColor: Colors.background, paddingHorizontal: 10, paddingVertical: 6, borderRadius: 10,
    borderWidth: 1, borderColor: Colors.border,
  },
  conceptChipActive: { backgroundColor: Colors.primary, borderColor: Colors.primary },
  conceptChipText: { fontSize: 12, color: Colors.textPrimary, fontWeight: '600' },
  conceptChipTextActive: { color: Colors.white },
  modalInput: {
    backgroundColor: Colors.background, borderRadius: 12, paddingHorizontal: 14, paddingVertical: 10,
    fontSize: 16, fontWeight: '700', color: Colors.textPrimary, borderWidth: 1, borderColor: Colors.border,
  },
  modalButtons: { flexDirection: 'row', gap: 10, marginTop: 10 },
  cancelModalBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: Colors.background, alignItems: 'center' },
  cancelModalText: { fontSize: 14, fontWeight: '700', color: Colors.textSecondary },
  confirmModalBtn: { flex: 1, paddingVertical: 12, borderRadius: 12, backgroundColor: Colors.primary, alignItems: 'center' },
  confirmModalText: { fontSize: 14, fontWeight: '700', color: Colors.white },
});
