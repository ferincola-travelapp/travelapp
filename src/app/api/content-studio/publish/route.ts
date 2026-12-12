import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/api-auth';
import { signCardParams } from '@/lib/content-card-sign';
import { syncPublishedDraftToTravis } from '@/lib/content-studio-engine';
import {
  getContentDraftById,
  getContentStudioConfig,
  publishBlogPostDoc,
  updateContentDraft,
} from '@/lib/content-studio-store';
import { publishFacebookPagePhoto, publishInstagramMedia } from '@/lib/meta-social';
import { sendWhatsAppImageMessage, sendWhatsAppTextMessage } from '@/lib/meta-whatsapp';
import {
  ContentDraftPublishTargets,
  PublishedChannelResult,
} from '@/types/content-studio';

export const runtime = 'nodejs';
export const maxDuration = 60;

function formatSpanishDate(ts: number): string {
  try {
    return new Intl.DateTimeFormat('es-AR', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'America/Argentina/Buenos_Aires',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toISOString().slice(0, 10);
  }
}

function getBaseAppUrl(req: NextRequest): string {
  const envUrl = (process.env.NEXT_PUBLIC_APP_URL || '').trim().replace(/\/$/, '');
  if (envUrl && !envUrl.includes('localhost')) return envUrl;
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host') || 'travelapp.ar';
  const proto = req.headers.get('x-forwarded-proto') || (host.includes('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

export async function POST(req: NextRequest) {
  const authRes = await requireAdmin(req);
  if (authRes.error) return authRes.error;

  const token = authRes.idToken || undefined;
  try {
    const body = await req.json();
    const draftId = String(body.draftId || '');
    if (!draftId) {
      return NextResponse.json({ error: 'draftId is required' }, { status: 400 });
    }

    const draft = await getContentDraftById(draftId, token);
    if (!draft) {
      return NextResponse.json({ error: 'Borrador no encontrado.' }, { status: 404 });
    }

    const targets: ContentDraftPublishTargets = {
      ...draft.publishTargets,
      ...(body.publishTargets || {}),
    };
    const uploadedCardUrls: {
      feedTravelAppUrl?: string;
      storyTravelAppUrl?: string;
      feedTravelCabUrl?: string;
      storyTravelCabUrl?: string;
    } = {
      ...(draft.renderedCards || {}),
      ...(body.uploadedCardUrls || {}),
    };

    const baseUrl = getBaseAppUrl(req);
    const resolveCardUrl = (format: 'feed' | 'story', brand: 'TravelApp' | 'TravelCab') => {
      if (format === 'feed' && brand === 'TravelApp' && uploadedCardUrls.feedTravelAppUrl) {
        return uploadedCardUrls.feedTravelAppUrl;
      }
      if (format === 'story' && brand === 'TravelApp' && uploadedCardUrls.storyTravelAppUrl) {
        return uploadedCardUrls.storyTravelAppUrl;
      }
      if (format === 'feed' && brand === 'TravelCab' && uploadedCardUrls.feedTravelCabUrl) {
        return uploadedCardUrls.feedTravelCabUrl;
      }
      if (format === 'story' && brand === 'TravelCab' && uploadedCardUrls.storyTravelCabUrl) {
        return uploadedCardUrls.storyTravelCabUrl;
      }
      const sig = signCardParams(draft.id, format, brand);
      return `${baseUrl}/api/content-studio/card?draftId=${encodeURIComponent(
        draft.id
      )}&format=${format}&brand=${brand}&sig=${sig}`;
    };

    const now = Date.now();
    const results: Record<string, PublishedChannelResult> = {};
    const blogPath = `/blog/${draft.blog.slug}`;
    const blogFullUrl = `${baseUrl}${blogPath}`;
    const publishedSocialPosts: {
      platform: 'instagram' | 'facebook';
      brand: 'TravelApp' | 'TravelCab';
      postId: string;
      permalink?: string;
    }[] = [];

    // 1. Publicar en el Blog público
    if (targets.blog) {
      try {
        await publishBlogPostDoc(
          {
            slug: draft.blog.slug,
            title: draft.blog.title,
            category: draft.blog.category,
            date: formatSpanishDate(now),
            publishedAt: now,
            readTime: draft.blog.readTime || '3 min de lectura',
            excerpt: draft.blog.excerpt,
            contentMarkdown: draft.blog.contentMarkdown,
            imageUrl: draft.blog.coverImageUrl || draft.cardData.photoUrl,
            youtubeUrl: draft.blog.youtubeUrl || '',
            brand: draft.brand === 'TravelCab' ? 'TravelCab' : 'TravelApp',
            priceHighlight: draft.cardData.showPriceBox
              ? `${draft.cardData.priceMain} ${draft.cardData.priceLabel || ''}`.trim()
              : '',
            ctaText: draft.cardData.ctaText,
            travisPromptContext: draft.blog.travisPromptContext,
          },
          token
        );
        results.blog = { ok: true, url: blogPath, publishedAt: Date.now() };
      } catch (err: any) {
        results.blog = { ok: false, error: err?.message || 'Error publicando blog', publishedAt: Date.now() };
      }
    }

    // 2. TravelApp Facebook & Instagram
    const taCaption = `${draft.social.travelappCaption}\n\n📖 Leé la nota completa en: ${blogFullUrl}`.trim();

    if (targets.fbTravelApp) {
      const cardUrl = resolveCardUrl('feed', 'TravelApp');
      const res = await publishFacebookPagePhoto('TravelApp', cardUrl, taCaption);
      results.fbTravelApp = {
        ok: res.success,
        postId: res.postId,
        url: res.permalink,
        error: res.error,
        publishedAt: Date.now(),
      };
      if (res.success && res.postId) {
        publishedSocialPosts.push({
          platform: 'facebook',
          brand: 'TravelApp',
          postId: res.postId,
          permalink: res.permalink,
        });
      }
    }

    if (targets.igTravelAppFeed) {
      const cardUrl = resolveCardUrl('feed', 'TravelApp');
      const res = await publishInstagramMedia('TravelApp', cardUrl, taCaption, 'FEED');
      results.igTravelAppFeed = {
        ok: res.success,
        postId: res.postId,
        url: res.permalink,
        error: res.error,
        publishedAt: Date.now(),
      };
      if (res.success && res.postId) {
        publishedSocialPosts.push({
          platform: 'instagram',
          brand: 'TravelApp',
          postId: res.postId,
          permalink: res.permalink,
        });
      }
    }

    if (targets.igTravelAppStory) {
      const storyUrl = resolveCardUrl('story', 'TravelApp');
      const res = await publishInstagramMedia('TravelApp', storyUrl, '', 'STORIES');
      results.igTravelAppStory = {
        ok: res.success,
        postId: res.postId,
        url: res.permalink,
        error: res.error,
        publishedAt: Date.now(),
      };
    }

    // 3. TravelCab Facebook & Instagram
    const tcCaption = `${draft.social.travelcabCaption}\n\n🔗 Más info en: ${blogFullUrl}`.trim();

    if (targets.fbTravelCab) {
      const cardUrl = resolveCardUrl('feed', 'TravelCab');
      const res = await publishFacebookPagePhoto('TravelCab', cardUrl, tcCaption);
      results.fbTravelCab = {
        ok: res.success,
        postId: res.postId,
        url: res.permalink,
        error: res.error,
        publishedAt: Date.now(),
      };
      if (res.success && res.postId) {
        publishedSocialPosts.push({
          platform: 'facebook',
          brand: 'TravelCab',
          postId: res.postId,
          permalink: res.permalink,
        });
      }
    }

    if (targets.igTravelCabFeed) {
      const cardUrl = resolveCardUrl('feed', 'TravelCab');
      const res = await publishInstagramMedia('TravelCab', cardUrl, tcCaption, 'FEED');
      results.igTravelCabFeed = {
        ok: res.success,
        postId: res.postId,
        url: res.permalink,
        error: res.error,
        publishedAt: Date.now(),
      };
      if (res.success && res.postId) {
        publishedSocialPosts.push({
          platform: 'instagram',
          brand: 'TravelCab',
          postId: res.postId,
          permalink: res.permalink,
        });
      }
    }

    if (targets.igTravelCabStory) {
      const storyUrl = resolveCardUrl('story', 'TravelCab');
      const res = await publishInstagramMedia('TravelCab', storyUrl, '', 'STORIES');
      results.igTravelCabStory = {
        ok: res.success,
        postId: res.postId,
        url: res.permalink,
        error: res.error,
        publishedAt: Date.now(),
      };
    }

    // 4. Sincronización automática con Travis IA (Base de Conocimiento + Reglas de Comentarios)
    if (targets.syncTravis) {
      try {
        const syncRes = await syncPublishedDraftToTravis(
          draft,
          publishedSocialPosts,
          blogFullUrl,
          token
        );
        results.syncTravis = {
          ok: true,
          postId: syncRes.knowledgeEntryId,
          url: '/crm/travis',
          publishedAt: Date.now(),
        };
      } catch (err: any) {
        results.syncTravis = {
          ok: false,
          error: err?.message || 'Error sincronizando con Travis',
          publishedAt: Date.now(),
        };
      }
    }

    // 5. Puente WhatsApp para Canal de Novedades & Estados
    if (targets.whatsappBridge) {
      const config = await getContentStudioConfig(token);
      const bridgePhone =
        (body.whatsappBridgePhone as string) ||
        config.whatsappBridgePhone ||
        process.env.CONTENT_WHATSAPP_BRIDGE_PHONE ||
        '';

      if (!bridgePhone.trim()) {
        results.whatsappBridge = {
          ok: false,
          error: 'No hay número configurado para el Puente WhatsApp (configuralo en Ajustes).',
          publishedAt: Date.now(),
        };
      } else {
        const bridgeBrand = draft.brand === 'TravelCab' ? 'TravelCab' : 'TravelApp';
        const storyUrl = resolveCardUrl('story', bridgeBrand);
        const channelCaption = `${draft.social.whatsappChannelText}\n\n📖 Nota completa: ${blogFullUrl}`;

        const imgRes = await sendWhatsAppImageMessage(bridgePhone, storyUrl, channelCaption);
        if (imgRes.success) {
          results.whatsappBridge = { ok: true, publishedAt: Date.now() };
        } else {
          // Fallback to text message if image URL couldn't be fetched by Meta (e.g. localhost)
          const txtRes = await sendWhatsAppTextMessage(
            bridgePhone,
            `📢 *LISTO PARA CANAL DE NOVEDADES Y ESTADOS:*\n\n${channelCaption}\n\n🖼️ Placa 9:16: ${storyUrl}`,
            { previewUrl: true }
          );
          results.whatsappBridge = {
            ok: txtRes.success,
            error: txtRes.success ? undefined : imgRes.error || txtRes.error,
            publishedAt: Date.now(),
          };
        }
      }
    }

    const updatedDraft = await updateContentDraft(
      draft.id,
      {
        publishTargets: targets,
        renderedCards: uploadedCardUrls,
        publishedResults: { ...(draft.publishedResults || {}), ...results },
        status: 'published',
        publishedAt: now,
      },
      token
    );

    return NextResponse.json({
      success: true,
      draft: updatedDraft,
      results,
      blogUrl: blogFullUrl,
    });
  } catch (err: any) {
    console.error('[ContentStudio Publish POST] Error:', err);
    return NextResponse.json(
      { error: err?.message || 'Error ejecutando publicación.' },
      { status: 500 }
    );
  }
}
