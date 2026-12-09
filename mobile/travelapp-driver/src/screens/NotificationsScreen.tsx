import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Switch, ActivityIndicator } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { collection, query, orderBy, getDocs, where, limit, doc, getDoc } from 'firebase/firestore';
import { db, auth } from '../lib/firebase';
import { Colors } from '../lib/constants';

const NOTIF_PREFS_KEY = 'travelapp_driver_notif_prefs_v1';

export default function NotificationsScreen() {
  const navigation = useNavigation<any>();
  const user = auth.currentUser;

  const [loading, setLoading] = useState(true);
  const [notifications, setNotifications] = useState<any[]>([]);
  const [prefTrips, setPrefTrips] = useState(true);
  const [prefOffers, setPrefOffers] = useState(true);
  const [prefSystem, setPrefSystem] = useState(true);

  useEffect(() => {
    AsyncStorage.getItem(NOTIF_PREFS_KEY)
      .then((raw) => {
        if (!raw) return;
        const parsed = JSON.parse(raw);
        if (typeof parsed.prefTrips === 'boolean') setPrefTrips(parsed.prefTrips);
        if (typeof parsed.prefOffers === 'boolean') setPrefOffers(parsed.prefOffers);
        if (typeof parsed.prefSystem === 'boolean') setPrefSystem(parsed.prefSystem);
      })
      .catch(() => {});
  }, []);

  const updatePref = (key: 'prefTrips' | 'prefOffers' | 'prefSystem', val: boolean) => {
    const next = {
      prefTrips: key === 'prefTrips' ? val : prefTrips,
      prefOffers: key === 'prefOffers' ? val : prefOffers,
      prefSystem: key === 'prefSystem' ? val : prefSystem,
    };
    if (key === 'prefTrips') setPrefTrips(val);
    if (key === 'prefOffers') setPrefOffers(val);
    if (key === 'prefSystem') setPrefSystem(val);
    AsyncStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(next)).catch(() => {});
  };

  useEffect(() => {
    const fetchNotifications = async () => {
      if (!user?.uid) {
        setLoading(false);
        return;
      }
      try {
        const driverSnap = await getDoc(doc(db, 'drivers', user.uid)).catch(() => null);
        const dData: any = driverSnap?.exists() ? driverSnap.data() : {};
        const supCode = String(dData.supervisorCode || '').toUpperCase().trim();
        const supId = String(dData.supervisorId || '').trim();

        const [privateSnap, broadcastSnap, announcementsSnap] = await Promise.all([
          getDocs(
            query(
              collection(db, 'drivers', user.uid, 'notifications'),
              orderBy('createdAt', 'desc'),
              limit(25)
            )
          ).catch(() => null),
          getDocs(
            query(
              collection(db, 'notifications'),
              where('target', 'in', ['all', 'drivers']),
              orderBy('createdAt', 'desc'),
              limit(25)
            )
          ).catch(() => null),
          getDocs(
            query(
              collection(db, 'fleet_announcements'),
              orderBy('createdAt', 'desc'),
              limit(25)
            )
          ).catch(() => null),
        ]);

        const merged: any[] = [];
        if (privateSnap && !privateSnap.empty) {
          privateSnap.docs.forEach((d) => merged.push({ id: `priv_${d.id}`, ...d.data() }));
        }
        if (broadcastSnap && !broadcastSnap.empty) {
          broadcastSnap.docs.forEach((d) => {
            const data = d.data();
            merged.push({
              id: `notif_${d.id}`,
              title: data.title || 'Aviso TravelCab',
              body: data.message || data.body || '',
              type: data.soundAlert === 'driver_alert' ? 'promo' : 'system',
              createdAt: data.createdAt || data.timestamp,
              read: true,
            });
          });
        }
        if (announcementsSnap && !announcementsSnap.empty) {
          announcementsSnap.docs.forEach((d) => {
            const data = d.data();
            const targetFleet = String(data.targetFleet || 'all').toUpperCase().trim();
            const matchesSup =
              targetFleet === 'ALL' ||
              (supCode && (targetFleet === supCode || String(data.supervisorCode || '').toUpperCase().trim() === supCode)) ||
              (supId && data.supervisorId === supId);
            if (matchesSup) {
              merged.push({
                id: `ann_${d.id}`,
                title: `Comunicado · ${data.supervisorName || 'Supervisión'}`,
                body: data.text || '',
                type: 'system',
                createdAt: data.createdAt,
                read: true,
              });
            }
          });
        }

        const toMs = (ts: any) => (ts?.toMillis ? ts.toMillis() : ts?.toDate ? ts.toDate().getTime() : Number(ts || 0));
        merged.sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
        setNotifications(merged);
      } catch (e) {
        console.log('Error fetching notifications', e);
      } finally {
        setLoading(false);
      }
    };

    fetchNotifications();
  }, [user?.uid]);

  const formatDate = (ts: any) => {
    if (!ts) return '';
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleDateString('es-AR', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  };

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={Colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Notificaciones</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
        {/* Preferencias */}
        <Text style={styles.sectionTitle}>Ajustes de alertas</Text>
        <View style={styles.card}>
          {[
            { key: 'prefTrips' as const, label: 'Solicitudes de viajes cercanos', val: prefTrips, desc: 'Avisar por sonido y pantalla cuando haya viajes libres.' },
            { key: 'prefOffers' as const, label: 'Bonos y promociones', val: prefOffers, desc: 'Notificar sobre multiplicadores de tarifas e incentivos.' },
            { key: 'prefSystem' as const, label: 'Actualizaciones del sistema', val: prefSystem, desc: 'Alertas de seguridad, cuenta y mantenimiento de la app.' },
          ].map((item, index) => (
            <View key={item.label} style={[styles.prefRow, index > 0 && styles.prefBorder]}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={styles.prefLabel}>{item.label}</Text>
                <Text style={styles.prefDesc}>{item.desc}</Text>
              </View>
              <Switch
                value={item.val}
                onValueChange={(v) => updatePref(item.key, v)}
                trackColor={{ false: Colors.border, true: Colors.accent + '60' }}
                thumbColor={item.val ? Colors.accent : Colors.textMuted}
                ios_backgroundColor={Colors.border}
              />
            </View>
          ))}
        </View>

        {/* Lista de Alertas */}
        <Text style={styles.sectionTitle}>Mensajes recibidos</Text>

        {loading ? (
          <ActivityIndicator color={Colors.primary} style={{ marginTop: 20 }} />
        ) : notifications.length === 0 ? (
          <View style={styles.emptyContainer}>
            <Ionicons name="notifications-off-outline" size={48} color={Colors.textMuted} />
            <Text style={styles.emptyText}>Sin notificaciones recibidas aún</Text>
          </View>
        ) : (
          <View style={styles.list}>
            {notifications.map(item => (
              <View key={item.id} style={[styles.notifCard, !item.read && styles.unreadCard]}>
                <View style={styles.notifIconHeader}>
                  <View style={[styles.iconBg, { backgroundColor: item.type === 'promo' ? Colors.accent + '15' : Colors.primary + '15' }]}>
                    <Ionicons 
                      name={item.type === 'promo' ? 'gift' : 'information-circle'} 
                      size={20} 
                      color={item.type === 'promo' ? Colors.accent : Colors.primary} 
                    />
                  </View>
                  <Text style={styles.notifDate}>{formatDate(item.createdAt)}</Text>
                  {!item.read && <View style={styles.unreadDot} />}
                </View>
                <Text style={styles.notifTitle}>{item.title}</Text>
                <Text style={styles.notifBody}>{item.body}</Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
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
  headerTitle: { fontSize: 18, fontFamily: 'Quicksand-Bold', color: Colors.white },
  content: { padding: 20, gap: 16, paddingBottom: 40 },
  sectionTitle: { fontSize: 16, fontFamily: 'Quicksand-Bold', color: Colors.textPrimary, marginTop: 8 },
  card: {
    backgroundColor: Colors.white, borderRadius: 20, paddingHorizontal: 16,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, elevation: 2,
  },
  prefRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 16 },
  prefBorder: { borderTopWidth: 1, borderTopColor: Colors.border },
  prefLabel: { fontSize: 14, fontFamily: 'Quicksand-Bold', color: Colors.textPrimary },
  prefDesc: { fontSize: 11, fontFamily: 'Quicksand-Regular', color: Colors.textSecondary, marginTop: 3, lineHeight: 15 },
  emptyContainer: { alignItems: 'center', justifyContent: 'center', padding: 40, gap: 12 },
  emptyText: { fontSize: 14, fontFamily: 'Quicksand-Medium', color: Colors.textSecondary },
  list: { gap: 12 },
  notifCard: {
    backgroundColor: Colors.white, borderRadius: 20, padding: 16, gap: 8,
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.05, elevation: 2,
  },
  unreadCard: { borderColor: Colors.accent + '40', borderWidth: 1 },
  notifIconHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  iconBg: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  notifDate: { flex: 1, fontSize: 11, fontFamily: 'Quicksand-Regular', color: Colors.textMuted },
  unreadDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: Colors.accent },
  notifTitle: { fontSize: 14, fontFamily: 'Quicksand-Bold', color: Colors.textPrimary },
  notifBody: { fontSize: 12, fontFamily: 'Quicksand-Regular', color: Colors.textSecondary, lineHeight: 18 },
});
