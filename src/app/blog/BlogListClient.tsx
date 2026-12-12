'use client';

import React, { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { collection, onSnapshot, orderBy, query, limit } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { BlogPostDocument } from '@/types/content-studio';
import { DEFAULT_BLOG_POSTS } from '@/lib/blog-defaults';
import { OtaHeader } from '@/components/ota/OtaHeader';
import { OtaFooter } from '@/components/ota/OtaFooter';
import { TravisOmnichannelWidget } from '@/components/shared/TravisOmnichannelWidget';
import {
  BookOpen,
  Calendar,
  Clock,
  ArrowRight,
  Search,
  Sparkles,
  Tag,
  MessageCircle,
} from 'lucide-react';

const CATEGORIES = [
  'Todos',
  'Promociones',
  'Destinos',
  'Consejos Viajeros',
  'Movilidad TravelCab',
  'Efemérides',
];

export default function BlogListClient() {
  const [posts, setPosts] = useState<BlogPostDocument[]>(DEFAULT_BLOG_POSTS);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeCategory, setActiveCategory] = useState('Todos');

  useEffect(() => {
    const q = query(collection(db, 'cms', 'blog', 'posts'), orderBy('publishedAt', 'desc'), limit(40));
    const unsub = onSnapshot(
      q,
      (snap) => {
        if (!snap.empty) {
          const loaded = snap.docs.map((d) => ({
            ...(d.data() as BlogPostDocument),
            slug: d.id,
          }));
          setPosts(loaded);
        }
      },
      (err) => {
        console.warn('[BlogList] Using default blog posts fallback:', err);
      }
    );
    return () => unsub();
  }, []);

  const filteredPosts = useMemo(() => {
    return posts.filter((post) => {
      const matchesCat =
        activeCategory === 'Todos' ||
        (post.category || '').toLowerCase() === activeCategory.toLowerCase();
      const q = searchTerm.trim().toLowerCase();
      const matchesSearch =
        !q ||
        post.title.toLowerCase().includes(q) ||
        post.excerpt.toLowerCase().includes(q) ||
        (post.category || '').toLowerCase().includes(q);
      return matchesCat && matchesSearch;
    });
  }, [posts, activeCategory, searchTerm]);

  const featured = filteredPosts[0];
  const rest = filteredPosts.slice(1);
  const whatsappUrl = 'https://wa.me/5493812000712?text=Hola%20Travis!%20Vengo%20del%20Blog%20de%20TravelApp%20y%20quiero%20consultar%20un%20viaje';

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 font-sans">
      <OtaHeader />

      {/* Hero Header */}
      <section className="bg-[#0A2A5B] text-white pt-14 pb-16 border-b border-blue-900">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-xs font-bold uppercase tracking-wider mb-4">
                <BookOpen className="w-3.5 h-3.5 text-[#FF5A19]" />
                <span>Blog &amp; Novedades TravelApp</span>
              </div>
              <h1 className="text-3xl sm:text-5xl font-black tracking-tight leading-tight">
                Guías, Promos y Noticias para Viajar Mejor
              </h1>
              <p className="mt-3 text-sm sm:text-base text-slate-200 font-medium leading-relaxed">
                Inspirate con destinos de Argentina y el mundo, enterate primero de nuestras salidas promocionales y organizá tus traslados con TravelCab.
              </p>
            </div>

            {/* Buscador */}
            <div className="w-full lg:w-96">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  placeholder="Buscar destinos, promos o consejos..."
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-white text-slate-900 text-sm font-medium placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#FF5A19]"
                />
              </div>
            </div>
          </div>

          {/* Filtros de Categoría */}
          <div className="mt-8 flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => {
              const active = activeCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setActiveCategory(cat)}
                  className={`px-4 py-2 rounded-full text-xs font-bold transition-all cursor-pointer ${
                    active
                      ? 'bg-[#FF5A19] text-white shadow-sm'
                      : 'bg-white/10 text-slate-200 hover:bg-white/20 hover:text-white'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-12">
        {filteredPosts.length === 0 ? (
          <div className="bg-white rounded-3xl border border-slate-200 p-12 text-center">
            <BookOpen className="w-10 h-10 text-slate-300 mx-auto mb-3" />
            <h2 className="text-lg font-bold text-slate-800">No encontramos notas con ese filtro</h2>
            <p className="text-sm text-slate-500 mt-1">
              Probá borrando la búsqueda o seleccionando &quot;Todos&quot;.
            </p>
          </div>
        ) : (
          <div className="space-y-10">
            {/* Nota Destacada */}
            {featured && (
              <Link
                href={`/blog/${featured.slug}`}
                className="group grid grid-cols-1 lg:grid-cols-12 bg-white rounded-3xl overflow-hidden border border-slate-200 shadow-xs hover:shadow-xl transition-all"
              >
                <div className="lg:col-span-6 relative min-h-[280px] sm:min-h-[360px] bg-slate-900">
                  <Image
                    src={featured.imageUrl}
                    alt={featured.title}
                    fill
                    sizes="(max-width: 1024px) 100vw, 50vw"
                    className="object-cover group-hover:scale-105 transition-transform duration-700"
                  />
                  <div className="absolute top-4 left-4 flex items-center gap-2">
                    <span className="px-3 py-1 rounded-full bg-white/95 text-[#0A2A5B] text-xs font-black uppercase shadow-xs">
                      {featured.category}
                    </span>
                    {featured.priceHighlight && (
                      <span className="px-3 py-1 rounded-full bg-[#FF5A19] text-white text-xs font-black shadow-xs">
                        {featured.priceHighlight}
                      </span>
                    )}
                  </div>
                </div>

                <div className="lg:col-span-6 p-6 sm:p-10 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center gap-4 text-xs font-semibold text-slate-400 mb-3">
                      <span className="inline-flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5" />
                        {featured.date}
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        {featured.readTime}
                      </span>
                    </div>

                    <h2 className="text-2xl sm:text-3xl font-black text-slate-900 leading-tight group-hover:text-[#0A2A5B] transition-colors">
                      {featured.title}
                    </h2>

                    <p className="mt-4 text-sm sm:text-base text-slate-600 leading-relaxed">
                      {featured.excerpt}
                    </p>
                  </div>

                  <div className="mt-8 pt-5 border-t border-slate-100 flex items-center justify-between">
                    <span className="inline-flex items-center gap-2 text-sm font-black text-[#FF5A19]">
                      <span>Leer artículo completo</span>
                      <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                    </span>
                    <span className="text-xs font-bold text-slate-400 uppercase">
                      {featured.brand}
                    </span>
                  </div>
                </div>
              </Link>
            )}

            {/* Grilla del resto */}
            {rest.length > 0 && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
                {rest.map((post) => (
                  <Link
                    key={post.slug}
                    href={`/blog/${post.slug}`}
                    className="group flex flex-col bg-white rounded-3xl overflow-hidden border border-slate-200 shadow-xs hover:shadow-lg transition-all"
                  >
                    <div className="relative h-56 bg-slate-900">
                      <Image
                        src={post.imageUrl}
                        alt={post.title}
                        fill
                        sizes="(max-width: 768px) 100vw, 33vw"
                        className="object-cover group-hover:scale-105 transition-transform duration-700"
                      />
                      <div className="absolute top-3 left-3 flex flex-wrap gap-1.5">
                        <span className="px-2.5 py-1 rounded-full bg-white/95 text-[#0A2A5B] text-[11px] font-black uppercase">
                          {post.category}
                        </span>
                        {post.priceHighlight && (
                          <span className="px-2.5 py-1 rounded-full bg-[#FF5A19] text-white text-[11px] font-black">
                            {post.priceHighlight}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="p-6 flex-1 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center gap-3 text-[11px] font-semibold text-slate-400 mb-2">
                          <span>{post.date}</span>
                          <span>·</span>
                          <span>{post.readTime}</span>
                        </div>
                        <h3 className="text-lg font-black text-slate-900 leading-snug group-hover:text-[#0A2A5B]">
                          {post.title}
                        </h3>
                        <p className="mt-2.5 text-sm text-slate-600 line-clamp-3 leading-relaxed">
                          {post.excerpt}
                        </p>
                      </div>

                      <div className="mt-5 pt-4 border-t border-slate-100 flex items-center justify-between text-xs font-black text-[#0A2A5B] group-hover:text-[#FF5A19]">
                        <span>Leer nota</span>
                        <ArrowRight className="w-4 h-4" />
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            )}

            {/* Banner CTA Travis */}
            <div className="rounded-3xl bg-gradient-to-r from-[#0A2A5B] to-blue-900 p-6 sm:p-10 text-white flex flex-col md:flex-row items-center justify-between gap-6 shadow-lg">
              <div className="flex items-center gap-4">
                <div className="w-16 h-16 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center shrink-0 overflow-hidden">
                  <Image
                    src="/assets/travis_primer_plano.png"
                    alt="Travis IA"
                    width={64}
                    height={64}
                    className="object-cover"
                  />
                </div>
                <div>
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#FF8A1E] uppercase">
                    <Sparkles className="w-3.5 h-3.5" />
                    Asesoramiento 24/7 con Travis
                  </div>
                  <h3 className="text-xl sm:text-2xl font-black mt-1">
                    ¿Viste un destino que te gustó?
                  </h3>
                  <p className="text-sm text-slate-200 mt-1">
                    Consultale ahora por salidas, financiación en cuotas o traslados TravelCab.
                  </p>
                </div>
              </div>

              <a
                href={whatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-full bg-[#FF5A19] hover:bg-orange-600 text-white text-sm font-black shadow-md transition-colors whitespace-nowrap"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Hablar con Travis por WhatsApp</span>
              </a>
            </div>
          </div>
        )}
      </main>

      <OtaFooter />
      <TravisOmnichannelWidget businessUnit="OTA" primaryColor="#0A2A5B" brandName="Travis IA" />
    </div>
  );
}
