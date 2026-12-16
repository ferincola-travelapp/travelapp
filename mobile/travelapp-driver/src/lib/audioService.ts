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

export interface LogisticsAudioConfig {
  notificationSoundUrl?: string;
  tripRequestPromptText?: string;
  seatbeltAudioUrl?: string;
  seatbeltPromptText?: string;
  arrivalAudioUrl?: string;
  arrivalPromptText?: string;
  arrivingSoonAudioUrl?: string;
  arrivingSoonPromptText?: string;
  routeDeviationAudioUrl?: string;
  routeDeviationPromptText?: string;
  voiceGender?: 'female' | 'male';
}

let cachedAudioCfg: LogisticsAudioConfig | null = null;
let audioCfgSubscribed = false;
let initialCfgPromise: Promise<LogisticsAudioConfig> | null = null;

/**
 * Mantiene sincronizada en vivo la configuración de voces/audios desde Firestore (`system_config/logistics`).
 */
export async function ensureLogisticsAudioConfig(): Promise<LogisticsAudioConfig> {
  if (!audioCfgSubscribed) {
    audioCfgSubscribed = true;
    try {
      onSnapshot(
        doc(db, 'system_config', 'logistics'),
        (snap) => {
          if (snap.exists()) {
            cachedAudioCfg = (snap.data() || {}) as LogisticsAudioConfig;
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
          cachedAudioCfg = (snap.data() || {}) as LogisticsAudioConfig;
        } else {
          cachedAudioCfg = {};
        }
        return cachedAudioCfg;
      })
      .catch(() => cachedAudioCfg || {});
  }
  return initialCfgPromise;
}

let isAlertPlaying = false;
let alertSafetyTimer: ReturnType<typeof setTimeout> | null = null;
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

export async function playRemoteAudioUrl(audioUrl?: string, onFinished?: () => void): Promise<boolean> {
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
        onFinished?.();
      }
    });

    player.play();
    return true;
  } catch (err) {
    console.warn('Error playing remote audio URL in driver:', err);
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
  onDone?: () => void;
}): Promise<void> {
  if (params.vibratePattern) {
    Vibration.vibrate(params.vibratePattern);
  }
  Speech.stop();

  if (params.audioUrl && (await playRemoteAudioUrl(params.audioUrl, params.onDone))) {
    return;
  }

  if (!params.text) {
    params.onDone?.();
    return;
  }

  Speech.speak(params.text, {
    language: 'es-AR',
    rate: params.rate ?? 0.98,
    pitch: params.gender === 'male' ? 0.8 : 1.15,
    onDone: params.onDone,
    onStopped: params.onDone,
    onError: params.onDone,
  });
}

/**
 * Reproduce la alerta sonora fuerte y continua para el conductor cuando entra una nueva solicitud de viaje.
 */
export async function playTripRequestAlertSound(spokenMessage?: string, customAudioUrl?: string): Promise<void> {
  try {
    if (isAlertPlaying) return;
    isAlertPlaying = true;

    if (alertSafetyTimer) clearTimeout(alertSafetyTimer);
    alertSafetyTimer = setTimeout(() => {
      stopTripRequestAlertSound();
    }, 15000);

    Vibration.vibrate([0, 500, 200, 500, 200, 500], true);
    Speech.stop();

    const cfg = await ensureLogisticsAudioConfig();
    const resolvedUrl = customAudioUrl || cfg.notificationSoundUrl;
    const resolvedText =
      spokenMessage?.trim() ||
      cfg.tripRequestPromptText?.trim() ||
      'Hola conductor, tenés una nueva solicitud de viaje cercana.';
    const gender: 'female' | 'male' = cfg.voiceGender === 'male' ? 'male' : 'female';

    if (resolvedUrl && (await playRemoteAudioUrl(resolvedUrl, () => { isAlertPlaying = false; }))) {
      return;
    }

    Speech.speak(resolvedText, {
      language: 'es-AR',
      rate: 1.02,
      pitch: gender === 'male' ? 0.85 : 1.05,
      onDone: () => { isAlertPlaying = false; },
      onStopped: () => { isAlertPlaying = false; },
      onError: () => { isAlertPlaying = false; },
    });
  } catch (err) {
    isAlertPlaying = false;
    console.warn('Error playing trip request alert sound:', err);
  }
}

/**
 * Detiene inmediatamente el sonido de alerta de solicitud de viaje.
 */
export async function stopTripRequestAlertSound(): Promise<void> {
  try {
    isAlertPlaying = false;
    if (alertSafetyTimer) {
      clearTimeout(alertSafetyTimer);
      alertSafetyTimer = null;
    }
    Vibration.cancel();
    Speech.stop();
    stopActiveRemoteAudio();
  } catch (err) {
    console.log('Error stopping alert sound:', err);
  }
}

/**
 * Reproduce la locución de seguridad al iniciar el viaje (Cinturón de seguridad).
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
      'Por tu seguridad, es importante que te coloques el cinturón de seguridad y verifiques tu destino. ¡Buen viaje!';
    const gender = voiceGender || (cfg.voiceGender === 'male' ? 'male' : 'female');

    await speakOrPlayConfigured({
      audioUrl: resolvedUrl,
      text: resolvedText,
      gender,
      rate: 0.95,
    });
  } catch (err) {
    console.warn('Error playing seatbelt safety prompt:', err);
  }
}

/**
 * Reproduce la locución configurada al llegar al destino y finalizar el viaje.
 */
export async function playArrivalPrompt(customText?: string, customAudioUrl?: string): Promise<void> {
  try {
    const cfg = await ensureLogisticsAudioConfig();
    const resolvedUrl = customAudioUrl || cfg.arrivalAudioUrl;
    const resolvedText =
      customText?.trim() ||
      cfg.arrivalPromptText?.trim() ||
      'Has llegado a tu destino. ¡Muchas gracias por viajar con TravelCab!';
    const gender: 'female' | 'male' = cfg.voiceGender === 'male' ? 'male' : 'female';

    await speakOrPlayConfigured({
      audioUrl: resolvedUrl,
      text: resolvedText,
      gender,
      rate: 0.96,
    });
  } catch (err) {
    console.warn('Error playing arrival prompt:', err);
  }
}

/**
 * Reproduce la locución de cercanía al punto de encuentro con el pasajero.
 */
export async function playArrivingSoonPrompt(fallbackText?: string): Promise<void> {
  try {
    const cfg = await ensureLogisticsAudioConfig();
    const gender: 'female' | 'male' = cfg.voiceGender === 'male' ? 'male' : 'female';
    await speakOrPlayConfigured({
      audioUrl: cfg.arrivingSoonAudioUrl,
      text:
        cfg.arrivingSoonPromptText?.trim() ||
        fallbackText?.trim() ||
        'Estás llegando al punto de encuentro con tu pasajero.',
      gender,
      vibratePattern: [0, 250, 120, 250],
    });
  } catch (err) {
    console.warn('Error playing arriving soon prompt:', err);
  }
}

/**
 * Reproduce la alerta hablada ante un desvío de la ruta sugerida.
 */
export async function playRouteDeviationPrompt(fallbackText?: string): Promise<void> {
  try {
    const cfg = await ensureLogisticsAudioConfig();
    const gender: 'female' | 'male' = cfg.voiceGender === 'male' ? 'male' : 'female';
    await speakOrPlayConfigured({
      audioUrl: cfg.routeDeviationAudioUrl,
      text:
        cfg.routeDeviationPromptText?.trim() ||
        fallbackText?.trim() ||
        'Atención conductor, detectamos un desvío respecto de la ruta recomendada.',
      gender,
      vibratePattern: [0, 350, 150, 350],
    });
  } catch (err) {
    console.warn('Error playing route deviation prompt:', err);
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
      vibratePattern: [0, 300, 150, 300],
    });
  } catch (err) {
    console.warn('Error playing custom voice notification:', err);
  }
}
