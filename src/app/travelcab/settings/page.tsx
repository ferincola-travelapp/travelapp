'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
  Volume2, Play, Sparkles, Save, CheckCircle2, AlertCircle, X,
  Mic, Square, Upload, Wand2, Loader2, Trash2, Radio
} from 'lucide-react';
import { doc, onSnapshot, setDoc } from 'firebase/firestore';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { auth, db, storage } from '@/lib/firebase';

type VoiceGender = 'female' | 'male';

interface GeminiVoiceOption {
  id: string;
  label: string;
  gender: VoiceGender;
  styleNote: string;
}

const GEMINI_VOICES: GeminiVoiceOption[] = [
  { id: 'Aoede', label: 'Aoede (Femenina · Cálida)', gender: 'female', styleNote: 'Breezy y natural' },
  { id: 'Kore', label: 'Kore (Femenina · Firme)', gender: 'female', styleNote: 'Clara y ejecutiva' },
  { id: 'Leda', label: 'Leda (Femenina · Juvenil)', gender: 'female', styleNote: 'Amigable y cercana' },
  { id: 'Zephyr', label: 'Zephyr (Femenina · Luminosa)', gender: 'female', styleNote: 'Dinámica y moderna' },
  { id: 'Puck', label: 'Puck (Masculina · Ágil)', gender: 'male', styleNote: 'Energética y cordial' },
  { id: 'Charon', label: 'Charon (Masculina · Sobria)', gender: 'male', styleNote: 'Informativa de estudio' },
  { id: 'Fenrir', label: 'Fenrir (Masculina · Profunda)', gender: 'male', styleNote: 'Segura y directa' },
  { id: 'Orus', label: 'Orus (Masculina · Firme)', gender: 'male', styleNote: 'Locución institucional' },
];

type SlotKey =
  | 'tripRequest'
  | 'seatbelt'
  | 'arrival'
  | 'arrivingSoon'
  | 'routeDeviation'
  | 'passengerAssigned';

interface AudioSlotConfig {
  key: SlotKey;
  title: string;
  subtitle: string;
  urlField: string;
  textField: string;
  defaultText: string;
  badge: string;
  allowPresets?: boolean;
}

const AUDIO_SLOTS: AudioSlotConfig[] = [
  {
    key: 'tripRequest',
    title: '1. Solicitud de Viaje (Chofer)',
    subtitle: 'Suena cuando entra un pedido de viaje cercano en la app Conductor.',
    urlField: 'notificationSoundUrl',
    textField: 'tripRequestPromptText',
    defaultText: 'Hola conductor, tenés una nueva solicitud de viaje cercana en TravelCab.',
    badge: 'App Conductor',
    allowPresets: true,
  },
  {
    key: 'seatbelt',
    title: '2. Locución de Seguridad y Cinturón',
    subtitle: 'Se reproduce al iniciar el viaje tanto en Conductor como en Pasajero.',
    urlField: 'seatbeltAudioUrl',
    textField: 'seatbeltPromptText',
    defaultText: 'Por tu seguridad, es importante que te coloques el cinturón de seguridad y verifiques tu destino. ¡Buen viaje!',
    badge: 'Conductor + Pasajero',
  },
  {
    key: 'arrival',
    title: '3. Locución al Llegar a Destino',
    subtitle: 'Aviso hablado al finalizar el recorrido en ambas apps.',
    urlField: 'arrivalAudioUrl',
    textField: 'arrivalPromptText',
    defaultText: 'Has llegado a tu destino. ¡Muchas gracias por viajar con TravelCab! No olvides tus pertenencias.',
    badge: 'Conductor + Pasajero',
  },
  {
    key: 'arrivingSoon',
    title: '4. Aviso de Cercanía al Pasajero (Chofer)',
    subtitle: 'Se dispara en la app Conductor al estar cerca del punto de encuentro.',
    urlField: 'arrivingSoonAudioUrl',
    textField: 'arrivingSoonPromptText',
    defaultText: 'Estás llegando al punto de encuentro con tu pasajero.',
    badge: 'App Conductor',
  },
  {
    key: 'routeDeviation',
    title: '5. Alerta de Desvío de Ruta (Chofer)',
    subtitle: 'Locución preventiva si el recorrido se aparta de la ruta sugerida.',
    urlField: 'routeDeviationAudioUrl',
    textField: 'routeDeviationPromptText',
    defaultText: 'Atención conductor, detectamos un desvío respecto de la ruta recomendada.',
    badge: 'App Conductor',
  },
  {
    key: 'passengerAssigned',
    title: '6. Aviso de Chofer Asignado / En Camino (Pasajero)',
    subtitle: 'Se reproduce en la app Pasajero apenas un conductor acepta su viaje.',
    urlField: 'passengerAssignedAudioUrl',
    textField: 'passengerAssignedPromptText',
    defaultText: '¡Tu conductor de TravelCab aceptó tu viaje y ya está en camino!',
    badge: 'App Pasajero',
  },
];

function buildInitialSlotsState(): Record<string, string> {
  const init: Record<string, string> = {};
  for (const s of AUDIO_SLOTS) {
    init[s.urlField] = '';
    init[s.textField] = s.defaultText;
  }
  return init;
}

export default function TravelCabAudiosPage() {
  const [slotsData, setSlotsData] = useState<Record<string, string>>(buildInitialSlotsState);
  const [voiceGender, setVoiceGender] = useState<VoiceGender>('female');
  const [geminiVoiceName, setGeminiVoiceName] = useState('Aoede');
  const [geminiStylePrompt, setGeminiStylePrompt] = useState(
    'Leé con tono cálido, claro, profesional y español argentino suave'
  );

  const [isSaving, setIsSaving] = useState(false);
  const [isBatchGenerating, setIsBatchGenerating] = useState(false);
  const [busySlot, setBusySlot] = useState<string | null>(null);
  const [recordingSlot, setRecordingSlot] = useState<SlotKey | null>(null);
  const [statusBanner, setStatusBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const slotsDataRef = useRef<Record<string, string>>(slotsData);
  const statusTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    slotsDataRef.current = slotsData;
  }, [slotsData]);

  useEffect(() => {
    return () => {
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, []);

  const showStatus = (type: 'ok' | 'err', text: string) => {
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    setStatusBanner({ type, text });
    statusTimerRef.current = setTimeout(
      () => setStatusBanner(null),
      type === 'err' ? 10000 : 5000
    );
  };

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'system_config', 'logistics'),
      (snap) => {
        if (snap.exists()) {
          const data = snap.data() || {};
          setSlotsData((prev) => {
            const next = { ...prev };
            for (const s of AUDIO_SLOTS) {
              if (typeof data[s.urlField] === 'string') next[s.urlField] = data[s.urlField];
              if (typeof data[s.textField] === 'string' && data[s.textField]) {
                next[s.textField] = data[s.textField];
              }
            }
            return next;
          });
          if (data.voiceGender === 'male' || data.voiceGender === 'female') {
            setVoiceGender(data.voiceGender);
          }
          if (typeof data.geminiVoiceName === 'string' && data.geminiVoiceName) {
            setGeminiVoiceName(data.geminiVoiceName);
          }
          if (typeof data.geminiStylePrompt === 'string' && data.geminiStylePrompt) {
            setGeminiStylePrompt(data.geminiStylePrompt);
          }
        }
      },
      (err) => {
        console.error('[TravelCab Audios] Error reading system_config/logistics:', err);
        showStatus('err', `Error leyendo configuración de audios en Firestore: ${err?.message || 'sin permiso'}`);
      }
    );
    return () => unsub();
  }, []);

  const persistAudioConfig = async (overrideSlots?: Record<string, string>) => {
    const mergedSlots = overrideSlots || slotsDataRef.current;
    await setDoc(
      doc(db, 'system_config', 'logistics'),
      {
        ...mergedSlots,
        voiceGender,
        geminiVoiceName,
        geminiStylePrompt,
        updatedAt: Date.now(),
      },
      { merge: true }
    );
  };

  const handleSave = async () => {
    setIsSaving(true);
    try {
      await persistAudioConfig();
      showStatus('ok', 'Configuración guardada y sincronizada en tiempo real con Conductor y Pasajero.');
    } catch (err: any) {
      showStatus('err', err?.message || 'No se pudo guardar en Firestore.');
    } finally {
      setIsSaving(false);
    }
  };

  const uploadAudioBlob = async (blob: Blob, prefix: string, ext: string): Promise<string> => {
    const resolvedContentType =
      blob.type && (blob.type.startsWith('audio/') || blob.type === 'video/webm')
        ? blob.type
        : ext === 'wav'
        ? 'audio/wav'
        : ext === 'webm'
        ? 'audio/webm'
        : ext === 'm4a'
        ? 'audio/mp4'
        : 'audio/mpeg';
    const fileRef = storageRef(storage, `travelcab_audios/${prefix}_${Date.now()}.${ext}`);
    await uploadBytes(fileRef, blob, {
      contentType: resolvedContentType,
    });
    return await getDownloadURL(fileRef);
  };

  const generateWithGeminiForSlot = async (
    slot: AudioSlotConfig,
    currentText?: string,
    skipPersist = false
  ): Promise<string> => {
    const text = (currentText ?? slotsDataRef.current[slot.textField] ?? slot.defaultText).trim();
    if (!text) throw new Error(`Escribí el texto de "${slot.title}" antes de generar la voz.`);
    if (!auth.currentUser) {
      throw new Error('Necesitás sesión de administrador activa para usar Google Gemini TTS.');
    }
    const idToken = await auth.currentUser.getIdToken().catch(() => null);
    if (!idToken) throw new Error('Necesitás sesión de administrador activa para usar Google Gemini TTS.');

    const res = await fetch('/api/travelcab/tts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        text,
        voiceName: geminiVoiceName,
        stylePrompt: geminiStylePrompt,
      }),
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData?.error || `Error generando voz (${res.status})`);
    }

    const blob = await res.blob();
    const ext = blob.type.includes('mpeg') ? 'mp3' : 'wav';
    const url = await uploadAudioBlob(blob, `gemini_${slot.key}_${geminiVoiceName.toLowerCase()}`, ext);

    if (!skipPersist) {
      const next = { ...slotsDataRef.current, [slot.urlField]: url };
      slotsDataRef.current = next;
      setSlotsData(next);
      await persistAudioConfig(next);
    }
    return url;
  };

  const handleGenerateSingle = async (slot: AudioSlotConfig) => {
    setBusySlot(slot.key);
    try {
      await generateWithGeminiForSlot(slot);
      showStatus('ok', `Voz Google (${geminiVoiceName}) generada y guardada para "${slot.title}".`);
    } catch (err: any) {
      showStatus('err', err?.message || 'No se pudo generar la voz con Google Gemini TTS.');
    } finally {
      setBusySlot(null);
    }
  };

  const handleGenerateAll = async () => {
    setIsBatchGenerating(true);
    try {
      const updated = { ...slotsDataRef.current };
      for (const slot of AUDIO_SLOTS) {
        setBusySlot(slot.key);
        const url = await generateWithGeminiForSlot(slot, updated[slot.textField], true);
        updated[slot.urlField] = url;
        slotsDataRef.current = { ...updated };
        setSlotsData({ ...updated });
      }
      await persistAudioConfig(updated);
      showStatus('ok', `¡Listo! Se generaron las ${AUDIO_SLOTS.length} locuciones con la voz ${geminiVoiceName} de Google.`);
    } catch (err: any) {
      showStatus('err', err?.message || 'Error en generación masiva de voces.');
    } finally {
      setBusySlot(null);
      setIsBatchGenerating(false);
    }
  };

  const handleFileUpload = async (slot: AudioSlotConfig, file: File) => {
    setBusySlot(slot.key);
    try {
      const ext = file.name.split('.').pop()?.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'mp3';
      const url = await uploadAudioBlob(file, `upload_${slot.key}`, ext);
      const next = { ...slotsDataRef.current, [slot.urlField]: url };
      slotsDataRef.current = next;
      setSlotsData(next);
      await persistAudioConfig(next);
      showStatus('ok', `Audio subido y guardado para "${slot.title}".`);
    } catch (err: any) {
      showStatus('err', err?.message || 'Error subiendo archivo de audio.');
    } finally {
      setBusySlot(null);
    }
  };

  const handleToggleRecording = async (slot: AudioSlotConfig) => {
    if (recordingSlot === slot.key && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setRecordingSlot(null);
      return;
    }
    if (recordingSlot && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';
      const recorder = new MediaRecorder(stream, { mimeType });
      recordChunksRef.current = [];

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };

      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordChunksRef.current, { type: mimeType });
        if (blob.size < 200) return;
        setBusySlot(slot.key);
        try {
          const ext = mimeType.includes('mp4') ? 'm4a' : 'webm';
          const url = await uploadAudioBlob(blob, `mic_${slot.key}`, ext);
          const next = { ...slotsDataRef.current, [slot.urlField]: url };
          slotsDataRef.current = next;
          setSlotsData(next);
          await persistAudioConfig(next);
          showStatus('ok', `Grabación guardada para "${slot.title}".`);
        } catch (err: any) {
          showStatus('err', err?.message || 'No se pudo guardar la grabación.');
        } finally {
          setBusySlot(null);
        }
      };

      mediaRecorderRef.current = recorder;
      recorder.start();
      setRecordingSlot(slot.key);
    } catch {
      showStatus('err', 'Permiso de micrófono denegado o no disponible en este navegador.');
    }
  };

  const speakPreview = (text: string) => {
    if ('speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'es-AR';
      utterance.pitch = voiceGender === 'male' ? 0.8 : 1.15;
      utterance.rate = 0.96;
      window.speechSynthesis.speak(utterance);
    } else {
      alert('Tu navegador no soporta síntesis de voz.');
    }
  };

  return (
    <div className="space-y-6 max-w-5xl pb-8">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200/80 pb-4">
        <div>
          <h2 className="text-lg font-bold text-[#0a2a5b] flex items-center gap-2">
            <Volume2 className="w-5 h-5 text-[#0a2a5b]" />
            Central de Voces, Gemini TTS &amp; Alertas Sonoras
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Generá locuciones con calidad de estudio usando Google Gemini TTS, subí MP3 o grabá con tu micrófono. Se actualiza al instante en Conductor y Pasajero.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#0a2a5b] hover:bg-[#071f45] text-white text-xs font-bold cursor-pointer disabled:opacity-60 shadow-xs"
        >
          {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          <span>{isSaving ? 'Guardando...' : 'Guardar Todos los Cambios'}</span>
        </button>
      </div>

      {statusBanner && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs font-bold flex items-center justify-between gap-2 ${
            statusBanner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-rose-50 border-rose-200 text-rose-700'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {statusBanner.type === 'ok' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : (
              <AlertCircle className="w-4 h-4 shrink-0" />
            )}
            <span className="break-words">{statusBanner.text}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
              setStatusBanner(null);
            }}
            className="p-0.5 rounded hover:bg-black/5 shrink-0 cursor-pointer"
            aria-label="Cerrar aviso"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Perfil Global de Voz Google Gemini TTS */}
      <div className="rounded-2xl border border-indigo-200/80 bg-gradient-to-br from-slate-50 to-indigo-50/40 p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-black text-[#0a2a5b] flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-indigo-600" /> Estudio de Voz Google IA (Gemini 2.5 Flash TTS)
            </h3>
            <p className="text-xs text-slate-500">
              Elegí la voz oficial de la marca TravelCab y el estilo de locución. Se guarda en Storage para reproducción instantánea en las apps.
            </p>
          </div>
          <button
            type="button"
            onClick={handleGenerateAll}
            disabled={isBatchGenerating || busySlot !== null}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0 shadow-xs"
          >
            {isBatchGenerating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
            <span>{isBatchGenerating ? 'Generando voces...' : 'Generar TODAS con Google IA'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Voz de Estudio Google</label>
            <select
              value={geminiVoiceName}
              onChange={(e) => {
                const picked = GEMINI_VOICES.find((v) => v.id === e.target.value);
                setGeminiVoiceName(e.target.value);
                if (picked) setVoiceGender(picked.gender);
              }}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-800 outline-none focus:border-[#0a2a5b]"
            >
              {GEMINI_VOICES.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.label} — {v.styleNote}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Género Fallback Nativo (si está sin internet)</label>
            <div className="flex items-center gap-1 bg-white border border-slate-200 p-1 rounded-xl w-fit">
              <button
                type="button"
                onClick={() => setVoiceGender('female')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                  voiceGender === 'female' ? 'bg-[#0a2a5b] text-white' : 'text-slate-600'
                }`}
              >
                Voz Femenina
              </button>
              <button
                type="button"
                onClick={() => setVoiceGender('male')}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg cursor-pointer ${
                  voiceGender === 'male' ? 'bg-[#0a2a5b] text-white' : 'text-slate-600'
                }`}
              >
                Voz Masculina
              </button>
            </div>
          </div>

          <div className="md:col-span-2">
            <label className="block text-[11px] font-bold text-slate-600 mb-1">Instrucción de Estilo / Acento para Google TTS</label>
            <input
              type="text"
              value={geminiStylePrompt}
              onChange={(e) => setGeminiStylePrompt(e.target.value)}
              placeholder="Ej: Leé con tono cálido, claro, profesional y español argentino suave"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#0a2a5b]"
            />
          </div>
        </div>
      </div>

      {/* Lista de 6 Eventos de Audio */}
      <div className="space-y-4">
        {AUDIO_SLOTS.map((slot) => {
          const audioUrl = slotsData[slot.urlField] || '';
          const promptText = slotsData[slot.textField] || '';
          const isBusy = busySlot === slot.key;
          const isRecording = recordingSlot === slot.key;

          return (
            <div key={slot.key} className="rounded-2xl border border-slate-200/90 bg-white p-5 space-y-3 shadow-2xs">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-[#0a2a5b]">{slot.title}</h3>
                    <span className="text-[10px] font-black uppercase bg-slate-100 text-slate-600 border border-slate-200 px-2 py-0.5 rounded-full">
                      {slot.badge}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{slot.subtitle}</p>
                </div>

                {audioUrl ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                    <Radio className="w-3 h-3" /> Audio HD Activo
                  </span>
                ) : (
                  <span className="inline-flex items-center rounded-full bg-amber-50 border border-amber-200 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
                    Usando voz nativa del celular
                  </span>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-500 mb-1">Guion / Texto de la locución</label>
                <textarea
                  rows={2}
                  value={promptText}
                  onChange={(e) => setSlotsData((prev) => ({ ...prev, [slot.textField]: e.target.value }))}
                  className="w-full rounded-xl border border-slate-200 bg-slate-50/50 px-3.5 py-2 text-xs font-semibold text-slate-800 outline-none focus:border-[#0a2a5b] focus:bg-white resize-none"
                />
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                <input
                  type="text"
                  value={audioUrl}
                  onChange={(e) => setSlotsData((prev) => ({ ...prev, [slot.urlField]: e.target.value }))}
                  placeholder="(Opcional) URL de audio MP3/WAV o generá uno abajo con Google IA / Micrófono"
                  className="flex-1 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 outline-none focus:border-[#0a2a5b]"
                />
                {audioUrl && (
                  <button
                    type="button"
                    onClick={async () => {
                      const next = { ...slotsDataRef.current, [slot.urlField]: '' };
                      slotsDataRef.current = next;
                      setSlotsData(next);
                      try {
                        await persistAudioConfig(next);
                        showStatus('ok', `Audio quitado en "${slot.title}". Volvió a voz nativa.`);
                      } catch (err: any) {
                        showStatus('err', err?.message || 'No se pudo actualizar Firestore al quitar el audio.');
                      }
                    }}
                    className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl border border-rose-200 text-rose-600 text-xs font-bold hover:bg-rose-50 cursor-pointer"
                    title="Quitar audio y usar voz nativa"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Quitar
                  </button>
                )}
              </div>

              {audioUrl && (
                <div className="rounded-xl bg-slate-50 border border-slate-200 px-3 py-2">
                  <audio controls src={audioUrl} className="w-full h-9" />
                </div>
              )}

              {/* Barra de acciones: Google IA, Subir MP3, Grabar Micrófono, Preview TTS */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={isBusy || isBatchGenerating}
                  onClick={() => handleGenerateSingle(slot)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                  <span>{isBusy ? 'Procesando...' : `Generar con Google (${geminiVoiceName})`}</span>
                </button>

                <label className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white text-slate-700 text-xs font-bold hover:border-[#0a2a5b] hover:text-[#0a2a5b] cursor-pointer ${isBusy ? 'opacity-50 pointer-events-none' : ''}`}>
                  <Upload className="w-3.5 h-3.5" />
                  <span>Subir MP3 / WAV</span>
                  <input
                    type="file"
                    accept="audio/*"
                    className="hidden"
                    disabled={isBusy}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleFileUpload(slot, f);
                      e.target.value = '';
                    }}
                  />
                </label>

                <button
                  type="button"
                  disabled={isBusy || isBatchGenerating}
                  onClick={() => handleToggleRecording(slot)}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold cursor-pointer border ${
                    isRecording
                      ? 'bg-rose-600 text-white border-rose-600 animate-pulse'
                      : 'border-slate-200 bg-white text-slate-700 hover:border-rose-300 hover:text-rose-700'
                  }`}
                >
                  {isRecording ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                  <span>{isRecording ? 'Detener y Subir Grabación' : 'Grabar Voz'}</span>
                </button>

                <button
                  type="button"
                  onClick={() => speakPreview(promptText)}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-slate-600 text-xs font-bold hover:bg-slate-100 cursor-pointer ml-auto"
                >
                  <Play className="w-3.5 h-3.5" /> Probar TTS navegador
                </button>
              </div>

              {slot.allowPresets && (
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-slate-100">
                  <span className="text-[11px] font-bold text-slate-400">Tonos rápidos sin voz:</span>
                  <button
                    type="button"
                    onClick={() =>
                      setSlotsData((prev) => ({
                        ...prev,
                        [slot.urlField]: 'https://assets.mixkit.co/active_storage/sfx/2869/2869-preview.mp3',
                      }))
                    }
                    className="text-[11px] font-bold text-[#0a2a5b] border border-slate-200 bg-white px-2.5 py-1 rounded-lg hover:border-[#0a2a5b] cursor-pointer"
                  >
                    Radar Oficial TravelCab
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setSlotsData((prev) => ({
                        ...prev,
                        [slot.urlField]: 'https://assets.mixkit.co/active_storage/sfx/995/995-preview.mp3',
                      }))
                    }
                    className="text-[11px] font-bold text-[#0a2a5b] border border-slate-200 bg-white px-2.5 py-1 rounded-lg hover:border-[#0a2a5b] cursor-pointer"
                  >
                    Campana Aguda
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
