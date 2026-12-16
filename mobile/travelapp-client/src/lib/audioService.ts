import * as Speech from 'expo-speech';
import { Vibration } from 'react-native';
import { doc, getDoc, onSnapshot } from 'firebase/firestore';
import { db } from './firebase';

type ExpoAudioModule = typeof import('expo-audio');
let cachedExpoAudio: ExpoAudioModule | null | undefined;

function getExpoAudio(): ExpoAudioModule | null {
  if (cachedExpoAudio !== undefined) return cachedExpoAudio;
  try {
    cachedExpoAudio = require('expo-audio') as ExpoAudioModule;
  } catch {
    cachedExpoAudio = null;
  }
  return cachedExpoAudio;
}

export interface ClientLogisticsAudioConfig {
  seatbeltAudioUrl?: string;
  seatbeltPromptText?: string;
  arrivalAudioUrl?: string;
  arrivalPromptText?: string;
  passengerAssignedAudioUrl?: string;
  passengerAssignedPromptText?: string;
  voiceGender?: 'female' | 'male';
}

let cachedAudioCfg: ClientLogisticsAudioConfig | null = null;
let audioCfgSubscribed = false;
let initialCfgPromise: Promise<ClientLogisticsAudioConfig> | null = null;

/**
 * Mantiene sincronizada en vivo la configuración de voces/audios desde Firestore (`system_config/logistics`).
 */
export async function ensureLogisticsAudioConfig(): Promise<ClientLogisticsAudioConfig> {
  if (!audioCfgSubscribed) {
    audioCfgSubscribed = true;
    try {
      onSnapshot(
        doc(db, 'system_config', 'logistics'),
        (snap) => {
          if (snap.exists()) {
            cachedAudioCfg = (snap.data() || {}) as ClientLogisticsAudioConfig;
          }
        },
        () => {}
      );
    } catch {}
  }

  if (cachedAudioCfg) return cachedAudioCfg;
  if (!initialCfgPromise) {
    initialCfgPromise = getDoc(doc(db, 'system_config', 'logistics'))
      .then((snap) => {
        if (snap.exists()) {
          cachedAudioCfg = (snap.data() || {}) as ClientLogisticsAudioConfig;
        } else {
          cachedAudioCfg = {};
        }
        return cachedAudioCfg;
      })
      .catch(() => cachedAudioCfg || {});
  }
  return initialCfgPromise;
}

let activeAudioPlayer: any = null;

function stopActiveRemoteAudio(): void {
  if (activeAudioPlayer) {
    try {
      activeAudioPlayer.pause();
      activeAudioPlayer.remove();
    } catch {}
    activeAudioPlayer = null;
  }
}

export async function playRemoteAudioUrl(audioUrl?: string): Promise<boolean> {
  if (!audioUrl || !audioUrl.trim().startsWith('http')) return false;
  const expoAudio = getExpoAudio();
  if (!expoAudio) return false;
  try {
    stopActiveRemoteAudio();
    await expoAudio
      .setAudioModeAsync({
        playsInSilentMode: true,
        shouldPlayInBackground: false,
      })
      .catch(() => {});

    const player = expoAudio.createAudioPlayer({ uri: audioUrl.trim() });
    activeAudioPlayer = player;

    const sub = player.addListener('playbackStatusUpdate', (status: any) => {
      if (status.didJustFinish) {
        try {
          sub.remove();
          player.remove();
        } catch {}
        if (activeAudioPlayer === player) {
          activeAudioPlayer = null;
        }
      }
    });

    player.play();
    return true;
  } catch (err) {
    console.warn('Error playing remote audio URL in client:', err);
    stopActiveRemoteAudio();
    return false;
  }
}

async function speakOrPlayConfigured(params: {
  audioUrl?: string;
  text: string;
  gender: 'female' | 'male';
  rate?: number;
  vibratePattern?: number[];
}): Promise<void> {
  if (params.vibratePattern) {
    Vibration.vibrate(params.vibratePattern);
  }
  Speech.stop();

  if (params.audioUrl && (await playRemoteAudioUrl(params.audioUrl))) {
    return;
  }

  if (!params.text) return;
  Speech.speak(params.text, {
    language: 'es-AR',
    rate: params.rate ?? 0.96,
    pitch: params.gender === 'male' ? 0.8 : 1.15,
  });
}

/**
 * Reproduce la locución de seguridad al iniciar el viaje (Cinturón de seguridad) en la app del Pasajero.
 */
export async function playSeatbeltSafetyPrompt(
  customText?: string,
  customAudioUrl?: string,
  voiceGender?: 'female' | 'male'
): Promise<void> {
  try {
    const cfg = await ensureLogisticsAudioConfig();
    const resolvedUrl = customAudioUrl || cfg.seatbeltAudioUrl;
    const resolvedText =
      customText?.trim() ||
      cfg.seatbeltPromptText?.trim() ||
      'Por tu seguridad, es importante que te coloques el cinturón de seguridad y verifiques tu destino. ¡Buen viaje en TravelCab!';
    const gender = voiceGender || (cfg.voiceGender === 'male' ? 'male' : 'female');

    await speakOrPlayConfigured({
      audioUrl: resolvedUrl,
      text: resolvedText,
      gender,
      rate: 0.95,
    });
  } catch (err) {
    console.warn('Error playing seatbelt safety prompt in client:', err);
  }
}

/**
 * Reproduce la locución configurada al asignar un conductor en camino.
 */
export async function playPassengerDriverAssignedPrompt(): Promise<void> {
  try {
    const cfg = await ensureLogisticsAudioConfig();
    if (!cfg.passengerAssignedAudioUrl && !cfg.passengerAssignedPromptText) return;
    const gender: 'female' | 'male' = cfg.voiceGender === 'male' ? 'male' : 'female';
    await speakOrPlayConfigured({
      audioUrl: cfg.passengerAssignedAudioUrl,
      text: cfg.passengerAssignedPromptText?.trim() || '',
      gender,
      rate: 0.96,
    });
  } catch (err) {
    console.warn('Error playing passenger assigned prompt:', err);
  }
}

/**
 * Reproduce la locución configurada al llegar a destino y finalizar el viaje.
 */
export async function playArrivalPrompt(customText?: string, customAudioUrl?: string): Promise<void> {
  try {
    const cfg = await ensureLogisticsAudioConfig();
    const resolvedUrl = customAudioUrl || cfg.arrivalAudioUrl;
    const resolvedText =
      customText?.trim() ||
      cfg.arrivalPromptText?.trim() ||
      'Has llegado a tu destino. ¡Muchas gracias por viajar con TravelCab! No olvides tus pertenencias.';
    const gender: 'female' | 'male' = cfg.voiceGender === 'male' ? 'male' : 'female';

    await speakOrPlayConfigured({
      audioUrl: resolvedUrl,
      text: resolvedText,
      gender,
      rate: 0.96,
    });
  } catch (err) {
    console.warn('Error playing arrival prompt in client:', err);
  }
}

/**
 * Reproduce una notificación hablada personalizada o audio remoto según lo enviado desde el Dashboard Web.
 */
export async function playCustomVoiceNotification(
  text: string,
  voiceGender?: 'female' | 'male',
  customAudioUrl?: string
): Promise<void> {
  try {
    const cfg = await ensureLogisticsAudioConfig();
    const resolvedGender = voiceGender || (cfg.voiceGender === 'male' ? 'male' : 'female');
    if (!text && !customAudioUrl) return;
    await speakOrPlayConfigured({
      audioUrl: customAudioUrl,
      text,
      gender: resolvedGender,
      rate: 1.0,
      vibratePattern: [0, 250, 100, 250],
    });
  } catch (err) {
    console.warn('Error playing custom voice notification in client:', err);
  }
}
