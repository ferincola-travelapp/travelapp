import type { Metadata } from 'next';
import BlogPostClient from './BlogPostClient';

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const cleanTitle = slug.replace(/-/g, ' ');
  return {
    title: `${cleanTitle} | Blog TravelApp`,
    description: 'Leé la nota completa en el Blog Oficial de TravelApp y consultá opciones con Travis.',
  };
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <BlogPostClient slug={slug} />;
}
