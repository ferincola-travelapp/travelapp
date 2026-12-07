import * as Speech from 'expo-speech';
import { Vibration } from 'react-native';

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

/**
 * Reproduce la alerta sonora fuerte y continua para el conductor cuando entra una nueva solicitud de viaje.
 * @param spokenMessage Texto fallback TTS
 * @param customAudioUrl URL de audio grabada (opcional)
 */
export async function playTripRequestAlertSound(spokenMessage?: string, customAudioUrl?: string): Promise<void> {
  try {
    if (isAlertPlaying) return;
    isAlertPlaying = true;

    if (alertSafetyTimer) clearTimeout(alertSafetyTimer);
    alertSafetyTimer = setTimeout(() => {
      stopTripRequestAlertSound();
    }, 15000);

    // Vibración persistente de solicitud entrante
    Vibration.vibrate([0, 500, 200, 500, 200, 500], true);
    Speech.stop();

    if (customAudioUrl && (await playRemoteAudioUrl(customAudioUrl, () => { isAlertPlaying = false; }))) {
      return;
    }

    // Locución hablada sin mencionar monto (el precio dual se ve en pantalla)
    Speech.speak(
      spokenMessage && spokenMessage.trim()
        ? spokenMessage
        : 'Hola conductor, tenés una nueva solicitud de viaje cercana.',
      {
        language: 'es-AR',
        rate: 1.02,
        pitch: 1.0,
        onDone: () => { isAlertPlaying = false; },
        onStopped: () => { isAlertPlaying = false; },
        onError: () => { isAlertPlaying = false; },
      }
    );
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
 * @param customText Texto personalizado configurado desde el Dashboard
 * @param customAudioUrl URL de audio (opcional)
 * @param voiceGender 'female' | 'male' para entonación femenina o masculina (fallback TTS)
 */
export async function playSeatbeltSafetyPrompt(
  customText?: string,
  customAudioUrl?: string,
  voiceGender: 'female' | 'male' = 'female'
): Promise<void> {
  try {
    Speech.stop();
    if (customAudioUrl && (await playRemoteAudioUrl(customAudioUrl))) {
      return;
    }

    const textToSpeak = customText || 'Por tu seguridad, es importante que te coloques el cinturón de seguridad y verifiques tu destino. ¡Buen viaje!';
    Speech.speak(textToSpeak, {
      language: 'es-AR',
      rate: 0.95,
      pitch: voiceGender === 'male' ? 0.8 : 1.15,
    });
  } catch (err) {
    console.warn('Error playing seatbelt safety prompt:', err);
  }
}

/**
 * Reproduce una notificación hablada personalizada o audio remoto según lo enviado desde el Dashboard Web.
 */
export async function playCustomVoiceNotification(
  text: string,
  voiceGender: 'female' | 'male' = 'female',
  customAudioUrl?: string
): Promise<void> {
  try {
    if (!text && !customAudioUrl) return;
    Vibration.vibrate([0, 300, 150, 300]);
    Speech.stop();

    if (customAudioUrl && (await playRemoteAudioUrl(customAudioUrl))) {
      return;
    }

    if (!text) return;
    Speech.speak(text, {
      language: 'es-AR',
      rate: 1.0,
      pitch: voiceGender === 'male' ? 0.8 : 1.15,
    });
  } catch (err) {
    console.warn('Error playing custom voice notification:', err);
  }
}
