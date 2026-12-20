import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Modal, Linking, TextInput, Image, ActivityIndicator, Platform } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as ImagePicker from 'expo-image-picker';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { auth, db, uploadDriverImageToStorage, resolveProfilePhotoUrl, syncProfilePhotoAcrossCollections } from '../lib/firebase';
import { doc, updateDoc, setDoc, onSnapshot, collection, query, where, orderBy, limit } from 'firebase/firestore';
import { signOut, deleteUser } from 'firebase/auth';
import { Colors } from '../lib/constants';
import { clearDriverPushToken } from '../lib/notificationsService';
import { stopDriverBackgroundLocation } from '../lib/backgroundLocationTask';

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const modalBottomPad = insets.bottom > 0 ? insets.bottom + 16 : (Platform.OS === 'android' ? 52 : 24);
  const navigation = useNavigation<any>();
  const user = auth.currentUser;
  const initials = (user?.displayName || 'C')[0].toUpperCase();

  const [supportModalVisible, setSupportModalVisible] = useState(false);
  const [vehicleModalVisible, setVehicleModalVisible] = useState(false);
  const [docsModalVisible, setDocsModalVisible] = useState(false);

  const [driverRating, setDriverRating] = useState<number>(5.0);
  const [totalTrips, setTotalTrips] = useState<number>(0);
  const [registrationType, setRegistrationType] = useState<'direct' | 'supervisor'>('direct');
  const [supervisorCode, setSupervisorCode] = useState<string>('');
  const [driverPhotoUrl, setDriverPhotoUrl] = useState<string>(() =>
    resolveProfilePhotoUrl(user?.photoURL)
  );
  const [isAdminUser, setIsAdminUser] = useState<boolean>(false);
  const driverDocPhotoRef = React.useRef<string>('');
  const userDocPhotoRef = React.useRef<string>('');
  const [uploadingProfilePhoto, setUploadingProfilePhoto] = useState(false);
  const [vehiclePhotoBase64, setVehiclePhotoBase64] = useState<string | null>(null);
  const [driverStatus, setDriverStatus] = useState<string>('Pendiente');
  const [driverApproved, setDriverApproved] = useState<boolean>(false);
  const [driverSuspended, setDriverSuspended] = useState<boolean>(false);
  const [driverDocs, setDriverDocs] = useState<Record<string, any>>({});
  const [mpLinked, setMpLinked] = useState<boolean>(false);

  // Vehicle State (100% Real from Firestore)
  const [vehicleData, setVehicleData] = useState({
    brand: '',
    model: '',
    color: '',
    plate: '',
    category: 'TravelCab Standard',
    photoUrl: '',
  });
  const [savingVehicle, setSavingVehicle] = useState(false);

  useEffect(() => {
    if (!user?.uid) return;
    const syncResolvedPhoto = () => {
      const merged = resolveProfilePhotoUrl(
        driverDocPhotoRef.current,
        userDocPhotoRef.current,
        user?.photoURL
      );
      if (merged) {
        setDriverPhotoUrl(merged);
      }
    };

    const unsubUser = onSnapshot(
      doc(db, 'users', user.uid),
      (uSnap) => {
        if (!uSnap.exists()) return;
        const uData = uSnap.data();
        const role = String(uData?.role || uData?.rol || '').toLowerCase();
        setIsAdminUser(
          Boolean(
            uData?.isAdmin === true ||
              uData?.is_owner === true ||
              ['admin', 'super_admin', 'superadmin', 'admin_global'].includes(role)
          )
        );
        userDocPhotoRef.current = resolveProfilePhotoUrl(
          uData.photoURL,
          uData.photoUrl,
          uData.profilePhotoUrl,
          uData.profilePhoto,
          uData.avatar,
          uData.avatarUrl
        );
        syncResolvedPhoto();
      },
      () => {}
    );

    const unsubDriver = onSnapshot(doc(db, 'drivers', user.uid), (snap) => {
      if (snap.exists()) {
        const data = snap.data();
        if (typeof data.rating === 'number') setDriverRating(data.rating);
        if (typeof data.totalTrips === 'number') setTotalTrips(data.totalTrips);
        const resolvedSupCode = String(data.supervisorCode || data.referredBySupervisorCode || '').trim();
        setRegistrationType(data.registrationType === 'supervisor' || Boolean(resolvedSupCode) ? 'supervisor' : 'direct');
        setSupervisorCode(resolvedSupCode);
        driverDocPhotoRef.current = resolveProfilePhotoUrl(
          data.photoUrl,
          data.photoURL,
          data.profilePhotoUrl,
          data.profilePhoto,
          data.avatar,
          data.avatarUrl,
          data.documents?.profilePhoto
        );
        syncResolvedPhoto();
        if (data.status) setDriverStatus(data.status);
        setDriverSuspended(Boolean(data.isSuspended));
        setDriverApproved(
          !data.isSuspended &&
            (data.isApproved === true ||
              ['Activo', 'active', 'approved'].includes(String(data.status || '')))
        );
        setDriverDocs(data.documents || {});
        setMpLinked(Boolean(data.mpLinked || data.mercadoPagoLinked || data.mpStatus === 'active'));
        if (data.activeVehicle) {
          setVehicleData({
            brand: data.activeVehicle.brand || '',
            model: data.activeVehicle.model || '',
            color: data.activeVehicle.color || '',
            plate: data.activeVehicle.plate || '',
            category: data.activeVehicle.category || 'TravelCab Standard',
            photoUrl: data.activeVehicle.photoUrl || data.vehiclePhotoUrl || '',
          });
        }
      }
    });

    const qTrips = query(
      collection(db, 'trips'),
      where('driverId', '==', user.uid),
      where('status', '==', 'completed'),
      orderBy('createdAt', 'desc'),
      limit(100)
    );
    const unsubTrips = onSnapshot(qTrips, (snap) => {
      setTotalTrips((prev) => Math.max(prev, snap.size));
    });

    return () => {
      unsubUser();
      unsubDriver();
      unsubTrips();
    };
  }, [user?.uid]);

  const saveDriverProfilePhotoAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    if (!user?.uid || (!asset?.uri && !asset?.base64)) return;
    setUploadingProfilePhoto(true);
    try {
      const uploadedUrl = await uploadDriverImageToStorage(
        asset.uri,
        `drivers/${user.uid}/avatar_${Date.now()}.jpg`,
        asset.base64
      );
      if (!uploadedUrl) throw new Error('No se obtuvo URL de imagen');
      setDriverPhotoUrl(uploadedUrl);
      await syncProfilePhotoAcrossCollections(user.uid, uploadedUrl, 'drivers');
      Alert.alert('¡Foto Actualizada!', 'Tu foto de perfil de conductor se guardó correctamente.');
    } catch (err: any) {
      console.warn('Error saving driver profile photo:', err);
      Alert.alert(
        'Error al guardar foto',
        err?.message || 'No se pudo guardar tu foto de perfil. Intentá nuevamente.'
      );
    } finally {
      setUploadingProfilePhoto(false);
    }
  };

  useEffect(() => {
    if (!user?.uid || Platform.OS !== 'android') return;
    ImagePicker.getPendingResultAsync()
      .then((res) => {
        if (res && !('code' in res) && !res.canceled && res.assets?.[0]) {
          saveDriverProfilePhotoAsset(res.assets[0]);
        }
      })
      .catch(() => {});
  }, [user?.uid]);

  const handlePickDriverProfilePhoto = () => {
    if (uploadingProfilePhoto) return;
    Alert.alert('Foto de Perfil', 'Elegí cómo querés actualizar tu foto de conductor:', [
      {
        text: 'Tomar Foto con Cámara 📷',
        onPress: async () => {
          try {
            const { status } = await ImagePicker.requestCameraPermissionsAsync();
            if (status !== 'granted') {
              Alert.alert('Permiso requerido', 'Necesitamos acceso a la cámara para tomar tu foto.');
              return;
            }
            const result = await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              aspect: [1, 1],
              quality: 0.35,
              base64: true,
            });
            if (!result.canceled && result.assets?.[0]) {
              await saveDriverProfilePhotoAsset(result.assets[0]);
            }
          } catch {
            Alert.alert('Error', 'No se pudo abrir la cámara.');
          }
        },
      },
      {
        text: 'Seleccionar de Galería 🖼️',
        onPress: async () => {
          try {
            const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (status !== 'granted') {
              Alert.alert('Permiso requerido', 'Necesitamos acceso a tu galería.');
              return;
            }
            const result = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              aspect: [1, 1],
              quality: 0.35,
              base64: true,
            });
            if (!result.canceled && result.assets?.[0]) {
              await saveDriverProfilePhotoAsset(result.assets[0]);
            }
          } catch {
            Alert.alert('Error', 'No se pudo abrir la galería.');
          }
        },
      },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  const handlePickVehiclePhoto = () => {
    Alert.alert('Foto del Vehículo', '¿Cómo querés cargar la foto exterior del auto?', [
      {
        text: 'Tomar Foto con Cámara 📷',
        onPress: async () => {
          try {
            const { status } = await ImagePicker.requestCameraPermissionsAsync();
            if (status !== 'granted') {
              Alert.alert('Permiso requerido', 'Necesitamos acceso a la cámara.');
              return;
            }
            const result = await ImagePicker.launchCameraAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              aspect: [16, 9],
              quality: 0.35,
              base64: true,
            });
            if (!result.canceled && result.assets?.[0]?.uri) {
              setVehiclePhotoBase64(result.assets[0].base64 || null);
              setVehicleData((prev) => ({ ...prev, photoUrl: result.assets[0].uri }));
            }
          } catch {
            Alert.alert('Error', 'No se pudo abrir la cámara.');
          }
        },
      },
      {
        text: 'Seleccionar de Galería 🖼️',
        onPress: async () => {
          try {
            const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
            if (status !== 'granted') {
              Alert.alert('Permiso requerido', 'Necesitamos acceso a tu galería para subir la foto del vehículo.');
              return;
            }
            const result = await ImagePicker.launchImageLibraryAsync({
              mediaTypes: ['images'],
              allowsEditing: true,
              aspect: [16, 9],
              quality: 0.35,
              base64: true,
            });
            if (!result.canceled && result.assets?.[0]?.uri) {
              setVehiclePhotoBase64(result.assets[0].base64 || null);
              setVehicleData((prev) => ({ ...prev, photoUrl: result.assets[0].uri }));
            }
          } catch {
            Alert.alert('Error', 'No se pudo abrir la galería.');
          }
        },
      },
      { text: 'Cancelar', style: 'cancel' },
    ]);
  };

  const handleSaveVehicle = async () => {
    if (!vehicleData.brand.trim() || !vehicleData.plate.trim()) {
      Alert.alert('Datos incompletos', 'Por favor ingresá al menos la marca/modelo y la patente (dominio) del vehículo.');
      return;
    }
    setSavingVehicle(true);
    try {
      let uploadedPhotoUrl = vehicleData.photoUrl || '';
      if (user?.uid && ((uploadedPhotoUrl && !/^https?:\/\//i.test(uploadedPhotoUrl)) || vehiclePhotoBase64)) {
        uploadedPhotoUrl = await uploadDriverImageToStorage(
          uploadedPhotoUrl,
          `drivers/${user.uid}/vehicle_${Date.now()}.jpg`,
          vehiclePhotoBase64
        );
      }
      const normalizedVehicle = {
        ...vehicleData,
        brand: vehicleData.brand.trim(),
        plate: vehicleData.plate.trim().toUpperCase(),
        color: vehicleData.color.trim(),
        photoUrl: uploadedPhotoUrl,
      };
      if (user) {
        await updateDoc(doc(db, 'drivers', user.uid), {
          activeVehicle: normalizedVehicle,
          vehiclePhotoUrl: uploadedPhotoUrl || null,
          updatedAt: Date.now(),
        });
      }
      setVehicleData(normalizedVehicle);
      setVehiclePhotoBase64(null);
      setVehicleModalVisible(false);
      Alert.alert('¡Vehículo Actualizado!', 'Los datos y foto de tu vehículo activo fueron guardados en tiempo real.');
    } catch (err) {
      console.warn('Error saving vehicle:', err);
      Alert.alert('Error', 'No se pudieron actualizar los datos del vehículo.');
    } finally {
      setSavingVehicle(false);
    }
  };

  const handleLogout = () => {
    Alert.alert('Cerrar sesión', '¿Seguro que querés salir?', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Salir',
        style: 'destructive',
        onPress: async () => {
          await stopDriverBackgroundLocation().catch(() => {});
          const uid = auth.currentUser?.uid;
          if (uid) {
            await Promise.all([
              updateDoc(doc(db, 'drivers', uid), { isOnline: false, updatedAt: Date.now() }).catch(() => {}),
              setDoc(doc(db, 'drivers_public', uid), { isOnline: false, updatedAt: Date.now() }, { merge: true }).catch(() => {}),
              clearDriverPushToken(uid),
              AsyncStorage.removeItem('travelapp_driver_saved_credentials').catch(() => {}),
            ]);
          }
          await signOut(auth).catch(() => {});
        },
      },
    ]);
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Eliminar cuenta y datos',
      '¿Estás seguro de que querés eliminar permanentemente tu cuenta de conductor y todos tus datos asociados? Esta acción no se puede deshacer.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar permanentemente',
          style: 'destructive',
          onPress: async () => {
            try {
              await stopDriverBackgroundLocation().catch(() => {});
              const current = auth.currentUser;
              if (current) {
                const uid = current.uid;
                await Promise.all([
                  updateDoc(doc(db, 'drivers', uid), {
                    isOnline: false,
                    deletionRequested: true,
                    updatedAt: Date.now(),
                  }).catch(() => {}),
                  setDoc(doc(db, 'drivers_public', uid), { isOnline: false, updatedAt: Date.now() }, { merge: true }).catch(() => {}),
                  clearDriverPushToken(uid),
                  AsyncStorage.removeItem('travelapp_driver_saved_credentials').catch(() => {}),
                ]);
                await deleteUser(current);
              }
            } catch (e: any) {
              Alert.alert(
                'Reautenticación requerida',
                'Por seguridad, cerrá sesión, volvé a ingresar y solicitá nuevamente la eliminación de tu cuenta, o gestioná la baja desde nuestra web.',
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

  const handleSupportOption = (type: 'emergency' | 'whatsapp' | 'travis' | 'phone' | 'email') => {
    setSupportModalVisible(false);
    if (type === 'emergency') {
      Linking.openURL('tel:911').catch(() => {});
    } else if (type === 'phone') {
      Linking.openURL('tel:08102200018').catch(() => {});
    } else if (type === 'email') {
      Linking.openURL('mailto:soporte@travelapp.ar?subject=Soporte%20Conductor%20TravelApp').catch(() => {});
    } else if (type === 'whatsapp') {
      Linking.openURL('https://wa.me/5493812000712?text=Hola%20Soporte%20TravelCab%20Conductor').catch(() => {
        Linking.openURL('mailto:soporte@travelapp.ar?subject=Consulta%20Conductor%20TravelCab').catch(() => {});
      });
    } else if (type === 'travis') {
      Linking.openURL('https://travelapp.ar').catch(() => {});
    }
  };

  const menuItems = [
    { icon: 'car-outline', label: 'Mi vehículo activo', action: () => setVehicleModalVisible(true) },
    {
      icon: 'card-outline',
      label: 'Mi Billetera / Split MP',
      badge: mpLinked ? 'MP Activo' : 'Vincular MP',
      badgeOk: mpLinked,
      action: () => navigation.navigate('Wallet'),
    },
    { icon: 'document-text-outline', label: 'Documentación al día', action: () => setDocsModalVisible(true) },
    { icon: 'notifications-outline', label: 'Notificaciones', action: () => navigation.navigate('Notifications') },
    { icon: 'help-circle-outline', label: 'Soporte y ayuda', action: () => setSupportModalVisible(true) },
    { icon: 'document-text-outline', label: 'Términos y Condiciones', action: () => Linking.openURL('https://travelapp.ar/terminos/conductores').catch(() => {}) },
    { icon: 'lock-closed-outline', label: 'Política de Privacidad', action: () => Linking.openURL('https://travelapp.ar/privacidad/conductores').catch(() => {}) },
  ];

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={24} color={Colors.white} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Mi Perfil de Conductor</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: Math.max(insets.bottom + 40, 64) }}>
        {/* Tarjeta de conductor */}
        <View style={styles.driverCard}>
          <TouchableOpacity
            style={styles.avatarContainer}
            onPress={handlePickDriverProfilePhoto}
            disabled={uploadingProfilePhoto}
            activeOpacity={0.85}
          >
            {driverPhotoUrl ? (
              <Image source={{ uri: driverPhotoUrl }} style={[styles.avatar, { overflow: 'hidden', marginBottom: 0 }]} />
            ) : (
              <View style={[styles.avatar, { marginBottom: 0 }]}>
                <Text style={styles.avatarText}>{initials}</Text>
              </View>
            )}
            <View style={styles.avatarCameraBadge}>
              {uploadingProfilePhoto ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <Ionicons name="camera" size={14} color={Colors.white} />
              )}
            </View>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={handlePickDriverProfilePhoto}
            disabled={uploadingProfilePhoto}
            style={{ marginBottom: 8 }}
          >
            <Text style={{ fontSize: 11, fontFamily: 'Quicksand-Bold', color: Colors.accent }}>
              {uploadingProfilePhoto ? 'Guardando foto...' : 'Cambiar foto de perfil'}
            </Text>
          </TouchableOpacity>
          <Text style={styles.name}>{user?.displayName || 'Conductor Registrado'}</Text>
          <Text style={styles.email}>{user?.email}</Text>
          <View style={styles.badgeRow}>
            <View style={styles.badge}>
              <Ionicons
                name={driverSuspended ? 'ban' : driverApproved || isAdminUser ? 'shield-checkmark' : 'time-outline'}
                size={14}
                color={driverSuspended ? Colors.danger : driverApproved || isAdminUser ? Colors.success : '#D97706'}
              />
              <Text style={styles.badgeText}>
                {driverSuspended
                  ? 'Cuenta Suspendida 🔴'
                  : driverApproved || isAdminUser
                    ? 'Socio Habilitado 🟢'
                    : `En Verificación (${driverStatus}) 🟡`}
              </Text>
            </View>
            <View style={styles.badge}>
              <Ionicons name="git-network-outline" size={14} color={Colors.primary} />
              <Text style={styles.badgeText}>
                {registrationType === 'supervisor' ? `Supervisor (${supervisorCode || 'Red'})` : 'Alta Directa'}
              </Text>
            </View>
          </View>
        </View>

        {/* Stats */}
        <View style={styles.statsRow}>
          {[
            { label: 'Viajes realizados', value: String(totalTrips), icon: 'car' },
            { label: 'Dominio activo', value: vehicleData.plate || 'Sin patente', icon: 'pricetag' },
            { label: 'Rating', value: `${driverRating.toFixed(1)} ⭐`, icon: 'star' },
          ].map(s => (
            <View key={s.label} style={styles.statCard}>
              <Ionicons name={s.icon as any} size={20} color={Colors.accent} />
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </View>
          ))}
        </View>

        {/* Menú de opciones */}
        <View style={styles.menuSection}>
          {menuItems.map(item => (
            <TouchableOpacity key={item.label} style={styles.menuItem} onPress={item.action}>
              <View style={styles.menuIcon}>
                <Ionicons name={item.icon as any} size={20} color={Colors.primary} />
              </View>
              <Text style={styles.menuLabel}>{item.label}</Text>
              {(item as any).badge ? (
                <View
                  style={{
                    backgroundColor: (item as any).badgeOk ? '#DCFCE7' : '#FEF3C7',
                    paddingHorizontal: 8,
                    paddingVertical: 3,
                    borderRadius: 999,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 10,
                      fontFamily: 'Quicksand-Bold',
                      color: (item as any).badgeOk ? '#15803D' : '#B45309',
                    }}
                  >
                    {(item as any).badge}
                  </Text>
                </View>
              ) : null}
              <Ionicons name="chevron-forward" size={16} color={Colors.textMuted} />
            </TouchableOpacity>
          ))}
        </View>

        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Ionicons name="log-out-outline" size={20} color={Colors.danger} />
          <Text style={styles.logoutText}>Cerrar sesión</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.logoutBtn, { marginTop: 10, backgroundColor: 'transparent', borderColor: '#CBD5E1' }]}
          onPress={handleDeleteAccount}
        >
          <Ionicons name="trash-outline" size={18} color={Colors.textMuted} />
          <Text style={[styles.logoutText, { color: Colors.textMuted, fontSize: 12 }]}>Eliminar mi cuenta y datos</Text>
        </TouchableOpacity>
        <Text style={styles.version}>TravelCab Conductor v1.0.0</Text>
      </ScrollView>

      {/* Modal de Edición de Vehículo */}
      <Modal
        visible={vehicleModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setVehicleModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { paddingBottom: modalBottomPad }]}>
            <View style={styles.modalHeader}>
              <Ionicons name="car" size={24} color={Colors.primary} />
              <Text style={styles.modalTitle}>Datos de Vehículo Activo</Text>
            </View>
            <Text style={styles.modalSubtitle}>Esta información y la foto real del auto se muestran al pasajero al aceptar un viaje.</Text>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Marca y Modelo</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej: Fiat Cronos"
                value={vehicleData.brand}
                onChangeText={(text) => setVehicleData({ ...vehicleData, brand: text })}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Patente / Dominio (Visible al pasajero)</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej: AF 123 JK"
                autoCapitalize="characters"
                value={vehicleData.plate}
                onChangeText={(text) => setVehicleData({ ...vehicleData, plate: text.toUpperCase() })}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Color</Text>
              <TextInput
                style={styles.input}
                placeholder="Ej: Gris Plata"
                value={vehicleData.color}
                onChangeText={(text) => setVehicleData({ ...vehicleData, color: text })}
              />
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Categoría Habilitada (Solo Lectura)</Text>
              <TextInput
                style={[styles.input, { backgroundColor: '#F1F5F9', color: Colors.textSecondary }]}
                value={vehicleData.category}
                editable={false}
              />
              <Text style={{ fontSize: 11, color: Colors.textMuted, marginTop: 4 }}>
                La categoría habilitada solo puede ser modificada por soporte o tu supervisor.
              </Text>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Foto Real del Vehículo</Text>
              <TouchableOpacity
                style={[styles.input, { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 10 }]}
                onPress={handlePickVehiclePhoto}
              >
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Ionicons name={vehicleData.photoUrl ? 'checkmark-circle' : 'camera-outline'} size={18} color={vehicleData.photoUrl ? Colors.success : Colors.primary} />
                  <Text style={{ fontSize: 12, fontFamily: 'Quicksand-Bold', color: Colors.textDark }}>
                    {vehicleData.photoUrl ? 'Foto del vehículo cargada (Tocar para cambiar)' : 'Subir foto exterior del auto'}
                  </Text>
                </View>
                <Ionicons name="cloud-upload-outline" size={18} color={Colors.textMuted} />
              </TouchableOpacity>
            </View>

            <View style={styles.modalButtonsRow}>
              <TouchableOpacity style={styles.cancelBtn} onPress={() => setVehicleModalVisible(false)}>
                <Text style={styles.cancelBtnText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.saveBtn} onPress={handleSaveVehicle} disabled={savingVehicle}>
                <Text style={styles.saveBtnText}>{savingVehicle ? 'Guardando...' : 'Guardar Vehículo'}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Modal de Documentación al Día */}
      <Modal
        visible={docsModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setDocsModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { paddingBottom: modalBottomPad }]}>
            <View style={styles.modalHeader}>
              <Ionicons name="document-text" size={24} color={Colors.primary} />
              <Text style={styles.modalTitle}>Documentación Operativa</Text>
            </View>
            <Text style={styles.modalSubtitle}>Estado de tus documentos verificados en Concorde 360 ({registrationType === 'supervisor' ? 'Vía Supervisor' : 'Alta Directa'}).</Text>

            <View style={styles.docItem}>
              <Ionicons
                name={driverDocs.driverLicense ? 'checkmark-circle' : 'time-outline'}
                size={20}
                color={driverDocs.driverLicense ? Colors.success : Colors.accent}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.docName}>Licencia de Conducir Profesional</Text>
                <Text style={styles.docStatus}>
                  {driverDocs.driverLicense
                    ? 'Cargada en legajo digital · En validación'
                    : 'Pendiente de carga o validación administrativa'}
                </Text>
              </View>
            </View>

            <View style={styles.docItem}>
              <Ionicons
                name={driverDocs.cedula || driverDocs.seguro ? 'checkmark-circle' : 'time-outline'}
                size={20}
                color={driverDocs.cedula || driverDocs.seguro ? Colors.success : Colors.accent}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.docName}>Cédula y Seguro Automotor</Text>
                <Text style={styles.docStatus}>
                  Dominio {vehicleData.plate || 'Sin patente'} ·{' '}
                  {driverDocs.cedula && driverDocs.seguro
                    ? 'Adjuntados en legajo'
                    : 'Revisá tu legajo con soporte'}
                </Text>
              </View>
            </View>

            <View style={styles.docItem}>
              <Ionicons
                name={driverDocs.criminalRecord ? 'checkmark-circle' : 'time-outline'}
                size={20}
                color={driverDocs.criminalRecord ? Colors.success : Colors.accent}
              />
              <View style={{ flex: 1 }}>
                <Text style={styles.docName}>Certificado de Antecedentes</Text>
                <Text style={styles.docStatus}>
                  {driverDocs.criminalRecord
                    ? 'Cargado en legajo digital · Sujeto a revisión'
                    : 'Pendiente de carga o revisión'}
                </Text>
              </View>
            </View>

            <TouchableOpacity style={styles.closeDocsBtn} onPress={() => setDocsModalVisible(false)}>
              <Text style={styles.closeDocsText}>Cerrar Expediente</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Modal de Asistencia y Soporte */}
      <Modal
        visible={supportModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setSupportModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { paddingBottom: modalBottomPad }]}>
            <View style={styles.modalHeader}>
              <Ionicons name="shield-checkmark" size={24} color={Colors.primary} />
              <Text style={styles.modalTitle}>Centro de Asistencia</Text>
            </View>
            <Text style={styles.modalSubtitle}>¿En qué podemos ayudarte hoy? Si tenés una emergencia, presioná el Botón de Pánico.</Text>

            <TouchableOpacity style={styles.emergencyBtn} onPress={() => handleSupportOption('emergency')}>
              <Ionicons name="alert-circle" size={22} color="#FFFFFF" />
              <Text style={styles.emergencyBtnText}>Llamar al 911 (Emergencia)</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.supportOptionBtn} onPress={() => handleSupportOption('phone')}>
              <Ionicons name="call" size={20} color="#0284C7" />
              <View style={{ flex: 1 }}>
                <Text style={styles.supportOptionText}>Teléfono de Atención</Text>
                <Text style={{ fontSize: 11, color: Colors.textMuted }}>0810-220-0018 (Llamada directa)</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity style={styles.supportOptionBtn} onPress={() => handleSupportOption('email')}>
              <Ionicons name="mail" size={20} color="#D97706" />
              <View style={{ flex: 1 }}>
                <Text style={styles.supportOptionText}>Correo Oficial</Text>
                <Text style={{ fontSize: 11, color: Colors.textMuted }}>soporte@travelapp.ar</Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity style={styles.supportOptionBtn} onPress={() => handleSupportOption('whatsapp')}>
              <Ionicons name="logo-whatsapp" size={20} color="#25D366" />
              <Text style={styles.supportOptionText}>Soporte vía WhatsApp</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.supportOptionBtn} onPress={() => handleSupportOption('travis')}>
              <Ionicons name="hardware-chip-outline" size={20} color={Colors.primary} />
              <Text style={styles.supportOptionText}>Ayuda IA Travis (Soporte 24/7)</Text>
            </TouchableOpacity>

            <TouchableOpacity style={styles.closeSupportBtn} onPress={() => setSupportModalVisible(false)}>
              <Text style={styles.closeSupportText}>Volver</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#F8FAFC' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#0F4C35',
    paddingTop: 50,
    paddingBottom: 16,
    paddingHorizontal: 16,
  },
  backBtn: { padding: 4 },
  headerTitle: { color: Colors.white, fontSize: 16, fontFamily: 'Quicksand-Bold' },
  driverCard: {
    backgroundColor: Colors.white,
    margin: 16,
    borderRadius: 20,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  avatarContainer: {
    position: 'relative',
    marginBottom: 8,
  },
  avatar: {
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: '#0F4C35',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatarCameraBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.white,
  },
  avatarText: { color: Colors.white, fontSize: 28, fontFamily: 'Quicksand-Bold' },
  name: { fontSize: 18, fontFamily: 'Quicksand-Bold', color: Colors.textDark },
  email: { fontSize: 12, fontFamily: 'Quicksand-Medium', color: Colors.textMuted, marginTop: 2 },
  badgeRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F1F5F9',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 12,
  },
  badgeText: { fontSize: 11, fontFamily: 'Quicksand-Bold', color: Colors.textDark },
  statsRow: { flexDirection: 'row', marginHorizontal: 16, gap: 10, marginBottom: 16 },
  statCard: {
    flex: 1,
    backgroundColor: Colors.white,
    borderRadius: 16,
    padding: 12,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statValue: { fontSize: 16, fontFamily: 'Quicksand-Bold', color: Colors.textDark, marginTop: 4 },
  statLabel: { fontSize: 10, fontFamily: 'Quicksand-Medium', color: Colors.textMuted, marginTop: 2, textAlign: 'center' },
  menuSection: { backgroundColor: Colors.white, marginHorizontal: 16, borderRadius: 20, padding: 8, borderWidth: 1, borderColor: '#E2E8F0' },
  menuItem: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 12 },
  menuIcon: { width: 36, height: 36, borderRadius: 10, backgroundColor: '#E8F5E9', justifyContent: 'center', alignItems: 'center' },
  menuLabel: { flex: 1, fontSize: 13, fontFamily: 'Quicksand-Bold', color: Colors.textDark },
  logoutBtn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginHorizontal: 16, marginTop: 20, padding: 14, backgroundColor: '#FEF2F2', borderRadius: 16, borderWidth: 1, borderColor: '#FCA5A5' },
  logoutText: { color: Colors.danger, fontSize: 14, fontFamily: 'Quicksand-Bold' },
  version: { textAlign: 'center', fontSize: 11, fontFamily: 'Quicksand-Regular', color: Colors.textMuted, marginVertical: 16 },
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: Colors.white, borderTopLeftRadius: 24, borderTopRightRadius: 24, padding: 24, gap: 14 },
  modalHeader: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  modalTitle: { fontSize: 18, fontFamily: 'Quicksand-Bold', color: Colors.textDark },
  modalSubtitle: { fontSize: 12, fontFamily: 'Quicksand-Medium', color: Colors.textMuted, lineHeight: 18 },
  formGroup: { gap: 4 },
  label: { fontSize: 11, fontFamily: 'Quicksand-Bold', color: Colors.textDark },
  input: { backgroundColor: '#F8FAFC', borderWidth: 1, borderColor: '#CBD5E1', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 8, fontSize: 12, fontFamily: 'Quicksand-Medium' },
  modalButtonsRow: { flexDirection: 'row', gap: 10, marginTop: 10 },
  cancelBtn: { flex: 1, backgroundColor: '#F1F5F9', paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  cancelBtnText: { color: Colors.textDark, fontSize: 12, fontFamily: 'Quicksand-Bold' },
  saveBtn: { flex: 1, backgroundColor: '#0F4C35', paddingVertical: 12, borderRadius: 12, alignItems: 'center' },
  saveBtnText: { color: Colors.white, fontSize: 12, fontFamily: 'Quicksand-Bold' },
  docItem: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F8FAFC', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  docName: { fontSize: 12, fontFamily: 'Quicksand-Bold', color: Colors.textDark },
  docStatus: { fontSize: 10, fontFamily: 'Quicksand-Medium', color: Colors.success, marginTop: 2 },
  closeDocsBtn: { backgroundColor: '#0F4C35', paddingVertical: 12, borderRadius: 12, alignItems: 'center', marginTop: 10 },
  closeDocsText: { color: Colors.white, fontSize: 12, fontFamily: 'Quicksand-Bold' },
  emergencyBtn: { backgroundColor: Colors.danger, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 12, borderRadius: 12, marginTop: 4 },
  emergencyBtnText: { color: Colors.white, fontSize: 13, fontFamily: 'Quicksand-Bold' },
  supportOptionBtn: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#F8FAFC', padding: 12, borderRadius: 12, borderWidth: 1, borderColor: '#E2E8F0' },
  supportOptionText: { fontSize: 13, fontFamily: 'Quicksand-Bold', color: Colors.textDark },
  closeSupportBtn: { backgroundColor: '#F1F5F9', paddingVertical: 12, borderRadius: 12, alignItems: 'center', marginTop: 8 },
  closeSupportText: { color: Colors.textDark, fontSize: 12, fontFamily: 'Quicksand-Bold' },
});
