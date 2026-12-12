import type { Metadata } from 'next';
import BlogListClient from './BlogListClient';

export const metadata: Metadata = {
  title: 'Blog de Viajes, Promos y Novedades | TravelApp',
  description:
    'Guías de destinos, promociones exclusivas en cuotas, noticias viajeras y consejos de movilidad con TravelApp y TravelCab.',
};

export default function BlogPage() {
  return <BlogListClient />;
}
