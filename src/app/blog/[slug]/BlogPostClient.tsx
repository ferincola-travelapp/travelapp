'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { doc, onSnapshot } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { BlogPostDocument } from '@/types/content-studio';
import { DEFAULT_BLOG_POSTS } from '@/lib/blog-defaults';
import { OtaHeader } from '@/components/ota/OtaHeader';
import { OtaFooter } from '@/components/ota/OtaFooter';
import { TravisOmnichannelWidget } from '@/components/shared/TravisOmnichannelWidget';
import {
  ArrowLeft,
  Calendar,
  Clock,
  Share2,
  Check,
  MessageCircle,
  Sparkles,
  PlayCircle,
  Plane,
  Car,
} from 'lucide-react';

function parseYouTubeEmbedUrl(rawUrl?: string): string | null {
  if (!rawUrl) return null;
  try {
    const u = new URL(rawUrl.trim());
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace('/', '');
      return id ? `https://www.youtube.com/embed/${id}` : null;
    }
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v) return `https://www.youtube.com/embed/${v}`;
      if (u.pathname.startsWith('/shorts/')) {
        const id = u.pathname.split('/shorts/')[1]?.split('/')[0];
        return id ? `https://www.youtube.com/embed/${id}` : null;
      }
      if (u.pathname.startsWith('/embed/')) return rawUrl;
    }
  } catch {
    return null;
  }
  return null;
}

function renderSimpleMarkdown(md: string) {
  const lines = (md || '').split('\n');
  const elements: React.ReactNode[] = [];
  let listBuffer: string[] = [];

  const formatInline = (text: string) => {
    const parts = text.split(/(\*\*[^*]+\*\*)/g);
    return parts.map((p, idx) =>
      p.startsWith('**') && p.endsWith('**') ? (
        <strong key={idx} className="font-bold text-slate-900">
          {p.slice(2, -2)}
        </strong>
      ) : (
        <React.Fragment key={idx}>{p}</React.Fragment>
      )
    );
  };

  const flushList = (keyBase: number) => {
    if (listBuffer.length === 0) return;
    elements.push(
      <ul key={`ul-${keyBase}`} className="my-4 space-y-2 pl-5 list-disc text-slate-700">
        {listBuffer.map((item, i) => (
          <li key={i} className="leading-relaxed">
            {formatInline(item)}
          </li>
        ))}
      </ul>
    );
    listBuffer = [];
  };

  lines.forEach((rawLine, idx) => {
    const line = rawLine.trim();
    if (!line) {
      flushList(idx);
      return;
    }
    if (line.startsWith('- ') || line.startsWith('* ')) {
      listBuffer.push(line.slice(2));
      return;
    }
    flushList(idx);

    if (line.startsWith('### ')) {
      elements.push(
        <h3 key={idx} className="text-xl font-black text-[#0A2A5B] mt-7 mb-2.5">
          {line.slice(4)}
        </h3>
      );
    } else if (line.startsWith('## ')) {
      elements.push(
        <h2 key={idx} className="text-2xl font-black text-slate-900 mt-9 mb-3">
          {line.slice(3)}
        </h2>
      );
    } else if (line.startsWith('# ')) {
      elements.push(
        <h2 key={idx} className="text-2xl sm:text-3xl font-black text-slate-900 mt-8 mb-3">
          {line.slice(2)}
        </h2>
      );
    } else if (line.startsWith('> ')) {
      elements.push(
        <blockquote
          key={idx}
          className="my-5 border-l-4 border-[#FF5A19] bg-orange-50/70 px-5 py-3.5 rounded-r-xl text-slate-800 font-medium italic"
        >
          {formatInline(line.slice(2))}
        </blockquote>
      );
    } else {
      elements.push(
        <p key={idx} className="my-3.5 text-base text-slate-700 leading-relaxed">
          {formatInline(line)}
        </p>
      );
    }
  });
  flushList(lines.length + 1);
  return elements;
}

export default function BlogPostClient({ slug }: { slug: string }) {
  const defaultMatch = DEFAULT_BLOG_POSTS.find((p) => p.slug === slug) || null;
  const [post, setPost] = useState<BlogPostDocument | null>(defaultMatch);
  const [loading, setLoading] = useState(!defaultMatch);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'cms', 'blog', 'posts', slug),
      (snap) => {
        if (snap.exists()) {
          setPost({ ...(snap.data() as BlogPostDocument), slug: snap.id });
        }
        setLoading(false);
      },
      () => {
        setLoading(false);
      }
    );
    return () => unsub();
  }, [slug]);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const travisMessage =
    post?.travisPromptContext ||
    `¡Hola Travis! Leí la nota "${post?.title || ''}" en el blog de TravelApp y quiero consultar más información.`;
  const travisWhatsappUrl = `https://wa.me/5493812000712?text=${encodeURIComponent(travisMessage)}`;
  const embedUrl = parseYouTubeEmbedUrl(post?.youtubeUrl);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 font-sans">
      <OtaHeader />

      <main className="flex-1 max-w-4xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Link
          href="/blog"
          className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#0A2A5B] hover:text-[#FF5A19] mb-6"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver a todas las notas</span>
        </Link>

        {loading ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center text-sm text-slate-500">
            Cargando artículo...
          </div>
        ) : !post ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center">
            <h1 className="text-2xl font-black text-slate-900">Artículo no encontrado</h1>
            <p className="text-sm text-slate-500 mt-2">
              La nota que buscás puede haber sido movida o aún está en borrador.
            </p>
            <Link
              href="/blog"
              className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#0A2A5B] text-white text-xs font-bold"
            >
              Ir al Blog de TravelApp
            </Link>
          </div>
        ) : (
          <article className="bg-white rounded-3xl border border-slate-200 shadow-xs overflow-hidden">
            {/* Cover Image */}
            <div className="relative h-64 sm:h-96 w-full bg-slate-900">
              <Image
                src={post.imageUrl}
                alt={post.title}
                fill
                sizes="(max-width: 1024px) 100vw, 900px"
                className="object-cover"
                priority
              />
              <div className="absolute inset-0 bg-gradient-to-t from-slate-950/75 via-transparent to-transparent" />
              <div className="absolute top-5 left-5 flex flex-wrap gap-2">
                <span className="px-3.5 py-1 rounded-full bg-white/95 text-[#0A2A5B] text-xs font-black uppercase shadow-xs">
                  {post.category}
                </span>
                {post.priceHighlight && (
                  <span className="px-3.5 py-1 rounded-full bg-[#FF5A19] text-white text-xs font-black shadow-xs">
                    {post.priceHighlight}
                  </span>
                )}
              </div>
            </div>

            <div className="p-6 sm:p-10 lg:p-12">
              <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-semibold text-slate-400 mb-4">
                <div className="flex items-center gap-4">
                  <span className="inline-flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5" />
                    {post.date}
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5" />
                    {post.readTime}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition-colors cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Share2 className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Link copiado' : 'Compartir'}</span>
                </button>
              </div>

              <h1 className="text-2xl sm:text-4xl font-black text-slate-900 tracking-tight leading-tight">
                {post.title}
              </h1>

              <p className="mt-4 text-base sm:text-lg text-slate-600 font-medium leading-relaxed border-b border-slate-100 pb-6">
                {post.excerpt}
              </p>

              {/* YouTube Embed if present */}
              {embedUrl && (
                <div className="my-8">
                  <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-[#0A2A5B] mb-2.5">
                    <PlayCircle className="w-4 h-4 text-[#FF5A19]" />
                    <span>Video en nuestro Canal de YouTube</span>
                  </div>
                  <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-slate-950 shadow-md">
                    <iframe
                      src={embedUrl}
                      title={post.title}
                      className="w-full h-full"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                </div>
              )}

              {/* Body */}
              <div className="mt-6">{renderSimpleMarkdown(post.contentMarkdown)}</div>

              {/* Interactive Travis Box */}
              <div className="mt-10 rounded-3xl bg-gradient-to-br from-[#0A2A5B] to-blue-950 text-white p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-6 shadow-xl">
                <div className="w-20 h-20 rounded-2xl bg-white/10 border border-white/20 overflow-hidden shrink-0">
                  <Image
                    src="/assets/travis_primer_plano.png"
                    alt="Travis IA"
                    width={80}
                    height={80}
                    className="object-cover"
                  />
                </div>
                <div className="flex-1 text-center sm:text-left">
                  <div className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#FF8A1E]">
                    <Sparkles className="w-3.5 h-3.5" />
                    Travis · Conserje Digital TravelApp
                  </div>
                  <h3 className="text-xl font-black mt-1">
                    ¿Te gustaría hacer este viaje o consultar fechas?
                  </h3>
                  <p className="text-sm text-slate-200 mt-1">
                    Travis ya tiene cargada esta información y te asesora al instante con precios, cuotas y traslados.
                  </p>
                  <div className="mt-4 flex flex-wrap justify-center sm:justify-start gap-3">
                    <a
                      href={travisWhatsappUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#FF5A19] hover:bg-orange-600 text-white text-xs font-black transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      <span>{post.ctaText || 'Consultar con Travis por WhatsApp'}</span>
                    </a>
                    <Link
                      href="/marketplace"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors"
                    >
                      <Plane className="w-3.5 h-3.5" />
                      <span>Ver Paquetes</span>
                    </Link>
                    <Link
                      href="/landing/travelcab"
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors"
                    >
                      <Car className="w-3.5 h-3.5" />
                      <span>Pedir TravelCab</span>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </article>
        )}
      </main>

      <OtaFooter />
      <TravisOmnichannelWidget businessUnit="OTA" primaryColor="#0A2A5B" brandName="Travis IA" />
    </div>
  );
}
