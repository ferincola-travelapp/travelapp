import React, { useEffect, useState, useCallback } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { User, onAuthStateChanged, signOut } from 'firebase/auth';
import { ActivityIndicator, Alert, Text, TouchableOpacity, View } from 'react-native';
import { auth } from '../lib/firebase';
import { getOrInitSupervisorProfile, SupervisorData } from '../lib/supervisorService';
import { SupervisorPanicOverlay } from '../components/SupervisorPanicOverlay';

import LoginScreen from '../screens/LoginScreen';
import HomeScreen from '../screens/HomeScreen';
import DriversListScreen from '../screens/DriversListScreen';
import DriverDetailScreen from '../screens/DriverDetailScreen';
import DocumentAlertsScreen from '../screens/DocumentAlertsScreen';
import WalletSupervisorScreen from '../screens/WalletSupervisorScreen';
import MessagingScreen from '../screens/MessagingScreen';
import FleetMapScreen from '../screens/FleetMapScreen';

const Stack = createNativeStackNavigator();

export default function RootNavigator() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [checkingRole, setCheckingRole] = useState(false);
  const [authorizedProfile, setAuthorizedProfile] = useState<SupervisorData | null>(null);
  const [roleError, setRoleError] = useState<string | null>(null);

  const verifyRole = useCallback(async (u: User | null) => {
    if (!u) {
      setAuthorizedProfile(null);
      setRoleError(null);
      setCheckingRole(false);
      return;
    }
    setCheckingRole(true);
    setRoleError(null);
    try {
      const prof = await getOrInitSupervisorProfile();
      if (!prof) {
        throw new Error('UNAUTHORIZED_ROLE');
      }
      setAuthorizedProfile(prof);
    } catch (err: any) {
      if (err?.message === 'UNAUTHORIZED_ROLE') {
        Alert.alert(
          'Acceso Restringido',
          'Esta aplicación es exclusiva para Supervisores y Auditores autorizados.'
        );
        await signOut(auth).catch(() => {});
        setAuthorizedProfile(null);
      } else if (err?.message === 'SUPERVISOR_SUSPENDED') {
        Alert.alert(
          'Cuenta Suspendida',
          'Tu acceso de supervisión está suspendido. Contactá a administración central.'
        );
        await signOut(auth).catch(() => {});
        setAuthorizedProfile(null);
      } else if (err?.message === 'SUPERVISOR_PENDING') {
        setAuthorizedProfile(null);
        setRoleError('Tu solicitud de Supervisor está pendiente de habilitación por RRHH / Administración Central.');
      } else {
        setAuthorizedProfile(null);
        setRoleError('No pudimos verificar tus permisos de Supervisor. Revisá tu conexión e intentá nuevamente.');
      }
    } finally {
      setCheckingRole(false);
    }
  }, []);

  useEffect(() => {
    let isMounted = true;

    const safetyTimer = setTimeout(() => {
      if (isMounted) setLoading(false);
    }, 3500);

    let unsub = () => {};
    try {
      unsub = onAuthStateChanged(
        auth,
        (u) => {
          if (isMounted) {
            setUser(u);
            setLoading(false);
            clearTimeout(safetyTimer);
            verifyRole(u);
          }
        },
        (error) => {
          console.warn('Auth state error in supervisor app:', error);
          if (isMounted) {
            setLoading(false);
            clearTimeout(safetyTimer);
          }
        }
      );
    } catch (err) {
      console.warn('Auth listener mount error:', err);
      if (isMounted) {
        setLoading(false);
        clearTimeout(safetyTimer);
      }
    }

    return () => {
      isMounted = false;
      clearTimeout(safetyTimer);
      unsub();
    };
  }, [verifyRole]);

  if (loading || (user && checkingRole)) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0F172A', gap: 12 }}>
        <ActivityIndicator size="large" color="#38BDF8" />
        <Text style={{ color: '#94A3B8', fontSize: 13 }}>Verificando credenciales de supervisión...</Text>
      </View>
    );
  }

  if (user && roleError && !authorizedProfile) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0F172A', padding: 24, gap: 16 }}>
        <Text style={{ color: '#FFFFFF', fontSize: 17, fontWeight: '700', textAlign: 'center' }}>
          Error de verificación
        </Text>
        <Text style={{ color: '#CBD5E1', fontSize: 13, textAlign: 'center' }}>{roleError}</Text>
        <TouchableOpacity
          onPress={() => verifyRole(user)}
          style={{ backgroundColor: '#0284C7', paddingHorizontal: 22, paddingVertical: 12, borderRadius: 12 }}
        >
          <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Reintentar</Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => signOut(auth).catch(() => {})}
          style={{ paddingVertical: 8 }}
        >
          <Text style={{ color: '#F87171', fontWeight: '600' }}>Cerrar Sesión</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const isAuthenticatedSupervisor = Boolean(user && authorizedProfile);

  return (
    <NavigationContainer>
      <Stack.Navigator screenOptions={{ headerShown: false }}>
        {!isAuthenticatedSupervisor ? (
          <Stack.Screen name="Login" component={LoginScreen} />
        ) : (
          <>
            <Stack.Screen name="Home" component={HomeScreen} />
            <Stack.Screen name="FleetMap" component={FleetMapScreen} />
            <Stack.Screen name="DriversList" component={DriversListScreen} />
            <Stack.Screen name="DriverDetail" component={DriverDetailScreen} />
            <Stack.Screen name="DocumentAlerts" component={DocumentAlertsScreen} />
            <Stack.Screen name="WalletSupervisor" component={WalletSupervisorScreen} />
            <Stack.Screen name="Messaging" component={MessagingScreen} />
          </>
        )}
      </Stack.Navigator>
      {isAuthenticatedSupervisor ? <SupervisorPanicOverlay /> : null}
    </NavigationContainer>
  );
}
