import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ActivityIndicator, KeyboardAvoidingView, Platform, Alert, ScrollView, Linking,
} from 'react-native';
import { signInWithEmailAndPassword, sendPasswordResetEmail } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { Colors } from '../lib/constants';
import { TravelAppLogo } from '../components/BrandLogos';
import { Ionicons } from '@expo/vector-icons';

export default function LoginScreen() {
  const [isForgot, setIsForgot] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Campos de autenticación
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleAuth = async () => {
    const trimmedEmail = email.trim().toLowerCase();

    if (isForgot) {
      if (!trimmedEmail || !trimmedEmail.includes('@')) {
        return Alert.alert('Campo requerido', 'Ingresá tu email para restablecer la contraseña.');
      }
      setLoading(true);
      try {
        await sendPasswordResetEmail(auth, trimmedEmail);
        Alert.alert('Correo enviado', 'Te enviamos las instrucciones para restablecer tu contraseña de Supervisor.');
        setIsForgot(false);
      } catch (err: any) {
        Alert.alert('Error', 'No se pudo enviar el correo de recuperación. Verificá los datos.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!trimmedEmail || !password) {
      return Alert.alert('Campos requeridos', 'Ingresá tus credenciales de supervisor.');
    }

    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, trimmedEmail, password);
    } catch (err: any) {
      console.warn('Supervisor Login error:', err);
      let msg = 'Email o contraseña incorrectos.';
      if (err.code === 'auth/user-not-found') {
        msg = 'El usuario de supervisión no está registrado.';
      } else if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        msg = 'Contraseña incorrecta. Verificá tu clave o presioná "¿Olvidaste tu contraseña?".';
      } else if (err.message) {
        msg = err.message;
      }
      Alert.alert('Error de Autenticación', msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView style={styles.container} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <View style={styles.inner}>
          
          {/* Logo Central */}
          <View style={styles.logoContainer}>
            <TravelAppLogo size={180} textColor={Colors.white} />
            <Text style={styles.appTitle}>SUPERVISOR DE FLOTA</Text>
            <Text style={styles.subtitle}>Centro de Auditoría & Control Operativo</Text>
          </View>

          {/* Tarjeta Informativa Travis AI */}
          <View style={styles.travisCard}>
            <View style={styles.travisAvatar}>
              <Ionicons name="shield-checkmark" size={24} color={Colors.white} />
            </View>
            <View style={styles.travisBubble}>
              <Text style={styles.travisText}>
                {isForgot 
                  ? 'Ingresá tu correo oficial para recuperar el acceso a tu cuenta de Supervisión.'
                  : '¡Bienvenido Inspector! Accedé al control de unidades, choferes y documentación:'}
              </Text>
            </View>
          </View>

          {/* Formulario de Login */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {isForgot ? 'Recuperar Acceso' : 'Ingreso de Guardia'}
            </Text>

            <View style={styles.form}>
              <View style={styles.inputGroup}>
                <Text style={styles.label}>Email corporativo / usuario</Text>
                <TextInput
                  style={styles.input}
                  placeholder="supervisor@travelapp.ar"
                  placeholderTextColor="#64748B"
                  value={email}
                  onChangeText={setEmail}
                  keyboardType="email-address"
                  autoCapitalize="none"
                />
              </View>

              {!isForgot && (
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Contraseña</Text>
                  <View style={styles.passwordWrapper}>
                    <TextInput
                      style={styles.passwordInput}
                      placeholder="••••••••"
                      placeholderTextColor="#64748B"
                      value={password}
                      onChangeText={setPassword}
                      secureTextEntry={!showPassword}
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword(!showPassword)}
                      style={styles.eyeBtn}
                      activeOpacity={0.7}
                    >
                      <Ionicons
                        name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                        size={20}
                        color="#64748B"
                      />
                    </TouchableOpacity>
                  </View>
                </View>
              )}

              {!isForgot && (
                <TouchableOpacity onPress={() => setIsForgot(true)} style={styles.forgotBtn}>
                  <Text style={styles.forgotText}>¿Olvidaste tu contraseña?</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity style={styles.button} onPress={handleAuth} disabled={loading}>
                {loading ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <Text style={styles.buttonText}>
                    {isForgot ? 'Enviar Instrucciones' : 'Ingresar a la Central'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Switchers en Footer */}
          <View style={styles.footerLinks}>
            {isForgot ? (
              <TouchableOpacity onPress={() => setIsForgot(false)}>
                <Text style={styles.footerLinkText}>Volver al Login</Text>
              </TouchableOpacity>
            ) : (
              <Text style={styles.footerLinkText}>
                Altas de inspectores gestionadas por Concorde 360
              </Text>
            )}
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 12 }}>
              <TouchableOpacity onPress={() => Linking.openURL('https://travelapp.ar/terminos/travelcab').catch(() => {})}>
                <Text style={[styles.footerLinkText, { textDecorationLine: 'underline' }]}>
                  Términos y Condiciones
                </Text>
              </TouchableOpacity>
              <Text style={styles.footerLinkText}>·</Text>
              <TouchableOpacity onPress={() => Linking.openURL('https://travelapp.ar/privacidad/travelcab').catch(() => {})}>
                <Text style={[styles.footerLinkText, { textDecorationLine: 'underline' }]}>
                  Política de Privacidad
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0A2A5B' },
  scrollContent: { flexGrow: 1, justifyContent: 'center' },
  inner: { padding: 24, gap: 16 },
  logoContainer: { alignItems: 'center', marginBottom: 4 },
  appTitle: { color: Colors.white, fontSize: 18, fontFamily: 'Quicksand-Bold', marginTop: 8, letterSpacing: 1.5 },
  subtitle: { fontSize: 12, fontFamily: 'Quicksand-Medium', color: '#CBD5E1', marginTop: 2 },
  
  travisCard: { flexDirection: 'row', gap: 12, alignItems: 'center', marginVertical: 4 },
  travisAvatar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: '#0284C7',
    alignItems: 'center', justifyContent: 'center',
  },
  travisBubble: {
    flex: 1, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 16,
    padding: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.2)',
  },
  travisText: { color: Colors.white, fontSize: 12, fontFamily: 'Quicksand-Medium', lineHeight: 17 },

  card: {
    backgroundColor: '#FFFFFF', borderRadius: 24, padding: 24,
    borderWidth: 1, borderColor: '#E2E8F0',
    shadowColor: '#000', shadowOffset: { width: 0, height: 8 }, shadowOpacity: 0.16, shadowRadius: 16, elevation: 8,
  },
  cardTitle: { fontSize: 19, fontFamily: 'Quicksand-Bold', color: '#0A2A5B', marginBottom: 14 },
  form: { gap: 12 },
  inputGroup: { gap: 4 },
  label: { fontSize: 12, fontFamily: 'Quicksand-Bold', color: '#475569' },
  input: {
    backgroundColor: '#F8FAFC', borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 12,
    fontSize: 14, fontFamily: 'Quicksand-Regular', color: '#0F172A',
    borderWidth: 1.5, borderColor: '#E2E8F0',
  },
  passwordWrapper: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: '#F8FAFC', borderRadius: 12,
    borderWidth: 1.5, borderColor: '#E2E8F0',
  },
  passwordInput: {
    flex: 1, paddingHorizontal: 16, paddingVertical: 12,
    fontSize: 14, fontFamily: 'sans-serif', color: '#0F172A',
  },
  eyeBtn: { paddingHorizontal: 14, paddingVertical: 12 },
  forgotBtn: { alignSelf: 'flex-end', paddingVertical: 4 },
  forgotText: { fontSize: 12, fontFamily: 'Quicksand-Bold', color: '#0284C7' },
  button: {
    backgroundColor: '#0A2A5B', borderRadius: 14,
    paddingVertical: 14, alignItems: 'center', marginTop: 6,
  },
  buttonText: { color: Colors.white, fontSize: 15, fontFamily: 'Quicksand-Bold' },
  footerLinks: { alignItems: 'center', marginTop: 12 },
  footerLinkText: { color: '#CBD5E1', fontSize: 12, fontFamily: 'Quicksand-Medium', textAlign: 'center' },
  footerLinkBold: { color: '#38BDF8', fontFamily: 'Quicksand-Bold', textDecorationLine: 'underline' },
});
