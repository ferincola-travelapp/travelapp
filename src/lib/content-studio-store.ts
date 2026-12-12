// =============================================================================
// CONTENT STUDIO STORAGE HELPER
// Usa colecciones dedicadas (content_drafts / content_studio_emails) y cae
// automáticamente al documento privado administrativo travisConfig/content_studio_data
// si las reglas de Firestore aún no fueron desplegadas en la nube.
// =============================================================================

import {
  adminAwareGetDoc,
  adminAwareGetDocs,
  adminAwareSetDoc,
  adminAwareAddDoc,
  adminAwareUpdateDoc,
  adminAwareDeleteDoc,
} from '@/lib/firebase-admin';
import {
  ContentDraft,
  ContentSourceEmail,
  ContentStudioConfig,
  DEFAULT_CONTENT_STUDIO_CONFIG,
  BlogPostDocument,
} from '@/types/content-studio';

const FALLBACK_DATA_COLLECTION = 'travisConfig';
const FALLBACK_DATA_DOC = 'content_studio_data';
const CONFIG_DOC = 'content_studio';

interface FallbackStudioBlob {
  emails: ContentSourceEmail[];
  drafts: ContentDraft[];
  updatedAt: number;
}

function isPermissionOrMissingIndexError(err: unknown): boolean {
  const msg = String((err as any)?.message || err || '').toLowerCase();
  return (
    msg.includes('permission_denied') ||
    msg.includes('permission-denied') ||
    msg.includes('missing or insufficient permissions') ||
    msg.includes('403')
  );
}

async function readFallbackBlob(authToken?: string): Promise<FallbackStudioBlob> {
  const snap = await adminAwareGetDoc(FALLBACK_DATA_COLLECTION, FALLBACK_DATA_DOC, authToken);
  if (!snap.exists) {
    return { emails: [], drafts: [], updatedAt: 0 };
  }
  const data = snap.data() || {};
  return {
    emails: Array.isArray(data.emails) ? (data.emails as ContentSourceEmail[]) : [],
    drafts: Array.isArray(data.drafts) ? (data.drafts as ContentDraft[]) : [],
    updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 0,
  };
}

async function writeFallbackBlob(blob: FallbackStudioBlob, authToken?: string): Promise<void> {
  await adminAwareSetDoc(
    FALLBACK_DATA_COLLECTION,
    FALLBACK_DATA_DOC,
    {
      emails: blob.emails.slice(0, 80),
      drafts: blob.drafts.slice(0, 80),
      updatedAt: Date.now(),
    },
    true,
    authToken
  );
}

export async function getContentStudioConfig(authToken?: string): Promise<ContentStudioConfig> {
  try {
    const snap = await adminAwareGetDoc(FALLBACK_DATA_COLLECTION, CONFIG_DOC, authToken);
    if (!snap.exists) {
      return {
        ...DEFAULT_CONTENT_STUDIO_CONFIG,
        whatsappBridgePhone: process.env.CONTENT_WHATSAPP_BRIDGE_PHONE || '',
      };
    }
    const data = snap.data() || {};
    return {
      whatsappBridgePhone:
        typeof data.whatsappBridgePhone === 'string'
          ? data.whatsappBridgePhone
          : process.env.CONTENT_WHATSAPP_BRIDGE_PHONE || '',
      autoGenerateEphemerides:
        typeof data.autoGenerateEphemerides === 'boolean' ? data.autoGenerateEphemerides : true,
      ephemerisLeadDays:
        typeof data.ephemerisLeadDays === 'number' ? data.ephemerisLeadDays : 4,
      customEphemerides: Array.isArray(data.customEphemerides) ? data.customEphemerides : [],
      updatedAt: typeof data.updatedAt === 'number' ? data.updatedAt : 0,
    };
  } catch (err) {
    console.warn('[ContentStudioStore] Error reading config:', err);
    return {
      ...DEFAULT_CONTENT_STUDIO_CONFIG,
      whatsappBridgePhone: process.env.CONTENT_WHATSAPP_BRIDGE_PHONE || '',
    };
  }
}

export async function saveContentStudioConfig(
  partial: Partial<ContentStudioConfig>,
  authToken?: string
): Promise<ContentStudioConfig> {
  const current = await getContentStudioConfig(authToken);
  const next: ContentStudioConfig = {
    ...current,
    ...partial,
    updatedAt: Date.now(),
  };
  await adminAwareSetDoc(FALLBACK_DATA_COLLECTION, CONFIG_DOC, next, true, authToken);
  return next;
}

export async function listSourceEmails(authToken?: string): Promise<ContentSourceEmail[]> {
  try {
    const snap = await adminAwareGetDocs(
      'content_studio_emails',
      { orderBy: [['createdAt', 'desc']], limit: 60 },
      authToken
    );
    return snap.docs.map((d) => ({ ...(d.data() as ContentSourceEmail), id: d.id }));
  } catch (err) {
    if (isPermissionOrMissingIndexError(err)) {
      const blob = await readFallbackBlob(authToken);
      return [...blob.emails].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }
    // Fallback without orderBy in case index is building
    try {
      const snap = await adminAwareGetDocs('content_studio_emails', { limit: 60 }, authToken);
      return snap.docs
        .map((d) => ({ ...(d.data() as ContentSourceEmail), id: d.id }))
        .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    } catch {
      const blob = await readFallbackBlob(authToken);
      return [...blob.emails].sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));
    }
  }
}

export async function saveSourceEmail(
  email: Omit<ContentSourceEmail, 'id'> & { id?: string },
  authToken?: string
): Promise<ContentSourceEmail> {
  const cleanPayload = { ...email };
  delete cleanPayload.id;

  try {
    if (email.id) {
      await adminAwareSetDoc('content_studio_emails', email.id, cleanPayload, true, authToken);
      return { ...cleanPayload, id: email.id };
    }
    const created = await adminAwareAddDoc('content_studio_emails', cleanPayload, authToken);
    return { ...cleanPayload, id: created.id };
  } catch (err) {
    if (!isPermissionOrMissingIndexError(err)) {
      console.warn('[ContentStudioStore] Falling back to blob for saveSourceEmail:', err);
    }
    const blob = await readFallbackBlob(authToken);
    const id = email.id || `email_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const record: ContentSourceEmail = { ...cleanPayload, id };
    const existingIdx = blob.emails.findIndex((e) => e.id === id || e.messageId === record.messageId);
    if (existingIdx >= 0) {
      blob.emails[existingIdx] = record;
    } else {
      blob.emails.unshift(record);
    }
    await writeFallbackBlob(blob, authToken);
    return record;
  }
}

export async function updateSourceEmail(
  emailId: string,
  partial: Partial<ContentSourceEmail>,
  authToken?: string
): Promise<void> {
  try {
    await adminAwareUpdateDoc('content_studio_emails', emailId, partial, authToken);
  } catch (err) {
    if (!isPermissionOrMissingIndexError(err)) {
      console.warn('[ContentStudioStore] Fallback updateSourceEmail:', err);
    }
    const blob = await readFallbackBlob(authToken);
    blob.emails = blob.emails.map((e) => (e.id === emailId ? { ...e, ...partial } : e));
    await writeFallbackBlob(blob, authToken);
  }
}

export async function deleteSourceEmail(emailId: string, authToken?: string): Promise<void> {
  try {
    await adminAwareDeleteDoc('content_studio_emails', emailId, authToken);
  } catch {
    const blob = await readFallbackBlob(authToken);
    blob.emails = blob.emails.filter((e) => e.id !== emailId);
    await writeFallbackBlob(blob, authToken);
  }
}

export async function listContentDrafts(authToken?: string): Promise<ContentDraft[]> {
  try {
    const snap = await adminAwareGetDocs(
      'content_drafts',
      { orderBy: [['updatedAt', 'desc']], limit: 60 },
      authToken
    );
    return snap.docs.map((d) => ({ ...(d.data() as ContentDraft), id: d.id }));
  } catch (err) {
    if (isPermissionOrMissingIndexError(err)) {
      const blob = await readFallbackBlob(authToken);
      return [...blob.drafts].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }
    try {
      const snap = await adminAwareGetDocs('content_drafts', { limit: 60 }, authToken);
      return snap.docs
        .map((d) => ({ ...(d.data() as ContentDraft), id: d.id }))
        .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    } catch {
      const blob = await readFallbackBlob(authToken);
      return [...blob.drafts].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }
  }
}

export async function getContentDraftById(
  draftId: string,
  authToken?: string
): Promise<ContentDraft | null> {
  try {
    const snap = await adminAwareGetDoc('content_drafts', draftId, authToken);
    if (snap.exists) {
      return { ...(snap.data() as ContentDraft), id: snap.id };
    }
  } catch (err) {
    if (!isPermissionOrMissingIndexError(err)) {
      console.warn('[ContentStudioStore] Error in getContentDraftById:', err);
    }
  }
  const blob = await readFallbackBlob(authToken);
  return blob.drafts.find((d) => d.id === draftId) || null;
}

export async function saveContentDraft(
  draft: Omit<ContentDraft, 'id'> & { id?: string },
  authToken?: string
): Promise<ContentDraft> {
  const cleanPayload = { ...draft };
  delete cleanPayload.id;

  try {
    if (draft.id) {
      await adminAwareSetDoc('content_drafts', draft.id, cleanPayload, true, authToken);
      return { ...cleanPayload, id: draft.id };
    }
    const created = await adminAwareAddDoc('content_drafts', cleanPayload, authToken);
    return { ...cleanPayload, id: created.id };
  } catch (err) {
    if (!isPermissionOrMissingIndexError(err)) {
      console.warn('[ContentStudioStore] Fallback saveContentDraft:', err);
    }
    const blob = await readFallbackBlob(authToken);
    const id = draft.id || `draft_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const record: ContentDraft = { ...cleanPayload, id };
    const idx = blob.drafts.findIndex((d) => d.id === id);
    if (idx >= 0) {
      blob.drafts[idx] = record;
    } else {
      blob.drafts.unshift(record);
    }
    await writeFallbackBlob(blob, authToken);
    return record;
  }
}

export async function updateContentDraft(
  draftId: string,
  partial: Partial<ContentDraft>,
  authToken?: string
): Promise<ContentDraft | null> {
  const updatedPartial = { ...partial, updatedAt: Date.now() };
  try {
    await adminAwareUpdateDoc('content_drafts', draftId, updatedPartial, authToken);
    return await getContentDraftById(draftId, authToken);
  } catch (err) {
    if (!isPermissionOrMissingIndexError(err)) {
      console.warn('[ContentStudioStore] Fallback updateContentDraft:', err);
    }
    const blob = await readFallbackBlob(authToken);
    let updated: ContentDraft | null = null;
    blob.drafts = blob.drafts.map((d) => {
      if (d.id === draftId) {
        updated = { ...d, ...updatedPartial };
        return updated;
      }
      return d;
    });
    await writeFallbackBlob(blob, authToken);
    return updated;
  }
}

export async function deleteContentDraft(draftId: string, authToken?: string): Promise<void> {
  try {
    await adminAwareDeleteDoc('content_drafts', draftId, authToken);
  } catch {
    const blob = await readFallbackBlob(authToken);
    blob.drafts = blob.drafts.filter((d) => d.id !== draftId);
    await writeFallbackBlob(blob, authToken);
  }
}

export async function publishBlogPostDoc(
  post: BlogPostDocument,
  authToken?: string
): Promise<void> {
  // Public blog posts live under cms/blog/posts/{slug}, already covered by `match /cms/{document=**}`
  await adminAwareSetDoc('cms/blog/posts', post.slug, post, true, authToken);
  // Also update summary pointer on cms/ecosistema so landing page can show latest post immediately
  try {
    await adminAwareSetDoc(
      'cms',
      'ecosistema',
      {
        latestBlogPost: {
          title: post.title,
          category: post.category,
          date: post.date,
          readTime: post.readTime,
          excerpt: post.excerpt,
          imageUrl: post.imageUrl,
          slug: `/blog/${post.slug}`,
        },
      },
      true,
      authToken
    );
  } catch (err) {
    console.warn('[ContentStudioStore] Could not update cms/ecosistema latestBlogPost:', err);
  }
}
