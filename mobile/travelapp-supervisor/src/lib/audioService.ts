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
    console.warn('Error playing remote audio URL in supervisor:', err);
    stopActiveRemoteAudio();
    return false;
  }
}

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
    console.warn('Error playing custom voice notification in supervisor:', err);
  }
}
