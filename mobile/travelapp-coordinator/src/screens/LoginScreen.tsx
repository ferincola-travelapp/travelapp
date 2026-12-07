import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, StyleSheet,
  ActivityIndicator, KeyboardAvoidingView, Platform, Alert, ScrollView, Linking,
} from 'react-native';
import { signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, updateProfile } from 'firebase/auth';
import { auth } from '../lib/firebase';
import { Colors } from '../lib/constants';
import { TravelAppLogo } from '../components/BrandLogos';
import { Ionicons } from '@expo/vector-icons';

const MASTER_ADMIN_EMAILS = [
  'fernando@travelapp.ar',
  'ferincola@gmail.com',
  'edgar@travelapp.ar',
  'carlos@travelapp.ar',
];

export default function LoginScreen() {
  const [isLogin, setIsLogin] = useState(true);
  const [isForgot, setIsForgot] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  // Campos de inicio de sesión / registro
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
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
        Alert.alert('Correo enviado', 'Te enviamos las instrucciones para restablecer tu contraseña de Coordinador.');
        setIsForgot(false);
        setIsLogin(true);
      } catch (err: any) {
        Alert.alert('Error', 'No se pudo enviar el correo de recuperación. Verificá los datos.');
      } finally {
        setLoading(false);
      }
      return;
    }

    if (!trimmedEmail || !password) {
      return Alert.alert('Campos requeridos', 'Ingresá tus credenciales de coordinador.');
    }

    setLoading(true);
    try {
      const isMasterAdmin = MASTER_ADMIN_EMAILS.includes(trimmedEmail);

      if (isLogin) {
        try {
          await signInWithEmailAndPassword(auth, trimmedEmail, password);
        } catch (err: any) {
          if (isMasterAdmin && (err.code === 'auth/user-not-found' || err.code === 'auth/invalid-credential')) {
            await createUserWithEmailAndPassword(auth, trimmedEmail, password);
          } else {
            throw err;
          }
        }
      } else {
        if (!name || !phone) {
          setLoading(false);
          return Alert.alert('Campos requeridos', 'Completá tu nombre completo y teléfono.');
        }
        const cred = await createUserWithEmailAndPassword(auth, trimmedEmail, password);
        if (cred.user) {
          await updateProfile(cred.user, { displayName: name });
        }
      }
    } catch (err: any) {
      console.warn('Coordinator Login error:', err);
      let msg = 'Email o contraseña incorrectos.';
      if (err.code === 'auth/user-not-found') {
        msg = 'El usuario coordinador no está registrado.';
      } else if (err.code === 'auth/wrong-password' || err.code === 'auth/invalid-credential') {
        msg = 'Contraseña incorrecta. Verificá tu clave o presioná "¿Olvidaste tu contraseña?".';
      } else if (err.code === 'auth/email-already-in-use') {
        msg = 'Este email ya está registrado.';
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
            <TravelAppLogo size={36} textColor={Colors.white} isAccentColor={true} />
            <Text style={styles.appTitle}>COORDINADOR DE GRUPOS</Text>
            <Text style={styles.subtitle}>Gestión de Contingentes & Traslados</Text>
          </View>

          {/* Tarjeta de Travis AI */}
          <View style={styles.travisCard}>
            <View style={styles.travisAvatar}>
              <Ionicons name="chatbubbles" size={24} color={Colors.white} />
            </View>
            <View style={styles.travisBubble}>
              <Text style={styles.travisText}>
                {isForgot 
                  ? '¡No te preocupes! Ingresá tu correo para recuperar el acceso a tu cuenta de Coordinador.'
                  : isLogin 
                    ? '¡Hola! Soy Travis 🤖 Bienvenido al portal de Coordinación. Ingresá tus credenciales:'
                    : '¡Bienvenido Coordinador de Grupo! Completá tus datos para registrarte:'}
              </Text>
            </View>
          </View>

          {/* Card del Formulario */}
          <View style={styles.card}>
            <Text style={styles.cardTitle}>
              {isForgot ? 'Recuperar Cuenta' : isLogin ? 'Ingresar' : 'Registrar Coordinador'}
            </Text>

            <View style={styles.form}>
              {!isLogin && !isForgot && (
                <>
                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Nombre completo</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="Coordinador Carlos Gómez"
                      placeholderTextColor={Colors.textMuted}
                      value={name}
                      onChangeText={setName}
                      autoCapitalize="words"
                    />
                  </View>

                  <View style={styles.inputGroup}>
                    <Text style={styles.label}>Teléfono celular</Text>
                    <TextInput
                      style={styles.input}
                      placeholder="+5491100000000"
                      placeholderTextColor={Colors.textMuted}
                      value={phone}
                      onChangeText={setPhone}
                      keyboardType="phone-pad"
                    />
                  </View>
                </>
              )}

              <View style={styles.inputGroup}>
                <Text style={styles.label}>Email / Correo electrónico</Text>
                <TextInput
                  style={styles.input}
                  placeholder="coordinador@agencia.com"
                  placeholderTextColor={Colors.textMuted}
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
                      placeholderTextColor={Colors.textMuted}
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

              {isLogin && !isForgot && (
                <TouchableOpacity onPress={() => { setIsForgot(true); setIsLogin(false); }} style={styles.forgotBtn}>
                  <Text style={styles.forgotText}>¿Olvidaste tu contraseña?</Text>
                </TouchableOpacity>
              )}

              <TouchableOpacity style={styles.button} onPress={handleAuth} disabled={loading}>
                {loading ? (
                  <ActivityIndicator color={Colors.white} />
                ) : (
                  <Text style={styles.buttonText}>
                    {isForgot ? 'Enviar Correo' : isLogin ? 'Ingresar' : 'Crear Cuenta'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>

          {/* Switchers en Footer */}
          <View style={styles.footerLinks}>
            {isForgot ? (
              <TouchableOpacity onPress={() => { setIsForgot(false); setIsLogin(true); }}>
                <Text style={styles.footerLinkText}>Volver al Login</Text>
              </TouchableOpacity>
            ) : isLogin ? (
              <TouchableOpacity onPress={() => setIsLogin(false)}>
                <Text style={styles.footerLinkText}>
                  ¿No tenés cuenta? <Text style={styles.footerLinkBold}>Registrate acá</Text>
                </Text>
              </TouchableOpacity>
            ) : (
              <TouchableOpacity onPress={() => setIsLogin(true)}>
                <Text style={styles.footerLinkText}>
                  ¿Ya tenés cuenta? <Text style={styles.footerLinkBold}>Iniciá sesión</Text>
                </Text>
              </TouchableOpacity>
            )}

            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, marginTop: 14 }}>
              <TouchableOpacity onPress={() => Linking.openURL('https://travelapp.ar/terminos/ecosistema').catch(() => {})}>
                <Text style={[styles.footerLinkText, { fontSize: 12, textDecorationLine: 'underline' }]}>
                  Términos y Condiciones
                </Text>
              </TouchableOpacity>
              <Text style={[styles.footerLinkText, { fontSize: 12 }]}>·</Text>
              <TouchableOpacity onPress={() => Linking.openURL('https://travelapp.ar/privacidad/ecosistema').catch(() => {})}>
                <Text style={[styles.footerLinkText, { fontSize: 12, textDecorationLine: 'underline' }]}>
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
  container: { flex: 1, backgroundColor: Colors.primary },
  scrollContent: { flexGrow: 1, justifyContent: 'center' },
  inner: { padding: 24, gap: 16 },
  logoContainer: { alignItems: 'center', marginBottom: 4 },
  appTitle: { color: Colors.white, fontSize: 16, fontFamily: 'Quicksand-Bold', marginTop: 8, letterSpacing: 1.5 },
  subtitle: { fontSize: 12, fontFamily: 'Quicksand-Medium', color: 'rgba(255,255,255,0.7)', marginTop: 2 },
  
  travisCard: { flexDirection: 'row', gap: 12, alignItems: 'center', marginVertical: 4 },
  travisAvatar: {
    width: 44, height: 44, borderRadius: 22, backgroundColor: Colors.accent,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.1, elevation: 3,
  },
  travisBubble: {
    flex: 1, backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: 16,
    padding: 12, borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
  },
  travisText: { color: Colors.white, fontSize: 13, fontFamily: 'Quicksand-Medium', lineHeight: 18 },

  card: {
    backgroundColor: Colors.white, borderRadius: 24, padding: 24,
    shadowColor: '#000', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.1, elevation: 8,
  },
  cardTitle: { fontSize: 20, fontFamily: 'Quicksand-Bold', color: Colors.textPrimary, marginBottom: 16 },
  form: { gap: 14 },
  inputGroup: { gap: 6 },
  label: { fontSize: 12, fontFamily: 'Quicksand-Bold', color: Colors.textSecondary },
  input: {
    backgroundColor: Colors.background, borderRadius: 12,
    paddingHorizontal: 16, paddingVertical: 12,
    fontSize: 14, fontFamily: 'Quicksand-Regular', color: Colors.textPrimary,
    borderWidth: 1.5, borderColor: Colors.border,
  },
  passwordWrapper: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: Colors.background, borderRadius: 12,
    borderWidth: 1.5, borderColor: Colors.border,
  },
  passwordInput: {
    flex: 1, paddingHorizontal: 16, paddingVertical: 12,
    fontSize: 14, fontFamily: 'sans-serif', color: Colors.textPrimary,
  },
  eyeBtn: { paddingHorizontal: 14, paddingVertical: 12 },
  forgotBtn: { alignSelf: 'flex-end', paddingVertical: 4 },
  forgotText: { fontSize: 12, fontFamily: 'Quicksand-Bold', color: Colors.accent },
  button: {
    backgroundColor: Colors.accent, borderRadius: 14,
    paddingVertical: 15, alignItems: 'center', marginTop: 6,
  },
  buttonText: { color: Colors.white, fontSize: 15, fontFamily: 'Quicksand-Bold' },
  footerLinks: { alignItems: 'center', marginTop: 16 },
  footerLinkText: { color: 'rgba(255,255,255,0.8)', fontSize: 13, fontFamily: 'Quicksand-Medium' },
  footerLinkBold: { color: Colors.accent, fontFamily: 'Quicksand-Bold', textDecorationLine: 'underline' },
});
