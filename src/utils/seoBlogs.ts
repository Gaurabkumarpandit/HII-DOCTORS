import type { SeoBlogAudience, SeoBlogCategory, SeoBlogPost } from '../data/seoBlogCatalog';

export interface BlogFilterParams {
  query?: string;
  category?: SeoBlogCategory | 'All';
  audience?: SeoBlogAudience | 'All';
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  pageSize: number;
  totalItems: number;
  totalPages: number;
}

export const DEFAULT_SITE_TITLE = 'HIIDOCTORS – Professional Healthcare Networking Platform';
export const DEFAULT_SITE_DESCRIPTION =
  'Connect with physicians, specialists, researchers, and healthcare organizations worldwide. Discover peer updates, hospital opportunities, and medical insights on HIIDOCTORS.';

export function filterSeoBlogs(posts: SeoBlogPost[], params: BlogFilterParams): SeoBlogPost[] {
  const q = (params.query ?? '').trim().toLowerCase();
  const category = params.category ?? 'All';
  const audience = params.audience ?? 'All';

  return posts.filter((post) => {
    if (category !== 'All' && post.category !== category) return false;
    if (audience !== 'All' && post.targetAudience !== audience) return false;
    if (!q) return true;
    const haystack = [
      post.title,
      post.primaryKeyword,
      post.category,
      post.metaDescription,
      post.targetAudience,
      ...post.secondaryKeywords,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function sortBlogsByDateDesc(posts: SeoBlogPost[]): SeoBlogPost[] {
  return [...posts].sort((a, b) => b.publishedDate.localeCompare(a.publishedDate));
}

export function paginateSeoBlogs(
  posts: SeoBlogPost[],
  requestedPage: number,
  pageSize = 12
): PaginatedResult<SeoBlogPost> {
  const safePageSize = Math.max(1, pageSize);
  const totalItems = posts.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
  const page = Math.min(Math.max(1, requestedPage), totalPages);
  const start = (page - 1) * safePageSize;
  return {
    items: posts.slice(start, start + safePageSize),
    page,
    pageSize: safePageSize,
    totalItems,
    totalPages,
  };
}

export function findBlogBySlug(posts: SeoBlogPost[], slug: string | null | undefined): SeoBlogPost | null {
  if (!slug) return null;
  const normalized = slug.trim().toLowerCase();
  return posts.find((p) => p.slug === normalized) ?? null;
}

export function getRelatedBlogs(
  posts: SeoBlogPost[],
  current: SeoBlogPost,
  limit = 4
): SeoBlogPost[] {
  const sameCategory = posts.filter((p) => p.id !== current.id && p.category === current.category);
  const otherSameAudience = posts.filter(
    (p) =>
      p.id !== current.id &&
      p.category !== current.category &&
      p.targetAudience === current.targetAudience
  );
  return [...sameCategory, ...otherSameAudience].slice(0, limit);
}

export function countBlogsByCategory(posts: SeoBlogPost[]): Record<string, number> {
  const counts: Record<string, number> = { All: posts.length };
  for (const post of posts) {
    counts[post.category] = (counts[post.category] ?? 0) + 1;
  }
  return counts;
}

export function formatReadableDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return isoDate;
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  return dt.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function buildBlogHubJsonLd(posts: SeoBlogPost[], origin: string): Record<string, unknown> {
  const baseUrl = `${origin.replace(/\/$/, '')}/?view=blogs`;
  return {
    '@context': 'https://schema.org',
    '@type': 'Blog',
    name: 'HIIDOCTORS Healthcare SEO Blog Library',
    description:
      'Editorial library of 320 healthcare networking, medical career, hospital management, specialty education, and health literacy guides.',
    url: baseUrl,
    publisher: {
      '@type': 'Organization',
      name: 'HIIDOCTORS',
    },
    blogPost: posts.slice(0, 20).map((post) => ({
      '@type': 'BlogPosting',
      headline: post.title,
      url: `${origin.replace(/\/$/, '')}/?blog=${encodeURIComponent(post.slug)}`,
      datePublished: post.publishedDate,
      articleSection: post.category,
      keywords: [post.primaryKeyword, ...post.secondaryKeywords].join(', '),
    })),
  };
}

export function buildArticleJsonLd(post: SeoBlogPost, articleUrl: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline: post.title,
    description: post.metaDescription,
    datePublished: post.publishedDate,
    dateModified: post.publishedDate,
    articleSection: post.category,
    keywords: [post.primaryKeyword, ...post.secondaryKeywords].join(', '),
    author: {
      '@type': 'Organization',
      name: post.author,
    },
    publisher: {
      '@type': 'Organization',
      name: 'HIIDOCTORS',
    },
    mainEntityOfPage: {
      '@type': 'WebPage',
      '@id': articleUrl,
    },
  };
}

export function buildFaqJsonLd(post: SeoBlogPost): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: post.faqs.map((faq) => ({
      '@type': 'Question',
      name: faq.question,
      acceptedAnswer: {
        '@type': 'Answer',
        text: faq.answer,
      },
    })),
  };
}

export function buildBreadcrumbJsonLd(
  origin: string,
  post?: SeoBlogPost
): Record<string, unknown> {
  const cleanOrigin = origin.replace(/\/$/, '');
  const items: { '@type': string; position: number; name: string; item: string }[] = [
    { '@type': 'ListItem', position: 1, name: 'Home', item: `${cleanOrigin}/` },
    { '@type': 'ListItem', position: 2, name: 'Blogs', item: `${cleanOrigin}/?view=blogs` },
  ];
  if (post) {
    items.push({
      '@type': 'ListItem',
      position: 3,
      name: post.title,
      item: `${cleanOrigin}/?blog=${encodeURIComponent(post.slug)}`,
    });
  }
  return {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: items,
  };
}

const DYNAMIC_SCHEMA_ATTR = 'data-hiidoctors-dynamic-ld';

function upsertMetaTag(attr: 'name' | 'property', key: string, content: string): void {
  let el = document.head.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertCanonical(url: string): void {
  let link = document.head.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

export function applyDocumentSeo(options: {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType?: 'website' | 'article';
  keywords?: string;
  jsonLdObjects?: Record<string, unknown>[];
}): void {
  if (typeof document === 'undefined') return;
  document.title = options.title;
  upsertMetaTag('name', 'description', options.description);
  upsertMetaTag('property', 'og:title', options.title);
  upsertMetaTag('property', 'og:description', options.description);
  upsertMetaTag('property', 'og:type', options.ogType ?? 'website');
  upsertMetaTag('property', 'og:url', options.canonicalUrl);
  upsertMetaTag('name', 'twitter:title', options.title);
  upsertMetaTag('name', 'twitter:description', options.description);
  if (options.keywords) {
    upsertMetaTag('name', 'keywords', options.keywords);
  }
  upsertCanonical(options.canonicalUrl);

  document.head.querySelectorAll(`script[${DYNAMIC_SCHEMA_ATTR}="true"]`).forEach((n) => n.remove());
  for (const obj of options.jsonLdObjects ?? []) {
    const script = document.createElement('script');
    script.type = 'application/ld+json';
    script.setAttribute(DYNAMIC_SCHEMA_ATTR, 'true');
    script.textContent = JSON.stringify(obj);
    document.head.appendChild(script);
  }
}

export function resetDefaultSeo(): void {
  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  const canonicalUrl = `${window.location.origin}${window.location.pathname}`;
  applyDocumentSeo({
    title: DEFAULT_SITE_TITLE,
    description: DEFAULT_SITE_DESCRIPTION,
    canonicalUrl,
    ogType: 'website',
    jsonLdObjects: [],
  });
}
