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

/**
 * Reproduce la locución de seguridad al iniciar el viaje (Cinturón de seguridad) en la app del Pasajero.
 * @param customText Texto personalizado configurado desde el Dashboard
 * @param customAudioUrl URL de audio MP3/M4A grabada (opcional)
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

    const textToSpeak = customText || 'Por tu seguridad, es importante que te coloques el cinturón de seguridad y verifiques tu destino. ¡Buen viaje en TravelApp!';
    Speech.speak(textToSpeak, {
      language: 'es-AR',
      rate: 0.95,
      pitch: voiceGender === 'male' ? 0.8 : 1.15,
    });
  } catch (err) {
    console.warn('Error playing seatbelt safety prompt in client:', err);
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
    Vibration.vibrate([0, 250, 100, 250]);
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
    console.warn('Error playing custom voice notification in client:', err);
  }
}
