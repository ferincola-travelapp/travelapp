// =============================================================================
// TIPOS — ESTUDIO DE CONTENIDOS IA (FASE 1)
// TravelApp Ecosystem — Ingesta IMAP, Placas, Efemérides, Blog, Redes y Travis
// =============================================================================

export type ContentBrand = 'TravelApp' | 'TravelCab' | 'Both';

export type CardTemplateStyle = 'classic_right' | 'curve_left' | 'hero_top' | 'ephemeris';

export type TravisPose = 'presenting_left' | 'presenting_right' | 'pointing_right' | 'phone';

export interface ContentSourceEmail {
  id: string;
  messageId: string;
  subject: string;
  from: string;
  receivedAt: number;
  rawText: string;
  sourceType: 'imap' | 'google_alert' | 'manual_text' | 'manual_url' | 'manual_pdf';
  extractedLinks: string[];
  relevanceScore: number;
  relevanceReason: string;
  suggestedBrand: ContentBrand;
  category: 'Promoción' | 'Noticia' | 'Destino' | 'Movilidad' | 'Efeméride';
  keyFacts: {
    destination?: string;
    datesBadge?: string;
    departureFrom?: string;
    priceMain?: string;
    priceLabel?: string;
    installments?: string;
    secondaryRates?: string;
    amenities?: string[];
  };
  status: 'new' | 'draft_created' | 'discarded';
  draftId?: string;
  createdAt: number;
}

export interface VideoCapsuleScript {
  index: number;
  title: string;
  durationSec: number;
  hook: string;
  body: string;
  cta: string;
  visualNotes: string;
}

export interface ContentCardData {
  topBadge: string;
  headline: string;
  subheadline: string;
  amenities: string[];
  showPriceBox: boolean;
  priceMain: string;
  priceLabel: string;
  installmentsText: string;
  secondaryPriceNote: string;
  ephemerisQuote: string;
  ctaText: string;
  footerDomain: string;
  legalDisclaimer: string;
  photoUrl: string;
  accentTheme?: 'brand' | 'patria' | 'festive';
  scenePrompt?: string;
  useCustomPhoto?: boolean;
}

export interface ContentDraftPublishTargets {
  blog: boolean;
  syncTravis: boolean;
  fbTravelApp: boolean;
  igTravelAppFeed: boolean;
  igTravelAppStory: boolean;
  fbTravelCab: boolean;
  igTravelCabFeed: boolean;
  igTravelCabStory: boolean;
  whatsappBridge: boolean;
}

export interface PublishedChannelResult {
  ok: boolean;
  url?: string;
  postId?: string;
  error?: string;
  publishedAt: number;
}

export interface ContentDraft {
  id: string;
  sourceEmailId?: string;
  ephemerisId?: string;
  kind: 'commercial' | 'informative' | 'ephemeris';
  brand: ContentBrand;
  templateStyle: CardTemplateStyle;
  travisPose: TravisPose;
  cardData: ContentCardData;
  blog: {
    enabled: boolean;
    title: string;
    slug: string;
    category: string;
    readTime: string;
    excerpt: string;
    contentMarkdown: string;
    coverImageUrl: string;
    youtubeUrl?: string;
    travisPromptContext: string;
  };
  social: {
    travelappCaption: string;
    travelcabCaption: string;
    whatsappChannelText: string;
    commentKeywords: string[];
    commentPublicReply: string;
    commentPrivateDm: string;
  };
  audiovisual: {
    youtubeScript: {
      title: string;
      intro: string;
      sections: string[];
      outroCta: string;
    };
    capsules: VideoCapsuleScript[];
  };
  renderedCards?: {
    feedTravelAppUrl?: string;
    storyTravelAppUrl?: string;
    feedTravelCabUrl?: string;
    storyTravelCabUrl?: string;
    blogCoverUrl?: string;
  };
  publishTargets: ContentDraftPublishTargets;
  publishedResults?: Record<string, PublishedChannelResult>;
  status: 'draft' | 'published';
  createdAt: number;
  updatedAt: number;
  publishedAt?: number;
}

export interface BlogPostDocument {
  slug: string;
  title: string;
  category: string;
  date: string;
  publishedAt: number;
  readTime: string;
  excerpt: string;
  contentMarkdown: string;
  imageUrl: string;
  youtubeUrl?: string;
  brand: 'TravelApp' | 'TravelCab';
  priceHighlight?: string;
  ctaText?: string;
  travisPromptContext?: string;
}

export interface EphemerisItem {
  id: string;
  month: number; // 1 - 12
  day: number;   // 1 - 31
  title: string;
  category: 'Patria' | 'Turismo' | 'Comercial' | 'Regional NOA' | 'Marca';
  defaultBrand: ContentBrand;
  suggestedMode: 'institutional' | 'escapada_xl';
  accentTheme: 'patria' | 'brand' | 'festive';
  defaultPhotoUrl: string;
  description: string;
  isCustom?: boolean;
}

export interface EphemerisUpcoming extends EphemerisItem {
  daysUntil: number;
  nextDateIso: string;
}

export interface ContentStudioConfig {
  whatsappBridgePhone: string;
  autoGenerateEphemerides: boolean;
  ephemerisLeadDays: number;
  customEphemerides: EphemerisItem[];
  updatedAt: number;
}

export const DEFAULT_CONTENT_STUDIO_CONFIG: ContentStudioConfig = {
  whatsappBridgePhone: '',
  autoGenerateEphemerides: true,
  ephemerisLeadDays: 4,
  customEphemerides: [],
  updatedAt: 0,
};
