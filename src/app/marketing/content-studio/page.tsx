'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Link from 'next/link';
import { ref as storageRef, uploadBytes, getDownloadURL } from 'firebase/storage';
import { auth, storage } from '@/lib/firebase';
import { CURATED_STOCK_PHOTOS } from '@/lib/ephemerides-calendar';
import {
  CardTemplateStyle,
  ContentBrand,
  ContentDraft,
  ContentDraftPublishTargets,
  ContentSourceEmail,
  ContentStudioConfig,
  DEFAULT_CONTENT_STUDIO_CONFIG,
  EphemerisItem,
  EphemerisUpcoming,
  TravisPose,
} from '@/types/content-studio';
import {
  Sparkles,
  Mail,
  Calendar,
  Edit3,
  CheckCircle2,
  RefreshCw,
  Send,
  Upload,
  Download,
  Trash2,
  Plus,
  ExternalLink,
  Copy,
  Check,
  Image as ImageIcon,
  FileText,
  MessageSquare,
  Video,
  Settings,
  AlertCircle,
  Bot,
  Wand2,
  Globe,
  Phone,
} from 'lucide-react';

type StudioTab = 'inbox' | 'ephemerides' | 'editor' | 'published';
type EditorSubTab = 'card' | 'blog' | 'social' | 'scripts';

const TEMPLATE_OPTIONS: { id: CardTemplateStyle; label: string; desc: string }[] = [
  { id: 'classic_right', label: 'Clásica (Travis Der.)', desc: 'Estilo San Rafael / Isla Margarita' },
  { id: 'curve_left', label: 'Curva (Travis Izq.)', desc: 'Estilo Mar del Plata señalando' },
  { id: 'hero_top', label: 'Titular Arriba', desc: 'Estilo Villa Carlos Paz' },
  { id: 'ephemeris', label: 'Efeméride / Institucional', desc: 'Fechas patrias y saludos' },
];

const TRAVIS_POSE_OPTIONS: { id: TravisPose; label: string }[] = [
  { id: 'presenting_left', label: 'Formal (Derecha → Izq)' },
  { id: 'presenting_right', label: 'Formal (Izquierda → Der)' },
  { id: 'pointing_right', label: 'Chomba señalando →' },
  { id: 'phone', label: 'Chomba con celular' },
];

async function ensureJpegBlob(blob: Blob): Promise<Blob> {
  if (blob.type === 'image/jpeg' || blob.type === 'image/jpg') {
    return blob;
  }
  return await new Promise<Blob>((resolve) => {
    const img = new window.Image();
    const objUrl = URL.createObjectURL(blob);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth || 1080;
        canvas.height = img.naturalHeight || 1350;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objUrl);
          resolve(blob);
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (out) => {
            URL.revokeObjectURL(objUrl);
            resolve(out || blob);
          },
          'image/jpeg',
          0.92
        );
      } catch {
        URL.revokeObjectURL(objUrl);
        resolve(blob);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(blob);
    };
    img.src = objUrl;
  });
}

async function getAdminAuthHeaders(extra?: Record<string, string>): Promise<Record<string, string>> {
  const user = auth.currentUser;
  const token = user ? await user.getIdToken() : '';
  return {
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(extra || {}),
  };
}

export default function ContentStudioPage() {
  const [activeTab, setActiveTab] = useState<StudioTab>('inbox');
  const [editorSubTab, setEditorSubTab] = useState<EditorSubTab>('card');

  const [loading, setLoading] = useState(true);
  const [scanningImap, setScanningImap] = useState(false);
  const [generatingId, setGeneratingId] = useState<string | null>(null);
  const [savingDraft, setSavingDraft] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [statusBanner, setStatusBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [imapConfigured, setImapConfigured] = useState(false);
  const [imapUser, setImapUser] = useState('');
  const [emails, setEmails] = useState<ContentSourceEmail[]>([]);
  const [drafts, setDrafts] = useState<ContentDraft[]>([]);
  const [config, setConfig] = useState<ContentStudioConfig>(DEFAULT_CONTENT_STUDIO_CONFIG);
  const [upcomingEphemerides, setUpcomingEphemerides] = useState<EphemerisUpcoming[]>([]);

  // Active Draft in Editor
  const [selectedDraftId, setSelectedDraftId] = useState<string>('');
  const [draftEdit, setDraftEdit] = useState<ContentDraft | null>(null);

  // Preview state
  const [previewFormat, setPreviewFormat] = useState<'feed' | 'story'>('story');
  const [previewBrand, setPreviewBrand] = useState<'TravelApp' | 'TravelCab'>('TravelApp');
  const [cardEngine, setCardEngine] = useState<'nano_banana_3' | 'fast_template'>('nano_banana_3');
  const [previewUrl, setPreviewUrl] = useState<string>('');
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string>('');
  const [generatingBlogCover, setGeneratingBlogCover] = useState(false);

  // Manual ingest modal/form
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualTitle, setManualTitle] = useState('');
  const [manualUrl, setManualUrl] = useState('');
  const [manualContent, setManualContent] = useState('');
  const [manualBrand, setManualBrand] = useState<ContentBrand>('TravelApp');
  const [manualFile, setManualFile] = useState<File | null>(null);
  const [manualBusy, setManualBusy] = useState(false);

  // Custom prompt generator
  const [customPrompt, setCustomPrompt] = useState('');
  const [customBrand, setCustomBrand] = useState<ContentBrand>('TravelApp');
  const [customKind, setCustomKind] = useState<'commercial' | 'informative' | 'ephemeris'>('commercial');

  // Custom ephemeris form
  const [newEphDay, setNewEphDay] = useState(9);
  const [newEphMonth, setNewEphMonth] = useState(7);
  const [newEphTitle, setNewEphTitle] = useState('');
  const [newEphDesc, setNewEphDesc] = useState('');
  const [newEphBrand, setNewEphBrand] = useState<ContentBrand>('Both');
  const [newEphTheme, setNewEphTheme] = useState<'patria' | 'brand' | 'festive'>('brand');

  // Copy feedback
  const [copiedKey, setCopiedKey] = useState<string>('');

  const showToast = (type: 'ok' | 'err', text: string) => {
    setStatusBanner({ type, text });
    setTimeout(() => setStatusBanner(null), 6000);
  };

  const loadStudioData = useCallback(async () => {
    setLoading(true);
    try {
      const headers = await getAdminAuthHeaders();
      const res = await fetch('/api/content-studio/drafts', { headers });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error cargando Estudio de Contenidos');

      setEmails(data.emails || []);
      setDrafts(data.drafts || []);
      setConfig(data.config || DEFAULT_CONTENT_STUDIO_CONFIG);
      setUpcomingEphemerides(data.upcomingEphemerides || []);
      setImapConfigured(Boolean(data.imapConfigured));
      setImapUser(data.imapUser || '');

      if (Array.isArray(data.drafts) && data.drafts.length > 0 && !selectedDraftId) {
        const firstDraft = data.drafts.find((d: ContentDraft) => d.status === 'draft') || data.drafts[0];
        setSelectedDraftId(firstDraft.id);
        setDraftEdit(firstDraft);
        setPreviewBrand(firstDraft.brand === 'TravelCab' ? 'TravelCab' : 'TravelApp');
      }
    } catch (err: any) {
      showToast('err', err?.message || 'Error cargando datos.');
    } finally {
      setLoading(false);
    }
  }, [selectedDraftId]);

  useEffect(() => {
    const unsub = auth.onAuthStateChanged((user) => {
      if (user) {
        loadStudioData();
      }
    });
    return () => unsub();
  }, [loadStudioData]);

  const requestCardBlob = useCallback(
    async (
      draft: ContentDraft,
      format: 'feed' | 'story' | 'blog_cover',
      brand: 'TravelApp' | 'TravelCab',
      engine: 'nano_banana_3' | 'fast_template' = 'nano_banana_3',
      signal?: AbortSignal
    ): Promise<Blob> => {
      const headers = await getAdminAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/content-studio/card', {
        method: 'POST',
        headers,
        signal,
        body: JSON.stringify({
          cardData: draft.cardData,
          templateStyle: draft.templateStyle,
          travisPose: draft.travisPose,
          brand,
          format,
          engine,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || `Error ${res.status} al generar la gráfica.`);
      }
      return await res.blob();
    },
    []
  );

  const getSavedCardKey = (
    format: 'feed' | 'story',
    brand: 'TravelApp' | 'TravelCab'
  ): 'feedTravelAppUrl' | 'storyTravelAppUrl' | 'feedTravelCabUrl' | 'storyTravelCabUrl' => {
    if (brand === 'TravelCab') {
      return format === 'story' ? 'storyTravelCabUrl' : 'feedTravelCabUrl';
    }
    return format === 'story' ? 'storyTravelAppUrl' : 'feedTravelAppUrl';
  };

  // Show saved rendered card URL immediately when switching draft / format / brand
  useEffect(() => {
    if (!draftEdit) {
      setPreviewUrl('');
      return;
    }
    const key = getSavedCardKey(previewFormat, previewBrand);
    const savedUrl = draftEdit.renderedCards?.[key] || '';
    setPreviewError('');
    setPreviewUrl((prev) => {
      if (prev.startsWith('blob:')) URL.revokeObjectURL(prev);
      return savedUrl;
    });
  }, [draftEdit?.id, previewFormat, previewBrand, draftEdit?.renderedCards]);

  const handleGenerateCard = async (engineOverride?: 'nano_banana_3' | 'fast_template') => {
    if (!draftEdit) return;
    const engine = engineOverride || cardEngine;
    setPreviewLoading(true);
    setPreviewError('');
    try {
      const rawBlob = await requestCardBlob(draftEdit, previewFormat, previewBrand, engine);
      const blob = await ensureJpegBlob(rawBlob);
      const localObjUrl = URL.createObjectURL(blob);
      setPreviewUrl((prev) => {
        if (prev.startsWith('blob:')) URL.revokeObjectURL(prev);
        return localObjUrl;
      });

      // Upload generated JPEG to Firebase Storage and persist on draft.renderedCards
      try {
        const key = getSavedCardKey(previewFormat, previewBrand);
        const fileRef = storageRef(
          storage,
          `cms_content_studio/cards/${draftEdit.id}_${previewBrand.toLowerCase()}_${previewFormat}_${Date.now()}.jpg`
        );
        await uploadBytes(fileRef, blob, { contentType: 'image/jpeg' });
        const publicUrl = await getDownloadURL(fileRef);

        const nextRendered = {
          ...(draftEdit.renderedCards || {}),
          [key]: publicUrl,
        };
        const updatedDraft = { ...draftEdit, renderedCards: nextRendered };
        setDraftEdit(updatedDraft);

        const headers = await getAdminAuthHeaders({ 'Content-Type': 'application/json' });
        const patchRes = await fetch('/api/content-studio/drafts', {
          method: 'PATCH',
          headers,
          body: JSON.stringify({
            draftId: draftEdit.id,
            draft: {
              cardData: draftEdit.cardData,
              templateStyle: draftEdit.templateStyle,
              travisPose: draftEdit.travisPose,
              renderedCards: nextRendered,
            },
          }),
        });
        if (patchRes.ok) {
          const patchData = await patchRes.json();
          if (patchData.draft) {
            setDraftEdit(patchData.draft);
            setDrafts((prev) => prev.map((d) => (d.id === patchData.draft.id ? patchData.draft : d)));
          }
        }
        showToast(
          'ok',
          engine === 'nano_banana_3'
            ? '¡Gráfica diseñada con Nano Banana 3 y guardada en la nube!'
            : 'Vista rápida generada y guardada.'
        );
      } catch (storageErr) {
        console.warn('[GenerateCard] Storage save warning:', storageErr);
        showToast('ok', 'Gráfica generada (podés descargarla o volver a intentar guardar).');
      }
    } catch (err: any) {
      const msg = err?.message || 'Error generando la gráfica.';
      setPreviewError(msg);
      showToast('err', msg);
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleGenerateBlogCover = async () => {
    if (!draftEdit) return;
    setGeneratingBlogCover(true);
    try {
      const rawBlob = await requestCardBlob(draftEdit, 'blog_cover', previewBrand, 'nano_banana_3');
      const blob = await ensureJpegBlob(rawBlob);
      const fileRef = storageRef(
        storage,
        `cms_content_studio/blog_covers/${draftEdit.id}_${Date.now()}.jpg`
      );
      await uploadBytes(fileRef, blob, { contentType: 'image/jpeg' });
      const coverUrl = await getDownloadURL(fileRef);

      const nextBlog = { ...draftEdit.blog, coverImageUrl: coverUrl };
      const nextRendered = { ...(draftEdit.renderedCards || {}), blogCoverUrl: coverUrl };
      setDraftEdit((prev) =>
        prev ? { ...prev, blog: nextBlog, renderedCards: nextRendered } : null
      );

      const headers = await getAdminAuthHeaders({ 'Content-Type': 'application/json' });
      await fetch('/api/content-studio/drafts', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({
          draftId: draftEdit.id,
          draft: { blog: nextBlog, renderedCards: nextRendered },
        }),
      });
      showToast('ok', '¡Portada 16:9 del Blog generada con Nano Banana 3!');
    } catch (err: any) {
      showToast('err', err?.message || 'Error generando portada del blog.');
    } finally {
      setGeneratingBlogCover(false);
    }
  };

  const selectDraft = (d: ContentDraft) => {
    setSelectedDraftId(d.id);
    setDraftEdit(d);
    setPreviewBrand(d.brand === 'TravelCab' ? 'TravelCab' : 'TravelApp');
    setActiveTab('editor');
  };

  const handleScanImap = async () => {
    setScanningImap(true);
    try {
      const headers = await getAdminAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/content-studio/ingest', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'scan_imap', limit: 15 }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error escaneando correos');
      showToast(
        'ok',
        `Escaneo completado: ${data.added?.length || 0} correos nuevos, ${data.ephemerisDraftsCreated || 0} efemérides preparadas.`
      );
      await loadStudioData();
    } catch (err: any) {
      showToast('err', err?.message || 'Falló el escaneo IMAP.');
    } finally {
      setScanningImap(false);
    }
  };

  const handleManualIngest = async (e: React.FormEvent) => {
    e.preventDefault();
    setManualBusy(true);
    try {
      let res: Response;
      if (manualFile) {
        const headers = await getAdminAuthHeaders();
        const fd = new FormData();
        fd.append('file', manualFile);
        fd.append('brand', manualBrand);
        fd.append('autoGenerateDraft', 'true');
        res = await fetch('/api/content-studio/ingest', {
          method: 'POST',
          headers,
          body: fd,
        });
      } else {
        const headers = await getAdminAuthHeaders({ 'Content-Type': 'application/json' });
        res = await fetch('/api/content-studio/ingest', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            action: 'manual',
            title: manualTitle,
            url: manualUrl,
            content: manualContent,
            brand: manualBrand,
            autoGenerateDraft: true,
          }),
        });
      }
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error en carga manual');

      setShowManualForm(false);
      setManualTitle('');
      setManualUrl('');
      setManualContent('');
      setManualFile(null);
      await loadStudioData();
      if (data.draft) {
        selectDraft(data.draft);
      }
      showToast('ok', 'Contenido analizado y borrador generado en la Mesa de Edición.');
    } catch (err: any) {
      showToast('err', err?.message || 'Error procesando carga manual.');
    } finally {
      setManualBusy(false);
    }
  };

  const handleGenerateFromEmail = async (emailId: string) => {
    setGeneratingId(emailId);
    try {
      const headers = await getAdminAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/content-studio/drafts', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'generate_from_email', emailId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error generando contenido');
      await loadStudioData();
      if (data.draft) selectDraft(data.draft);
      showToast('ok', 'Pack de Blog, Placas, Copys y Guiones listo para revisar.');
    } catch (err: any) {
      showToast('err', err?.message || 'Error generando borrador.');
    } finally {
      setGeneratingId(null);
    }
  };

  const handleGenerateFromEphemeris = async (
    ephemerisId: string,
    mode: 'institutional' | 'escapada_xl'
  ) => {
    setGeneratingId(`${ephemerisId}_${mode}`);
    try {
      const headers = await getAdminAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/content-studio/drafts', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'generate_from_ephemeris', ephemerisId, mode }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error generando efeméride');
      await loadStudioData();
      if (data.draft) selectDraft(data.draft);
      showToast('ok', 'Placa y contenidos de efeméride generados.');
    } catch (err: any) {
      showToast('err', err?.message || 'Error generando efeméride.');
    } finally {
      setGeneratingId(null);
    }
  };

  const handleGenerateCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customPrompt.trim()) return;
    setGeneratingId('custom');
    try {
      const headers = await getAdminAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/content-studio/drafts', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          action: 'generate_custom',
          prompt: customPrompt,
          brand: customBrand,
          kind: customKind,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error generando contenido');
      setCustomPrompt('');
      await loadStudioData();
      if (data.draft) selectDraft(data.draft);
      showToast('ok', 'Pack generado desde tu consigna.');
    } catch (err: any) {
      showToast('err', err?.message || 'Error generando borrador.');
    } finally {
      setGeneratingId(null);
    }
  };

  const handleSaveDraft = async (): Promise<ContentDraft | null> => {
    if (!draftEdit) return null;
    setSavingDraft(true);
    try {
      const headers = await getAdminAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/content-studio/drafts', {
        method: 'PATCH',
        headers,
        body: JSON.stringify({ draftId: draftEdit.id, draft: draftEdit }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error guardando borrador');
      setDraftEdit(data.draft);
      setDrafts((prev) => prev.map((d) => (d.id === data.draft.id ? data.draft : d)));
      showToast('ok', 'Cambios guardados.');
      return data.draft as ContentDraft;
    } catch (err: any) {
      showToast('err', err?.message || 'Error guardando cambios.');
      return null;
    } finally {
      setSavingDraft(false);
    }
  };

  const handleUploadCustomPhoto = async (file: File) => {
    if (!draftEdit) return;
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_');
      const fileRef = storageRef(storage, `cms_content_studio/uploads/${Date.now()}_${safeName}`);
      await uploadBytes(fileRef, file);
      const url = await getDownloadURL(fileRef);
      setDraftEdit((prev) =>
        prev
          ? {
              ...prev,
              cardData: { ...prev.cardData, photoUrl: url, useCustomPhoto: true },
              blog: { ...prev.blog, coverImageUrl: url },
            }
          : null
      );
      showToast('ok', 'Imagen subida y aplicada. Tocá "Generar Gráfica con Nano Banana 3" para integrarla al diseño.');
    } catch (err: any) {
      showToast('err', err?.message || 'No se pudo subir la imagen a Storage.');
    }
  };

  const handleDownloadCurrentCard = async () => {
    if (!draftEdit) return;
    try {
      let blob: Blob;
      if (previewUrl) {
        const r = await fetch(previewUrl);
        blob = await r.blob();
      } else {
        blob = await requestCardBlob(draftEdit, previewFormat, previewBrand, cardEngine);
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${previewBrand.toLowerCase()}-${draftEdit.blog.slug}-${previewFormat}.jpg`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err: any) {
      showToast('err', err?.message || 'Error descargando JPG.');
    }
  };

  const handlePublishDraft = async () => {
    if (!draftEdit) return;
    setPublishing(true);
    try {
      // 1. Save latest edits first
      const saved = (await handleSaveDraft()) || draftEdit;
      const targets = saved.publishTargets;

      // 2. Reuse already rendered cards or generate missing ones and upload to Firebase Storage
      const uploadedCardUrls: {
        feedTravelAppUrl?: string;
        storyTravelAppUrl?: string;
        feedTravelCabUrl?: string;
        storyTravelCabUrl?: string;
      } = {
        ...(saved.renderedCards || {}),
      };

      const needTaFeed = targets.fbTravelApp || targets.igTravelAppFeed;
      const needTaStory =
        targets.igTravelAppStory || (targets.whatsappBridge && saved.brand !== 'TravelCab');
      const needTcFeed = targets.fbTravelCab || targets.igTravelCabFeed;
      const needTcStory =
        targets.igTravelCabStory || (targets.whatsappBridge && saved.brand === 'TravelCab');

      const uploadRendered = async (
        format: 'feed' | 'story',
        brand: 'TravelApp' | 'TravelCab'
      ) => {
        const rawBlob = await requestCardBlob(saved, format, brand, cardEngine);
        const blob = await ensureJpegBlob(rawBlob);
        const fileRef = storageRef(
          storage,
          `cms_content_studio/cards/${saved.id}_${brand.toLowerCase()}_${format}_${Date.now()}.jpg`
        );
        await uploadBytes(fileRef, blob, { contentType: 'image/jpeg' });
        return await getDownloadURL(fileRef);
      };

      try {
        if (needTaFeed && !uploadedCardUrls.feedTravelAppUrl) {
          uploadedCardUrls.feedTravelAppUrl = await uploadRendered('feed', 'TravelApp');
        }
        if (needTaStory && !uploadedCardUrls.storyTravelAppUrl) {
          uploadedCardUrls.storyTravelAppUrl = await uploadRendered('story', 'TravelApp');
        }
        if (needTcFeed && !uploadedCardUrls.feedTravelCabUrl) {
          uploadedCardUrls.feedTravelCabUrl = await uploadRendered('feed', 'TravelCab');
        }
        if (needTcStory && !uploadedCardUrls.storyTravelCabUrl) {
          uploadedCardUrls.storyTravelCabUrl = await uploadRendered('story', 'TravelCab');
        }
      } catch (storageErr) {
        console.warn('[Publish] Storage upload warning (falling back to signed URL):', storageErr);
      }

      // 3. Trigger publish orchestrator
      const headers = await getAdminAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/content-studio/publish', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          draftId: saved.id,
          publishTargets: targets,
          uploadedCardUrls,
          whatsappBridgePhone: config.whatsappBridgePhone,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error publicando');

      if (data.draft) setDraftEdit(data.draft);
      await loadStudioData();

      const entries = Object.entries(data.results || {}) as [string, { ok: boolean; error?: string }][];
      const okCount = entries.filter(([, r]) => r.ok).length;
      const failList = entries.filter(([, r]) => !r.ok).map(([k, r]) => `${k}: ${r.error}`);

      if (failList.length > 0) {
        showToast(
          'err',
          `Publicado en ${okCount}/${entries.length} canales. Observaciones: ${failList.join(' | ')}`
        );
      } else {
        showToast('ok', `¡Publicado con éxito en los ${okCount} canales seleccionados!`);
      }
    } catch (err: any) {
      showToast('err', err?.message || 'Error en publicación.');
    } finally {
      setPublishing(false);
    }
  };

  const handleSaveConfig = async (nextConfig: Partial<ContentStudioConfig>) => {
    try {
      const merged = { ...config, ...nextConfig };
      const headers = await getAdminAuthHeaders({ 'Content-Type': 'application/json' });
      const res = await fetch('/api/content-studio/drafts', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action: 'save_config', config: merged }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error guardando configuración');
      setConfig(data.config);
      if (data.upcomingEphemerides) setUpcomingEphemerides(data.upcomingEphemerides);
      showToast('ok', 'Configuración guardada.');
    } catch (err: any) {
      showToast('err', err?.message || 'Error guardando configuración.');
    }
  };

  const handleAddCustomEphemeris = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEphTitle.trim()) return;
    const item: EphemerisItem = {
      id: `eph_custom_${Date.now()}`,
      month: newEphMonth,
      day: newEphDay,
      title: newEphTitle.trim(),
      category: 'Marca',
      defaultBrand: newEphBrand,
      suggestedMode: 'institutional',
      accentTheme: newEphTheme,
      defaultPhotoUrl: CURATED_STOCK_PHOTOS[10].url,
      description: newEphDesc.trim() || newEphTitle.trim(),
      isCustom: true,
    };
    await handleSaveConfig({
      customEphemerides: [...(config.customEphemerides || []), item],
    });
    setNewEphTitle('');
    setNewEphDesc('');
  };

  const copyText = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // ignore
    }
  };

  const updateTarget = (key: keyof ContentDraftPublishTargets, val: boolean) => {
    setDraftEdit((prev) =>
      prev ? { ...prev, publishTargets: { ...prev.publishTargets, [key]: val } } : null
    );
  };

  const publishedDrafts = useMemo(
    () => drafts.filter((d) => d.status === 'published'),
    [drafts]
  );

  return (
    <div className="space-y-6 pb-16">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-white p-6 rounded-2xl border border-slate-200 shadow-xs">
        <div>
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-orange-50 border border-orange-200 text-[#FF5A19] text-xs font-black uppercase">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Estudio de Contenidos IA · Fase 1</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-[#0A2A5B] mt-2">
            Asistente de Prensa, Blog, Redes y Travis
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Lectura automática de <span className="font-semibold text-slate-700">{imapUser || 'tu casilla Gmail'}</span>, efemérides argentinas, placas oficiales TravelApp/TravelCab y sincronización directa con Travis.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/blog"
            target="_blank"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
          >
            <Globe className="w-3.5 h-3.5 text-[#0A2A5B]" />
            <span>Ver Blog Público</span>
            <ExternalLink className="w-3 h-3" />
          </Link>

          <button
            type="button"
            onClick={() => setShowManualForm((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#0A2A5B]/20 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-[#0A2A5B] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Carga Rápida (Texto / Link / PDF)</span>
          </button>

          <button
            type="button"
            onClick={handleScanImap}
            disabled={scanningImap}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#FF5A19] hover:bg-orange-600 text-white text-xs font-black shadow-sm disabled:opacity-60 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${scanningImap ? 'animate-spin' : ''}`} />
            <span>{scanningImap ? 'Escaneando Gmail...' : 'Escanear Correos Ahora'}</span>
          </button>
        </div>
      </div>

      {/* Status Banner */}
      {statusBanner && (
        <div
          className={`p-4 rounded-xl border flex items-center gap-3 text-sm font-semibold ${
            statusBanner.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          {statusBanner.type === 'ok' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 shrink-0" />
          )}
          <span>{statusBanner.text}</span>
        </div>
      )}

      {/* Manual Ingest Drawer */}
      {showManualForm && (
        <form
          onSubmit={handleManualIngest}
          className="bg-white rounded-2xl border border-blue-200 p-6 shadow-sm space-y-4"
        >
          <div className="flex items-center justify-between">
            <h3 className="text-base font-black text-[#0A2A5B]">
              Carga Rápida Manual (Newsletter, Noticia, Link o PDF de Operador)
            </h3>
            <button
              type="button"
              onClick={() => setShowManualForm(false)}
              className="text-xs font-bold text-slate-400 hover:text-slate-600"
            >
              Cerrar
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              type="text"
              value={manualTitle}
              onChange={(e) => setManualTitle(e.target.value)}
              placeholder="Título o Destino (opcional)"
              className="px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
            <input
              type="url"
              value={manualUrl}
              onChange={(e) => setManualUrl(e.target.value)}
              placeholder="Link de noticia o promo (opcional)"
              className="px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
            <select
              value={manualBrand}
              onChange={(e) => setManualBrand(e.target.value as ContentBrand)}
              className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white font-semibold"
            >
              <option value="TravelApp">Marca: TravelApp</option>
              <option value="TravelCab">Marca: TravelCab</option>
              <option value="Both">Ambas (TravelApp + TravelCab)</option>
            </select>
          </div>
          <textarea
            rows={4}
            value={manualContent}
            onChange={(e) => setManualContent(e.target.value)}
            placeholder="Pegá acá el texto del flyer, tarifas, fechas o noticia..."
            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
          />
          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-600 cursor-pointer">
              <Upload className="w-4 h-4 text-[#0A2A5B]" />
              <span>{manualFile ? `PDF: ${manualFile.name}` : 'O adjuntar PDF de tarifario'}</span>
              <input
                type="file"
                accept=".pdf,.txt"
                onChange={(e) => setManualFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
            <button
              type="submit"
              disabled={manualBusy}
              className="px-5 py-2.5 rounded-xl bg-[#0A2A5B] hover:bg-blue-950 text-white text-xs font-black disabled:opacity-60 cursor-pointer"
            >
              {manualBusy ? 'Procesando con Gemini...' : 'Analizar y Crear Pack Completo'}
            </button>
          </div>
        </form>
      )}

      {/* Main Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-2">
        {[
          { id: 'inbox' as StudioTab, label: `Bandeja de Correos (${emails.length})`, icon: Mail },
          { id: 'ephemerides' as StudioTab, label: 'Efemérides y Fechas Especiales', icon: Calendar },
          { id: 'editor' as StudioTab, label: `Mesa de Edición (${drafts.length})`, icon: Edit3 },
          { id: 'published' as StudioTab, label: `Publicados & Ajustes (${publishedDrafts.length})`, icon: Settings },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black transition-all cursor-pointer ${
                active
                  ? 'bg-[#0A2A5B] text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: INBOX */}
      {activeTab === 'inbox' && (
        <div className="space-y-5">
          {/* Quick custom prompt bar */}
          <form
            onSubmit={handleGenerateCustom}
            className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center"
          >
            <Wand2 className="w-5 h-5 text-[#FF5A19] shrink-0 hidden md:block" />
            <input
              type="text"
              value={customPrompt}
              onChange={(e) => setCustomPrompt(e.target.value)}
              placeholder="Creación libre: ej. 'Armá una nota y placas invitando a viajar a Tafí del Valle el finde largo con traslado TravelCab'"
              className="flex-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
            />
            <select
              value={customBrand}
              onChange={(e) => setCustomBrand(e.target.value as ContentBrand)}
              className="px-3 py-2 text-xs font-bold border border-slate-200 rounded-xl bg-white"
            >
              <option value="TravelApp">TravelApp</option>
              <option value="TravelCab">TravelCab</option>
              <option value="Both">Ambas Marcas</option>
            </select>
            <select
              value={customKind}
              onChange={(e) => setCustomKind(e.target.value as any)}
              className="px-3 py-2 text-xs font-bold border border-slate-200 rounded-xl bg-white"
            >
              <option value="commercial">Promoción</option>
              <option value="informative">Informativo</option>
              <option value="ephemeris">Efeméride</option>
            </select>
            <button
              type="submit"
              disabled={generatingId === 'custom'}
              className="px-4 py-2.5 rounded-xl bg-[#0A2A5B] hover:bg-blue-950 text-white text-xs font-black whitespace-nowrap disabled:opacity-60 cursor-pointer"
            >
              {generatingId === 'custom' ? 'Creando...' : 'Crear con IA'}
            </button>
          </form>

          {loading ? (
            <div className="bg-white p-10 rounded-2xl border border-slate-200 text-center text-sm text-slate-500">
              Cargando correos procesados...
            </div>
          ) : emails.length === 0 ? (
            <div className="bg-white p-12 rounded-2xl border border-slate-200 text-center space-y-3">
              <Mail className="w-10 h-10 text-slate-300 mx-auto" />
              <h3 className="text-lg font-black text-slate-800">
                Bandeja lista para recibir noticias y promociones
              </h3>
              <p className="text-sm text-slate-500 max-w-lg mx-auto">
                Casilla conectada: <strong>{imapUser || 'No configurada'}</strong> ({imapConfigured ? 'IMAP activo' : 'Pendiente de credenciales'}). Hacé clic en <strong>&quot;Escanear Correos Ahora&quot;</strong> o probá la <strong>Carga Rápida Manual</strong>.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {emails.map((email) => (
                <div
                  key={email.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between gap-4 shadow-xs"
                >
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`px-2.5 py-0.5 rounded-full text-[11px] font-black ${
                            email.relevanceScore >= 75
                              ? 'bg-emerald-100 text-emerald-800'
                              : email.relevanceScore >= 50
                                ? 'bg-amber-100 text-amber-800'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          Relevancia {email.relevanceScore}/100
                        </span>
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-[#0A2A5B] text-[11px] font-bold">
                          {email.category} · {email.suggestedBrand}
                        </span>
                        {email.sourceType === 'google_alert' && (
                          <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-800 text-[10px] font-black">
                            Google Alert
                          </span>
                        )}
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {new Date(email.receivedAt).toLocaleDateString('es-AR')}
                      </span>
                    </div>

                    <h3 className="font-black text-slate-900 text-base leading-snug">
                      {email.subject}
                    </h3>
                    <p className="text-xs text-slate-400 truncate">De: {email.from}</p>
                    <p className="text-xs text-slate-600 bg-slate-50 p-2.5 rounded-xl border border-slate-100">
                      {email.relevanceReason}
                    </p>

                    {email.keyFacts?.destination && (
                      <div className="flex flex-wrap gap-1.5 text-[11px]">
                        <span className="px-2 py-0.5 bg-orange-50 text-[#FF5A19] font-bold rounded-md">
                          {email.keyFacts.destination}
                        </span>
                        {email.keyFacts.priceMain && (
                          <span className="px-2 py-0.5 bg-[#0A2A5B] text-white font-bold rounded-md">
                            {email.keyFacts.priceMain}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                    {email.draftId ? (
                      <button
                        type="button"
                        onClick={() => {
                          const found = drafts.find((d) => d.id === email.draftId);
                          if (found) selectDraft(found);
                        }}
                        className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-black cursor-pointer"
                      >
                        Abrir Borrador Creado →
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={generatingId === email.id}
                        onClick={() => handleGenerateFromEmail(email.id)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0A2A5B] hover:bg-blue-950 text-white text-xs font-black disabled:opacity-60 cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-orange-400" />
                        <span>
                          {generatingId === email.id
                            ? 'Generando Pack...'
                            : 'Generar Blog, Placas y Redes'}
                        </span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={async () => {
                        const headers = await getAdminAuthHeaders();
                        await fetch(`/api/content-studio/drafts?emailId=${email.id}`, {
                          method: 'DELETE',
                          headers,
                        });
                        setEmails((prev) => prev.filter((x) => x.id !== email.id));
                      }}
                      className="p-2 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      title="Eliminar correo"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: EPHEMERIDES */}
      {activeTab === 'ephemerides' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="text-lg font-black text-[#0A2A5B]">
                Calendario de Efemérides y Fechas Especiales
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Ordenadas por cercanía. Podés generar una <strong>Placa Institucional</strong> (saludo patrio/conmemorativo sin precios) o una <strong>Promo Finde XL</strong>.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {upcomingEphemerides.map((eph) => (
                <div
                  key={eph.id}
                  className={`bg-white rounded-2xl border p-4 flex flex-col justify-between gap-3 ${
                    eph.daysUntil <= 7 ? 'border-orange-300 ring-2 ring-orange-100' : 'border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-2">
                      <span className="px-2.5 py-0.5 rounded-full bg-slate-100 text-[#0A2A5B] text-xs font-black">
                        {String(eph.day).padStart(2, '0')}/{String(eph.month).padStart(2, '0')} · {eph.category}
                      </span>
                      <span
                        className={`text-[11px] font-black px-2 py-0.5 rounded-full ${
                          eph.daysUntil <= 7
                            ? 'bg-[#FF5A19] text-white'
                            : 'bg-blue-50 text-blue-700'
                        }`}
                      >
                        {eph.daysUntil === 0 ? '¡Hoy!' : `En ${eph.daysUntil} días`}
                      </span>
                    </div>
                    <h3 className="font-black text-slate-900 text-sm">{eph.title}</h3>
                    <p className="text-xs text-slate-500 mt-1">{eph.description}</p>
                  </div>

                  <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      disabled={generatingId === `${eph.id}_institutional`}
                      onClick={() => handleGenerateFromEphemeris(eph.id, 'institutional')}
                      className="flex-1 px-3 py-2 rounded-xl bg-[#0A2A5B] hover:bg-blue-950 text-white text-[11px] font-black disabled:opacity-60 cursor-pointer"
                    >
                      {generatingId === `${eph.id}_institutional`
                        ? 'Creando...'
                        : 'Placa Institucional'}
                    </button>
                    <button
                      type="button"
                      disabled={generatingId === `${eph.id}_escapada_xl`}
                      onClick={() => handleGenerateFromEphemeris(eph.id, 'escapada_xl')}
                      className="flex-1 px-3 py-2 rounded-xl bg-orange-50 hover:bg-orange-100 text-[#FF5A19] border border-orange-200 text-[11px] font-black disabled:opacity-60 cursor-pointer"
                    >
                      {generatingId === `${eph.id}_escapada_xl`
                        ? 'Creando...'
                        : 'Promo Finde XL'}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Add Custom Ephemeris */}
          <div className="lg:col-span-4">
            <form
              onSubmit={handleAddCustomEphemeris}
              className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 sticky top-6"
            >
              <h3 className="text-base font-black text-[#0A2A5B]">
                Agregar Fecha Propia o Regional
              </h3>
              <p className="text-xs text-slate-500">
                Ej: Aniversario de TravelApp, Fiesta del Poncho, Serenata a Cafayate, Travel Sale.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-[11px] font-bold text-slate-600">Día</label>
                  <input
                    type="number"
                    min={1}
                    max={31}
                    value={newEphDay}
                    onChange={(e) => setNewEphDay(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-bold text-slate-600">Mes</label>
                  <input
                    type="number"
                    min={1}
                    max={12}
                    value={newEphMonth}
                    onChange={(e) => setNewEphMonth(Number(e.target.value))}
                    className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                  />
                </div>
              </div>
              <input
                type="text"
                required
                value={newEphTitle}
                onChange={(e) => setNewEphTitle(e.target.value)}
                placeholder="Nombre de la fecha especial"
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
              <textarea
                rows={3}
                value={newEphDesc}
                onChange={(e) => setNewEphDesc(e.target.value)}
                placeholder="Enfoque del saludo o campaña..."
                className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
              />
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={newEphBrand}
                  onChange={(e) => setNewEphBrand(e.target.value as ContentBrand)}
                  className="px-3 py-2 text-xs font-bold border border-slate-200 rounded-xl bg-white"
                >
                  <option value="Both">TravelApp + TravelCab</option>
                  <option value="TravelApp">TravelApp</option>
                  <option value="TravelCab">TravelCab</option>
                </select>
                <select
                  value={newEphTheme}
                  onChange={(e) => setNewEphTheme(e.target.value as any)}
                  className="px-3 py-2 text-xs font-bold border border-slate-200 rounded-xl bg-white"
                >
                  <option value="brand">Estilo Marca</option>
                  <option value="patria">Estilo Celeste y Blanco</option>
                  <option value="festive">Estilo Festivo</option>
                </select>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-[#0A2A5B] hover:bg-blue-950 text-white text-xs font-black cursor-pointer"
              >
                Guardar Fecha en Calendario
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 3: EDITOR */}
      {activeTab === 'editor' && (
        <div className="space-y-5">
          {/* Draft Selector Bar */}
          {drafts.length > 0 && (
            <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center gap-2">
              <span className="text-xs font-black text-slate-500 uppercase px-2">Borradores:</span>
              {drafts.map((d) => (
                <button
                  key={d.id}
                  type="button"
                  onClick={() => selectDraft(d)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5 ${
                    draftEdit?.id === d.id
                      ? 'bg-[#0A2A5B] text-white'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  <span
                    className={`w-2 h-2 rounded-full ${
                      d.status === 'published' ? 'bg-emerald-400' : 'bg-orange-400'
                    }`}
                  />
                  <span className="max-w-[180px] truncate">{d.cardData.headline}</span>
                </button>
              ))}
            </div>
          )}

          {!draftEdit ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-12 text-center space-y-2">
              <Edit3 className="w-10 h-10 text-slate-300 mx-auto" />
              <p className="text-sm font-bold text-slate-700">
                Todavía no hay borradores seleccionados.
              </p>
              <p className="text-xs text-slate-500">
                Generá uno desde la Bandeja de Correos, Efemérides o Carga Rápida.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
              {/* LEFT COLUMN: LIVE CARD PREVIEW */}
              <div className="xl:col-span-5 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
                  {/* Format & Brand Preview Switches */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex rounded-xl bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => setPreviewFormat('story')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                          previewFormat === 'story' ? 'bg-white text-[#0A2A5B] shadow-xs' : 'text-slate-500'
                        }`}
                      >
                        9:16 Historia / Estado
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewFormat('feed')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                          previewFormat === 'feed' ? 'bg-white text-[#0A2A5B] shadow-xs' : 'text-slate-500'
                        }`}
                      >
                        4:5 Feed IG / FB
                      </button>
                    </div>

                    <div className="flex rounded-xl bg-slate-100 p-1">
                      <button
                        type="button"
                        onClick={() => setPreviewBrand('TravelApp')}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                          previewBrand === 'TravelApp' ? 'bg-[#0A2A5B] text-white' : 'text-slate-600'
                        }`}
                      >
                        TravelApp
                      </button>
                      <button
                        type="button"
                        onClick={() => setPreviewBrand('TravelCab')}
                        className={`px-2.5 py-1.5 rounded-lg text-xs font-black cursor-pointer ${
                          previewBrand === 'TravelCab' ? 'bg-[#FF5A19] text-white' : 'text-slate-600'
                        }`}
                      >
                        TravelCab
                      </button>
                    </div>
                  </div>

                  {/* Preview Canvas */}
                  <div className="relative rounded-2xl bg-slate-900 overflow-hidden flex flex-col items-center justify-center min-h-[420px] p-3">
                    {previewUrl ? (
                      <img
                        src={previewUrl}
                        alt="Vista previa placa"
                        className="w-full max-h-[600px] object-contain rounded-xl"
                      />
                    ) : previewError ? (
                      <div className="text-center p-6 space-y-3 max-w-sm">
                        <AlertCircle className="w-8 h-8 text-red-400 mx-auto" />
                        <p className="text-xs font-bold text-red-200">{previewError}</p>
                        <button
                          type="button"
                          onClick={() => handleGenerateCard()}
                          className="px-4 py-2 rounded-xl bg-[#FF5A19] text-white text-xs font-black cursor-pointer"
                        >
                          Reintentar
                        </button>
                      </div>
                    ) : (
                      <div className="text-center p-6 space-y-3 max-w-xs">
                        <Sparkles className="w-9 h-9 text-amber-400 mx-auto" />
                        <p className="text-sm font-black text-white">
                          Listo para diseñar con Nano Banana 3
                        </p>
                        <p className="text-xs text-slate-300">
                          Elegí la plantilla, ajustá los textos si querés y generá la gráfica oficial para {previewBrand} ({previewFormat === 'story' ? '9:16' : '4:5'}).
                        </p>
                      </div>
                    )}
                    {previewLoading && (
                      <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-xs flex flex-col items-center justify-center gap-2.5 text-white p-4 text-center">
                        <RefreshCw className="w-7 h-7 animate-spin text-[#FF5A19]" />
                        <span className="text-xs font-black">
                          {cardEngine === 'nano_banana_3'
                            ? 'Nano Banana 3 está diseñando tu gráfica (~15s)...'
                            : 'Generando vista rápida...'}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Primary Generate Actions */}
                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      type="button"
                      disabled={previewLoading}
                      onClick={() => {
                        setCardEngine('nano_banana_3');
                        handleGenerateCard('nano_banana_3');
                      }}
                      className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-gradient-to-r from-[#FF5A19] to-amber-500 hover:from-orange-600 hover:to-amber-600 text-white text-xs font-black shadow-md disabled:opacity-60 cursor-pointer"
                    >
                      <Sparkles className="w-4 h-4" />
                      <span>
                        {previewUrl
                          ? 'Regenerar con Nano Banana 3'
                          : 'Generar Gráfica con Nano Banana 3'}
                      </span>
                    </button>

                    <button
                      type="button"
                      disabled={previewLoading}
                      onClick={() => {
                        setCardEngine('fast_template');
                        handleGenerateCard('fast_template');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-slate-700 text-xs font-bold disabled:opacity-60 cursor-pointer"
                      title="Plantilla rápida sin IA de imagen"
                    >
                      <Wand2 className="w-3.5 h-3.5 text-[#0A2A5B]" />
                      <span>Vista Rápida</span>
                    </button>
                  </div>

                  {/* Template Style & Pose Selectors */}
                  <div className="space-y-3">
                    <div>
                      <label className="text-[11px] font-black uppercase text-slate-500">
                        Plantilla Oficial
                      </label>
                      <div className="grid grid-cols-2 gap-2 mt-1.5">
                        {TEMPLATE_OPTIONS.map((tpl) => (
                          <button
                            key={tpl.id}
                            type="button"
                            onClick={() =>
                              setDraftEdit((prev) =>
                                prev ? { ...prev, templateStyle: tpl.id } : null
                              )
                            }
                            className={`text-left p-2.5 rounded-xl border text-xs cursor-pointer ${
                              draftEdit.templateStyle === tpl.id
                                ? 'border-[#0A2A5B] bg-blue-50 text-[#0A2A5B]'
                                : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                            }`}
                          >
                            <div className="font-black">{tpl.label}</div>
                            <div className="text-[10px] text-slate-500">{tpl.desc}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] font-black uppercase text-slate-500">
                          Pose de Travis 3D
                        </label>
                        <select
                          value={draftEdit.travisPose}
                          onChange={(e) =>
                            setDraftEdit((prev) =>
                              prev ? { ...prev, travisPose: e.target.value as TravisPose } : null
                            )
                          }
                          className="w-full mt-1 px-2.5 py-2 text-xs font-bold border border-slate-200 rounded-xl bg-white"
                        >
                          {TRAVIS_POSE_OPTIONS.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label className="text-[11px] font-black uppercase text-slate-500">
                          Foto del Destino
                        </label>
                        <select
                          value={
                            CURATED_STOCK_PHOTOS.some((p) => p.url === draftEdit.cardData.photoUrl)
                              ? draftEdit.cardData.photoUrl
                              : ''
                          }
                          onChange={(e) => {
                            if (!e.target.value) return;
                            const url = e.target.value;
                            setDraftEdit((prev) =>
                              prev
                                ? {
                                    ...prev,
                                    cardData: { ...prev.cardData, photoUrl: url },
                                    blog: { ...prev.blog, coverImageUrl: url },
                                  }
                                : null
                            );
                          }}
                          className="w-full mt-1 px-2.5 py-2 text-xs font-bold border border-slate-200 rounded-xl bg-white"
                        >
                          <option value="">Foto personalizada</option>
                          {CURATED_STOCK_PHOTOS.map((p) => (
                            <option key={p.id} value={p.url}>
                              {p.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2 pt-1">
                      <label className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-bold text-slate-700 cursor-pointer">
                        <Upload className="w-3.5 h-3.5 text-[#0A2A5B]" />
                        <span>Subir Foto Propia</span>
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) handleUploadCustomPhoto(f);
                          }}
                          className="hidden"
                        />
                      </label>

                      <button
                        type="button"
                        onClick={handleDownloadCurrentCard}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>Descargar JPG</span>
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* RIGHT COLUMN: CONTENT EDITORS */}
              <div className="xl:col-span-7 space-y-4">
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
                  {/* Editor Sub-tabs */}
                  <div className="flex flex-wrap gap-2 border-b border-slate-100 pb-3">
                    {[
                      { id: 'card' as EditorSubTab, label: 'Placa Gráfica', icon: ImageIcon },
                      { id: 'blog' as EditorSubTab, label: 'Artículo Blog', icon: FileText },
                      { id: 'social' as EditorSubTab, label: 'Redes + Travis', icon: MessageSquare },
                      { id: 'scripts' as EditorSubTab, label: 'YouTube & Cápsulas 9:16', icon: Video },
                    ].map((st) => {
                      const Icon = st.icon;
                      return (
                        <button
                          key={st.id}
                          type="button"
                          onClick={() => setEditorSubTab(st.id)}
                          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-black cursor-pointer ${
                            editorSubTab === st.id
                              ? 'bg-[#FF5A19] text-white'
                              : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                          }`}
                        >
                          <Icon className="w-3.5 h-3.5" />
                          <span>{st.label}</span>
                        </button>
                      );
                    })}
                  </div>

                  {/* SUB-TAB 1: CARD DATA */}
                  {editorSubTab === 'card' && (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-bold text-slate-500">Pastilla Superior (Naranja)</label>
                          <input
                            type="text"
                            value={draftEdit.cardData.topBadge}
                            onChange={(e) =>
                              setDraftEdit((p) =>
                                p ? { ...p, cardData: { ...p.cardData, topBadge: e.target.value } } : null
                              )
                            }
                            className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-slate-500">Titular Principal</label>
                          <input
                            type="text"
                            value={draftEdit.cardData.headline}
                            onChange={(e) =>
                              setDraftEdit((p) =>
                                p ? { ...p, cardData: { ...p.cardData, headline: e.target.value } } : null
                              )
                            }
                            className="w-full mt-1 px-3 py-2 text-sm font-bold border border-slate-200 rounded-xl"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-slate-500">Subtítulo / Salidas</label>
                        <input
                          type="text"
                          value={draftEdit.cardData.subheadline}
                          onChange={(e) =>
                            setDraftEdit((p) =>
                              p ? { ...p, cardData: { ...p.cardData, subheadline: e.target.value } } : null
                            )
                          }
                          className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-slate-500">
                            Escena / Paisaje para Nano Banana 3 (opcional)
                          </label>
                          {draftEdit.cardData.useCustomPhoto && (
                            <button
                              type="button"
                              onClick={() =>
                                setDraftEdit((p) =>
                                  p
                                    ? {
                                        ...p,
                                        cardData: { ...p.cardData, useCustomPhoto: false },
                                      }
                                    : null
                                )
                              }
                              className="text-[11px] font-bold text-[#FF5A19] hover:underline cursor-pointer"
                            >
                              Usar paisaje generado por IA (desactivar foto subida)
                            </button>
                          )}
                        </div>
                        <input
                          type="text"
                          value={draftEdit.cardData.scenePrompt || ''}
                          onChange={(e) =>
                            setDraftEdit((p) =>
                              p ? { ...p, cardData: { ...p.cardData, scenePrompt: e.target.value } } : null
                            )
                          }
                          placeholder="Ej: Atardecer en las Cataratas del Iguazú / Casa Histórica de Tucumán con bandera argentina"
                          className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-slate-500">
                          Píldoras de Servicios (separadas por coma, máx 5)
                        </label>
                        <input
                          type="text"
                          value={(draftEdit.cardData.amenities || []).join(', ')}
                          onChange={(e) =>
                            setDraftEdit((p) =>
                              p
                                ? {
                                    ...p,
                                    cardData: {
                                      ...p.cardData,
                                      amenities: e.target.value
                                        .split(',')
                                        .map((s) => s.trim())
                                        .filter(Boolean)
                                        .slice(0, 5),
                                    },
                                  }
                                : null
                            )
                          }
                          className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                        />
                      </div>

                      <div className="flex items-center justify-between bg-slate-50 px-3 py-2.5 rounded-xl border border-slate-200">
                        <span className="text-xs font-bold text-slate-700">
                          Mostrar caja azul de Precio y Cuotas (desactivar en Efemérides / Noticias)
                        </span>
                        <input
                          type="checkbox"
                          checked={draftEdit.cardData.showPriceBox}
                          onChange={(e) =>
                            setDraftEdit((p) =>
                              p
                                ? {
                                    ...p,
                                    cardData: { ...p.cardData, showPriceBox: e.target.checked },
                                  }
                                : null
                            )
                          }
                          className="w-4 h-4 accent-[#0A2A5B]"
                        />
                      </div>

                      {draftEdit.cardData.showPriceBox ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="text-[11px] font-bold text-slate-500">Tarifa Principal</label>
                            <input
                              type="text"
                              value={draftEdit.cardData.priceMain}
                              onChange={(e) =>
                                setDraftEdit((p) =>
                                  p ? { ...p, cardData: { ...p.cardData, priceMain: e.target.value } } : null
                                )
                              }
                              className="w-full mt-1 px-3 py-2 text-sm font-bold border border-slate-200 rounded-xl"
                            />
                          </div>
                          <div>
                            <label className="text-[11px] font-bold text-slate-500">Etiqueta Base / Imp.</label>
                            <input
                              type="text"
                              value={draftEdit.cardData.priceLabel}
                              onChange={(e) =>
                                setDraftEdit((p) =>
                                  p ? { ...p, cardData: { ...p.cardData, priceLabel: e.target.value } } : null
                                )
                              }
                              className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[11px] font-bold text-slate-500">Texto de Cuotas / Financiación</label>
                            <input
                              type="text"
                              value={draftEdit.cardData.installmentsText}
                              onChange={(e) =>
                                setDraftEdit((p) =>
                                  p
                                    ? { ...p, cardData: { ...p.cardData, installmentsText: e.target.value } }
                                    : null
                                )
                              }
                              className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="text-[11px] font-bold text-slate-500">Tarifas Secundarias / Family Plan</label>
                            <input
                              type="text"
                              value={draftEdit.cardData.secondaryPriceNote}
                              onChange={(e) =>
                                setDraftEdit((p) =>
                                  p
                                    ? { ...p, cardData: { ...p.cardData, secondaryPriceNote: e.target.value } }
                                    : null
                                )
                              }
                              className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                            />
                          </div>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          <label className="text-[11px] font-bold text-slate-500">
                            Frase Destacada / Mensaje Efeméride
                          </label>
                          <textarea
                            rows={2}
                            value={draftEdit.cardData.ephemerisQuote}
                            onChange={(e) =>
                              setDraftEdit((p) =>
                                p
                                  ? { ...p, cardData: { ...p.cardData, ephemerisQuote: e.target.value } }
                                  : null
                              )
                            }
                            className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl"
                          />
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="text-[11px] font-bold text-slate-500">Botón CTA</label>
                          <input
                            type="text"
                            value={draftEdit.cardData.ctaText}
                            onChange={(e) =>
                              setDraftEdit((p) =>
                                p ? { ...p, cardData: { ...p.cardData, ctaText: e.target.value } } : null
                              )
                            }
                            className="w-full mt-1 px-3 py-2 text-xs border border-slate-200 rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-slate-500">Dominio Pie</label>
                          <input
                            type="text"
                            value={draftEdit.cardData.footerDomain}
                            onChange={(e) =>
                              setDraftEdit((p) =>
                                p ? { ...p, cardData: { ...p.cardData, footerDomain: e.target.value } } : null
                              )
                            }
                            className="w-full mt-1 px-3 py-2 text-xs border border-slate-200 rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-slate-500">Tema Efeméride</label>
                          <select
                            value={draftEdit.cardData.accentTheme || 'brand'}
                            onChange={(e) =>
                              setDraftEdit((p) =>
                                p
                                  ? {
                                      ...p,
                                      cardData: { ...p.cardData, accentTheme: e.target.value as any },
                                    }
                                  : null
                              )
                            }
                            className="w-full mt-1 px-3 py-2 text-xs border border-slate-200 rounded-xl bg-white"
                          >
                            <option value="brand">TravelApp / TravelCab</option>
                            <option value="patria">Patrio Celeste y Blanco</option>
                            <option value="festive">Festivo</option>
                          </select>
                        </div>
                      </div>
                    </div>
                  )}

                  {/* SUB-TAB 2: BLOG */}
                  {editorSubTab === 'blog' && (
                    <div className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 rounded-xl bg-slate-50 border border-slate-200">
                        <div className="flex items-center gap-3">
                          {draftEdit.blog.coverImageUrl && (
                            <img
                              src={draftEdit.blog.coverImageUrl}
                              alt="Portada Blog"
                              className="w-24 h-14 object-cover rounded-lg border border-slate-200 shrink-0"
                            />
                          )}
                          <div>
                            <div className="text-xs font-black text-[#0A2A5B]">
                              Portada Editorial del Blog (16:9)
                            </div>
                            <div className="text-[11px] text-slate-500">
                              Podés generar una foto exclusiva sin textos con Nano Banana 3.
                            </div>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={generatingBlogCover}
                          onClick={handleGenerateBlogCover}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0A2A5B] hover:bg-blue-950 text-white text-xs font-black disabled:opacity-60 cursor-pointer shrink-0"
                        >
                          <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                          <span>
                            {generatingBlogCover
                              ? 'Generando portada 16:9...'
                              : 'Generar Portada Blog con Nano Banana 3'}
                          </span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div className="sm:col-span-2">
                          <label className="text-[11px] font-bold text-slate-500">Título del Artículo</label>
                          <input
                            type="text"
                            value={draftEdit.blog.title}
                            onChange={(e) =>
                              setDraftEdit((p) =>
                                p ? { ...p, blog: { ...p.blog, title: e.target.value } } : null
                              )
                            }
                            className="w-full mt-1 px-3 py-2 text-sm font-bold border border-slate-200 rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-slate-500">Categoría</label>
                          <input
                            type="text"
                            value={draftEdit.blog.category}
                            onChange={(e) =>
                              setDraftEdit((p) =>
                                p ? { ...p, blog: { ...p.blog, category: e.target.value } } : null
                              )
                            }
                            className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="text-[11px] font-bold text-slate-500">Slug URL (/blog/...)</label>
                          <input
                            type="text"
                            value={draftEdit.blog.slug}
                            onChange={(e) =>
                              setDraftEdit((p) =>
                                p ? { ...p, blog: { ...p.blog, slug: e.target.value } } : null
                              )
                            }
                            className="w-full mt-1 px-3 py-2 text-xs font-mono border border-slate-200 rounded-xl"
                          />
                        </div>
                        <div>
                          <label className="text-[11px] font-bold text-slate-500">
                            URL Video YouTube (opcional para embeber en la nota)
                          </label>
                          <input
                            type="url"
                            value={draftEdit.blog.youtubeUrl || ''}
                            onChange={(e) =>
                              setDraftEdit((p) =>
                                p ? { ...p, blog: { ...p.blog, youtubeUrl: e.target.value } } : null
                              )
                            }
                            placeholder="https://www.youtube.com/watch?v=..."
                            className="w-full mt-1 px-3 py-2 text-xs border border-slate-200 rounded-xl"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-slate-500">Resumen / Excerpt SEO</label>
                        <textarea
                          rows={2}
                          value={draftEdit.blog.excerpt}
                          onChange={(e) =>
                            setDraftEdit((p) =>
                              p ? { ...p, blog: { ...p.blog, excerpt: e.target.value } } : null
                            )
                          }
                          className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                        />
                      </div>

                      <div>
                        <label className="text-[11px] font-bold text-slate-500">
                          Cuerpo de la Nota (Markdown)
                        </label>
                        <textarea
                          rows={12}
                          value={draftEdit.blog.contentMarkdown}
                          onChange={(e) =>
                            setDraftEdit((p) =>
                              p ? { ...p, blog: { ...p.blog, contentMarkdown: e.target.value } } : null
                            )
                          }
                          className="w-full mt-1 px-3 py-2 text-sm font-mono border border-slate-200 rounded-xl leading-relaxed"
                        />
                      </div>
                    </div>
                  )}

                  {/* SUB-TAB 3: SOCIAL & TRAVIS */}
                  {editorSubTab === 'social' && (
                    <div className="space-y-4">
                      <div>
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-slate-500">
                            Copy Instagram &amp; Facebook — TravelApp
                          </label>
                          <button
                            type="button"
                            onClick={() => copyText('ta_cap', draftEdit.social.travelappCaption)}
                            className="text-[11px] font-bold text-[#0A2A5B] inline-flex items-center gap-1"
                          >
                            {copiedKey === 'ta_cap' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            Copiar
                          </button>
                        </div>
                        <textarea
                          rows={5}
                          value={draftEdit.social.travelappCaption}
                          onChange={(e) =>
                            setDraftEdit((p) =>
                              p
                                ? { ...p, social: { ...p.social, travelappCaption: e.target.value } }
                                : null
                            )
                          }
                          className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-slate-500">
                            Copy Instagram &amp; Facebook — TravelCab (Movilidad / Aeropuerto)
                          </label>
                          <button
                            type="button"
                            onClick={() => copyText('tc_cap', draftEdit.social.travelcabCaption)}
                            className="text-[11px] font-bold text-[#0A2A5B] inline-flex items-center gap-1"
                          >
                            {copiedKey === 'tc_cap' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            Copiar
                          </button>
                        </div>
                        <textarea
                          rows={4}
                          value={draftEdit.social.travelcabCaption}
                          onChange={(e) =>
                            setDraftEdit((p) =>
                              p
                                ? { ...p, social: { ...p.social, travelcabCaption: e.target.value } }
                                : null
                            )
                          }
                          className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                        />
                      </div>

                      <div>
                        <div className="flex items-center justify-between">
                          <label className="text-[11px] font-bold text-slate-500">
                            Texto para Canal de Novedades &amp; Estados de WhatsApp
                          </label>
                          <button
                            type="button"
                            onClick={() => copyText('wa_cap', draftEdit.social.whatsappChannelText)}
                            className="text-[11px] font-bold text-[#0A2A5B] inline-flex items-center gap-1"
                          >
                            {copiedKey === 'wa_cap' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                            Copiar
                          </button>
                        </div>
                        <textarea
                          rows={3}
                          value={draftEdit.social.whatsappChannelText}
                          onChange={(e) =>
                            setDraftEdit((p) =>
                              p
                                ? { ...p, social: { ...p.social, whatsappChannelText: e.target.value } }
                                : null
                            )
                          }
                          className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                        />
                      </div>

                      <div className="p-4 rounded-xl bg-blue-50 border border-blue-200 space-y-2.5">
                        <div className="flex items-center gap-2 text-xs font-black text-[#0A2A5B]">
                          <Bot className="w-4 h-4 text-[#FF5A19]" />
                          <span>Regla Automática de Travis en Comentarios</span>
                        </div>
                        <input
                          type="text"
                          value={(draftEdit.social.commentKeywords || []).join(', ')}
                          onChange={(e) =>
                            setDraftEdit((p) =>
                              p
                                ? {
                                    ...p,
                                    social: {
                                      ...p.social,
                                      commentKeywords: e.target.value
                                        .split(',')
                                        .map((s) => s.trim())
                                        .filter(Boolean),
                                    },
                                  }
                                : null
                            )
                          }
                          placeholder="Palabras clave: info, precio, viaje..."
                          className="w-full px-3 py-1.5 text-xs border border-blue-200 rounded-lg bg-white"
                        />
                        <input
                          type="text"
                          value={draftEdit.social.commentPublicReply}
                          onChange={(e) =>
                            setDraftEdit((p) =>
                              p
                                ? { ...p, social: { ...p.social, commentPublicReply: e.target.value } }
                                : null
                            )
                          }
                          placeholder="Respuesta pública al comentario..."
                          className="w-full px-3 py-1.5 text-xs border border-blue-200 rounded-lg bg-white"
                        />
                        <textarea
                          rows={2}
                          value={draftEdit.social.commentPrivateDm}
                          onChange={(e) =>
                            setDraftEdit((p) =>
                              p
                                ? { ...p, social: { ...p.social, commentPrivateDm: e.target.value } }
                                : null
                            )
                          }
                          placeholder="DM privado automático que envía Travis..."
                          className="w-full px-3 py-1.5 text-xs border border-blue-200 rounded-lg bg-white"
                        />
                      </div>
                    </div>
                  )}

                  {/* SUB-TAB 4: YOUTUBE & 9:16 CAPSULES */}
                  {editorSubTab === 'scripts' && (
                    <div className="space-y-4">
                      <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-black uppercase text-[#0A2A5B]">
                            Guion Video Largo YouTube (16:9) — Voz de Travis
                          </h4>
                          <button
                            type="button"
                            onClick={() =>
                              copyText(
                                'yt_script',
                                `${draftEdit.audiovisual.youtubeScript.title}\n\nINTRO:\n${draftEdit.audiovisual.youtubeScript.intro}\n\nDESARROLLO:\n${draftEdit.audiovisual.youtubeScript.sections.join('\n\n')}\n\nCIERRE:\n${draftEdit.audiovisual.youtubeScript.outroCta}`
                              )
                            }
                            className="text-xs font-bold text-[#FF5A19] inline-flex items-center gap-1"
                          >
                            {copiedKey === 'yt_script' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            Copiar Guion YouTube
                          </button>
                        </div>
                        <p className="text-sm font-bold text-slate-900">
                          {draftEdit.audiovisual.youtubeScript.title}
                        </p>
                        <p className="text-xs text-slate-700">
                          <strong>Intro (15s):</strong> {draftEdit.audiovisual.youtubeScript.intro}
                        </p>
                        <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1">
                          {draftEdit.audiovisual.youtubeScript.sections.map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ul>
                        <p className="text-xs text-slate-700">
                          <strong>Cierre CTA:</strong> {draftEdit.audiovisual.youtubeScript.outroCta}
                        </p>
                      </div>

                      <div className="space-y-3">
                        <h4 className="text-xs font-black uppercase text-[#0A2A5B]">
                          Cápsulas Ordenadas 9:16 (TikTok / Reels / Estados WhatsApp)
                        </h4>
                        {draftEdit.audiovisual.capsules.map((cap) => (
                          <div
                            key={cap.index}
                            className="p-4 rounded-xl border border-slate-200 bg-white space-y-1.5"
                          >
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-black text-[#0A2A5B]">
                                #{cap.index} · {cap.title} ({cap.durationSec}s)
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  copyText(
                                    `cap_${cap.index}`,
                                    `GANCHO: ${cap.hook}\nCUERPO: ${cap.body}\nCTA: ${cap.cta}\nVISUAL: ${cap.visualNotes}`
                                  )
                                }
                                className="text-[11px] font-bold text-[#FF5A19] inline-flex items-center gap-1"
                              >
                                {copiedKey === `cap_${cap.index}` ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                Copiar
                              </button>
                            </div>
                            <p className="text-xs text-slate-800">
                              <strong>Gancho (0-3s):</strong> {cap.hook}
                            </p>
                            <p className="text-xs text-slate-700">
                              <strong>Desarrollo:</strong> {cap.body}
                            </p>
                            <p className="text-xs text-[#FF5A19] font-semibold">
                              <strong>CTA:</strong> {cap.cta}
                            </p>
                            <p className="text-[11px] text-slate-400">
                              🎬 Visual: {cap.visualNotes}
                            </p>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* PUBLISH ACTION BAR */}
                <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 shadow-xs">
                  <div className="text-xs font-black uppercase text-[#0A2A5B]">
                    Canales a Ejecutar al Aprobar
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                    {[
                      { key: 'blog' as const, label: 'Blog Web (/blog)' },
                      { key: 'syncTravis' as const, label: 'Entrenar Travis IA' },
                      { key: 'fbTravelApp' as const, label: 'FB TravelApp (4:5)' },
                      { key: 'igTravelAppFeed' as const, label: 'IG TravelApp Feed' },
                      { key: 'igTravelAppStory' as const, label: 'IG TravelApp Story' },
                      { key: 'fbTravelCab' as const, label: 'FB TravelCab (4:5)' },
                      { key: 'igTravelCabFeed' as const, label: 'IG TravelCab Feed' },
                      { key: 'igTravelCabStory' as const, label: 'IG TravelCab Story' },
                      { key: 'whatsappBridge' as const, label: 'Puente Canal WhatsApp' },
                    ].map((item) => (
                      <label
                        key={item.key}
                        className="flex items-center gap-2 p-2.5 rounded-xl border border-slate-200 bg-slate-50 cursor-pointer font-semibold text-slate-700"
                      >
                        <input
                          type="checkbox"
                          checked={Boolean(draftEdit.publishTargets[item.key])}
                          onChange={(e) => updateTarget(item.key, e.target.checked)}
                          className="accent-[#0A2A5B]"
                        />
                        <span>{item.label}</span>
                      </label>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
                    <button
                      type="button"
                      onClick={handleSaveDraft}
                      disabled={savingDraft}
                      className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-black text-slate-700 cursor-pointer"
                    >
                      {savingDraft ? 'Guardando...' : 'Guardar Borrador'}
                    </button>

                    <button
                      type="button"
                      onClick={handlePublishDraft}
                      disabled={publishing}
                      className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#FF5A19] hover:bg-orange-600 text-white text-sm font-black shadow-md disabled:opacity-60 cursor-pointer"
                    >
                      <Send className="w-4 h-4" />
                      <span>
                        {publishing
                          ? 'Generando Placas y Publicando...'
                          : 'Aprobar y Publicar Ahora'}
                      </span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 4: PUBLISHED & SETTINGS */}
      {activeTab === 'published' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-7 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="text-lg font-black text-[#0A2A5B]">Historial de Publicaciones</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Notas y campañas aprobadas junto con el estado de cada canal.
              </p>
            </div>

            {publishedDrafts.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
                Aún no publicaste contenido desde el Estudio.
              </div>
            ) : (
              publishedDrafts.map((d) => (
                <div key={d.id} className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="font-black text-slate-900">{d.blog.title}</h3>
                    <button
                      type="button"
                      onClick={() => selectDraft(d)}
                      className="text-xs font-bold text-[#0A2A5B] hover:underline cursor-pointer"
                    >
                      Editar / Republicar
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {Object.entries(d.publishedResults || {}).map(([channel, res]) => (
                      <span
                        key={channel}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${
                          res.ok ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'
                        }`}
                        title={res.error || 'OK'}
                      >
                        {channel}: {res.ok ? 'OK' : 'Error'}
                        {res.url && (
                          <Link href={res.url} target="_blank" className="underline ml-1">
                            Ver
                          </Link>
                        )}
                      </span>
                    ))}
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Settings */}
          <div className="lg:col-span-5">
            <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
              <h3 className="text-base font-black text-[#0A2A5B]">
                Configuración del Circuito Automático
              </h3>

              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1">
                <div className="font-bold text-slate-700">Casilla IMAP de Noticias y Promos:</div>
                <div className="font-mono text-[#0A2A5B]">{imapUser || 'No configurada'}</div>
                <div className={imapConfigured ? 'text-emerald-700 font-bold' : 'text-amber-700 font-bold'}>
                  {imapConfigured
                    ? '✓ Credenciales activas en el servidor'
                    : 'Falta CONTENT_IMAP_USER / CONTENT_IMAP_PASS'}
                </div>
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-emerald-600" />
                  <span>WhatsApp Receptor para Puente Canal de Novedades &amp; Estados</span>
                </label>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Número con código de país (ej. 5493815551234). Al publicar, Travis te envía a este WhatsApp la placa 9:16 y el texto listo para reenviar al Canal en 2 toques.
                </p>
                <input
                  type="text"
                  value={config.whatsappBridgePhone}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, whatsappBridgePhone: e.target.value }))
                  }
                  placeholder="549381..."
                  className="w-full mt-2 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>

              <div className="flex items-center justify-between pt-2">
                <div>
                  <div className="text-xs font-bold text-slate-700">
                    Preparar Efemérides Automáticamente
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Genera borrador días antes de cada fecha especial.
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={config.autoGenerateEphemerides}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, autoGenerateEphemerides: e.target.checked }))
                  }
                  className="w-4 h-4 accent-[#0A2A5B]"
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700">
                  Días de anticipación para Efemérides
                </label>
                <input
                  type="number"
                  min={1}
                  max={15}
                  value={config.ephemerisLeadDays}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, ephemerisLeadDays: Number(e.target.value) || 4 }))
                  }
                  className="w-full mt-1 px-3 py-2 text-sm border border-slate-200 rounded-xl"
                />
              </div>

              <button
                type="button"
                onClick={() => handleSaveConfig(config)}
                className="w-full py-2.5 rounded-xl bg-[#0A2A5B] hover:bg-blue-950 text-white text-xs font-black cursor-pointer"
              >
                Guardar Configuración
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
