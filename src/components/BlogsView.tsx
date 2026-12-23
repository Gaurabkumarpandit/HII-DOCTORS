import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Info,
  Search,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  SEO_BLOG_AUDIENCES,
  SEO_BLOG_CATEGORIES,
  SEO_BLOG_POSTS,
  type SeoBlogAudience,
  type SeoBlogCategory,
  type SeoBlogPost,
} from '../data/seoBlogCatalog';
import type { AppView } from '../types';
import {
  applyDocumentSeo,
  buildArticleJsonLd,
  buildBlogHubJsonLd,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  countBlogsByCategory,
  filterSeoBlogs,
  findBlogBySlug,
  formatReadableDate,
  getRelatedBlogs,
  paginateSeoBlogs,
  sortBlogsByDateDesc,
} from '../utils/seoBlogs';

interface BlogsViewProps {
  selectedBlogSlug: string | null;
  onSelectBlogSlug: (slug: string | null) => void;
  onNavigate: (view: AppView) => void;
}

const PAGE_SIZE = 12;

export function BlogsView({ selectedBlogSlug, onSelectBlogSlug, onNavigate }: BlogsViewProps) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<SeoBlogCategory | 'All'>('All');
  const [audience, setAudience] = useState<SeoBlogAudience | 'All'>('All');
  const [page, setPage] = useState(1);
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const sortedPosts = useMemo(() => sortBlogsByDateDesc(SEO_BLOG_POSTS), []);
  const categoryCounts = useMemo(() => countBlogsByCategory(sortedPosts), [sortedPosts]);
  const selectedBlog = useMemo(
    () => findBlogBySlug(SEO_BLOG_POSTS, selectedBlogSlug),
    [selectedBlogSlug]
  );

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const origin = window.location.origin;
    const basePath = `${origin}${window.location.pathname}`;
    if (selectedBlog) {
      const articleUrl = `${basePath}?blog=${encodeURIComponent(selectedBlog.slug)}`;
      applyDocumentSeo({
        title: `${selectedBlog.title} | HIIDOCTORS`,
        description: selectedBlog.metaDescription,
        canonicalUrl: articleUrl,
        ogType: 'article',
        keywords: [selectedBlog.primaryKeyword, ...selectedBlog.secondaryKeywords].join(', '),
        jsonLdObjects: [
          buildArticleJsonLd(selectedBlog, articleUrl),
          buildFaqJsonLd(selectedBlog),
          buildBreadcrumbJsonLd(origin, selectedBlog),
        ],
      });
    } else {
      applyDocumentSeo({
        title: 'Healthcare Blogs & Career Guides | HIIDOCTORS',
        description:
          'Explore 320 SEO-optimized healthcare blogs on medical networking, physician careers, hospital management, residency, cardiology, oncology, and health literacy.',
        canonicalUrl: `${basePath}?view=blogs`,
        ogType: 'website',
        keywords:
          'healthcare blogs, doctor networking tips, medical careers, hospital management guides, healthcare SEO',
        jsonLdObjects: [
          buildBlogHubJsonLd(SEO_BLOG_POSTS, origin),
          buildBreadcrumbJsonLd(origin),
        ],
      });
    }
  }, [selectedBlog]);

  const filteredPosts = useMemo(
    () => filterSeoBlogs(sortedPosts, { query, category, audience }),
    [sortedPosts, query, category, audience]
  );

  const paginated = useMemo(
    () => paginateSeoBlogs(filteredPosts, page, PAGE_SIZE),
    [filteredPosts, page]
  );

  // Page range helper (shows max 5 buttons around active page)
  const pageNumbers = useMemo(() => {
    const out: number[] = [];
    const start = Math.max(1, paginated.page - 2);
    const end = Math.min(paginated.totalPages, start + 4);
    const adjustedStart = Math.max(1, end - 4);
    for (let i = adjustedStart; i <= end; i += 1) {
      out.push(i);
    }
    return out;
  }, [paginated.page, paginated.totalPages]);

  const handleResetFilters = () => {
    setQuery('');
    setCategory('All');
    setAudience('All');
    setPage(1);
  };

  const handleSelectCategory = (next: SeoBlogCategory | 'All') => {
    setCategory(next);
    setPage(1);
  };

  const handleCopyLink = async (post: SeoBlogPost) => {
    const shareUrl = `${window.location.origin}${window.location.pathname}?blog=${encodeURIComponent(
      post.slug
    )}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedSlug(post.slug);
      if (copyTimerRef.current !== null) window.clearTimeout(copyTimerRef.current);
      copyTimerRef.current = window.setTimeout(
        () => setCopiedSlug((curr) => (curr === post.slug ? null : curr)),
        2400
      );
    } catch {
      setCopiedSlug(null);
    }
  };

  if (selectedBlog) {
    const related = getRelatedBlogs(sortedPosts, selectedBlog, 4);
    const isCopied = copiedSlug === selectedBlog.slug;

    return (
      <main className="max-w-[1200px] mx-auto px-3.5 sm:px-6 py-5 sm:py-8">
        <div className="mb-4 sm:mb-6 flex flex-wrap items-center justify-between gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={() => onSelectBlogSlug(null)}
            className="inline-flex items-center gap-2 min-h-[40px] text-sm font-medium text-[#0B5ED7] hover:text-[#084298] cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7] rounded"
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            <span>All {SEO_BLOG_POSTS.length} articles</span>
          </button>

          <button
            type="button"
            onClick={() => handleCopyLink(selectedBlog)}
            className="inline-flex items-center gap-2 min-h-[40px] px-3.5 py-2 rounded-lg border border-[#DCE4EE] bg-white text-sm font-medium text-[#334155] hover:border-[#0B5ED7] hover:text-[#0B5ED7] transition-colors cursor-pointer"
          >
            {isCopied ? <Check className="w-4 h-4 text-[#0F766E]" /> : <Copy className="w-4 h-4" />}
            {isCopied ? 'Link copied' : 'Copy link'}
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start">
          {/* Primary Article Column */}
          <article className="lg:col-span-8 bg-white border border-[#DCE4EE] rounded-xl p-4 sm:p-8 lg:p-10">
            <nav
              aria-label="Breadcrumb"
              className="text-xs text-[#64748B] mb-4 flex flex-wrap items-center gap-1.5"
            >
              <button
                type="button"
                onClick={() => onSelectBlogSlug(null)}
                className="hover:text-[#0B5ED7] cursor-pointer"
              >
                Blogs
              </button>
              <span aria-hidden="true">/</span>
              <button
                type="button"
                onClick={() => {
                  setCategory(selectedBlog.category);
                  setPage(1);
                  onSelectBlogSlug(null);
                }}
                className="hover:text-[#0B5ED7] cursor-pointer"
              >
                {selectedBlog.category}
              </button>
            </nav>

            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0F172A] leading-tight">
              {selectedBlog.title}
            </h1>

            <p className="mt-3 text-xs sm:text-sm text-[#64748B] flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums">
              <span className="font-medium text-[#0B5ED7]">{selectedBlog.category}</span>
              <span aria-hidden="true">·</span>
              <span>{formatReadableDate(selectedBlog.publishedDate)}</span>
              <span aria-hidden="true">·</span>
              <span>{selectedBlog.readTimeMinutes} min read</span>
              <span aria-hidden="true">·</span>
              <span>{selectedBlog.targetAudience}</span>
            </p>

            <p className="mt-2 text-xs text-[#64748B]">
              By <span className="text-[#334155] font-medium">{selectedBlog.author}</span>
              <span aria-hidden="true"> · </span>
              Topic focus:{' '}
              <span className="text-[#334155] font-medium">{selectedBlog.primaryKeyword}</span>
            </p>

            <div className="mt-6 rounded-xl bg-[#F4F7FB] border border-[#DCE4EE] px-4 py-3.5 flex items-start gap-3">
              <Info className="w-4 h-4 text-[#0B5ED7] shrink-0 mt-0.5" />
              <p className="text-xs leading-relaxed text-[#475569]">
                Editorial notice: Published in the HIIDOCTORS Blogs library for informational and
                educational reading. This article is not medical advice.
              </p>
            </div>

            {/* Mobile collapsible Table of Contents above intro */}
            <details className="lg:hidden mt-4 rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] px-3.5 py-2.5 text-sm">
              <summary className="font-semibold text-[#0F172A] cursor-pointer select-none">
                In this article ({selectedBlog.sections.length + 1} sections)
              </summary>
              <ol className="mt-2.5 space-y-2 text-[#334155] border-t border-[#E5ECF4] pt-2.5">
                {selectedBlog.sections.map((section, idx) => (
                  <li key={section.heading}>
                    <a
                      href={`#section-${idx + 1}`}
                      className="block leading-snug hover:text-[#0B5ED7] transition-colors"
                    >
                      {idx + 1}. {section.heading}
                    </a>
                  </li>
                ))}
                <li>
                  <a
                    href="#article-faq"
                    className="block leading-snug hover:text-[#0B5ED7] transition-colors"
                  >
                    {selectedBlog.sections.length + 1}. Frequently Asked Questions
                  </a>
                </li>
              </ol>
            </details>

            <p className="mt-5 sm:mt-6 text-[15px] sm:text-base leading-[1.7] text-[#1E293B]">{selectedBlog.intro}</p>

            {selectedBlog.sections.map((section, idx) => (
              <section key={section.heading} id={`section-${idx + 1}`} className="mt-7 sm:mt-8 scroll-mt-24">
                <h2 className="font-display text-lg sm:text-xl font-bold text-[#0F172A] tracking-tight">
                  {section.heading}
                </h2>
                <p className="mt-2.5 sm:mt-3 text-[15px] leading-[1.7] text-[#334155]">{section.body}</p>
                <ul className="mt-3.5 sm:mt-4 space-y-2 text-[14.5px] leading-[1.65] text-[#334155] list-disc pl-5">
                  {section.keyPoints.map((point) => (
                    <li key={point}>{point}</li>
                  ))}
                </ul>
              </section>
            ))}

            <section id="article-faq" className="mt-10 pt-8 border-t border-[#DCE4EE] scroll-mt-24">
              <h2 className="font-display text-xl font-bold text-[#0F172A] tracking-tight">
                Frequently Asked Questions
              </h2>
              <div className="mt-4 divide-y divide-[#E5ECF4]">
                {selectedBlog.faqs.map((faq) => (
                  <div key={faq.question} className="py-4 first:pt-2 last:pb-0">
                    <h3 className="text-sm font-semibold text-[#0F172A]">{faq.question}</h3>
                    <p className="mt-1.5 text-sm leading-relaxed text-[#475569]">{faq.answer}</p>
                  </div>
                ))}
              </div>
            </section>

            <section className="mt-8 pt-6 border-t border-[#DCE4EE]">
              <h2 className="font-display text-lg font-bold text-[#0F172A]">Key Takeaway</h2>
              <p className="mt-2 text-[14.5px] leading-relaxed text-[#334155]">
                {selectedBlog.conclusion}
              </p>

              <p className="mt-4 text-xs text-[#64748B]">
                Related topics:{' '}
                <span className="text-[#475569]">
                  {[selectedBlog.primaryKeyword, ...selectedBlog.secondaryKeywords].join(', ')}
                </span>
              </p>

              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate(selectedBlog.ctaView)}
                  className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] transition-colors cursor-pointer"
                >
                  {selectedBlog.ctaLabel}
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onSelectBlogSlug(null)}
                  className="px-4 py-2.5 rounded-lg border border-[#DCE4EE] bg-white text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] transition-colors cursor-pointer"
                >
                  Browse more articles
                </button>
              </div>
            </section>
          </article>

          {/* Sidebar: Table of Contents & Keyword Context */}
          <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
            <div className="hidden lg:block bg-white border border-[#DCE4EE] rounded-xl p-5">
              <h2 className="text-xs font-semibold text-[#64748B] mb-3">
                In this article
              </h2>
              <ol className="space-y-2 text-sm text-[#334155]">
                {selectedBlog.sections.map((section, idx) => (
                  <li key={section.heading}>
                    <a
                      href={`#section-${idx + 1}`}
                      className="block leading-snug hover:text-[#0B5ED7] transition-colors"
                    >
                      {idx + 1}. {section.heading}
                    </a>
                  </li>
                ))}
                <li>
                  <a
                    href="#article-faq"
                    className="block leading-snug hover:text-[#0B5ED7] transition-colors"
                  >
                    {selectedBlog.sections.length + 1}. Frequently Asked Questions
                  </a>
                </li>
              </ol>
            </div>

            <div className="bg-white border border-[#DCE4EE] rounded-xl p-5">
              <h2 className="text-xs font-semibold text-[#64748B] mb-2">
                About HIIDOCTORS Blogs
              </h2>
              <p className="text-xs leading-relaxed text-[#475569]">
                Explore{' '}
                <span className="font-semibold text-[#0F172A] tabular-nums">
                  {SEO_BLOG_POSTS.length}
                </span>{' '}
                practical guides across 10 healthcare disciplines, written for clinicians, hospital
                leaders, and health-focused readers. You can also join discussions in the{' '}
                <button
                  type="button"
                  onClick={() => onNavigate('feed')}
                  className="text-[#0B5ED7] hover:underline font-medium cursor-pointer"
                >
                  Feed
                </button>
                .
              </p>
            </div>
          </aside>
        </div>

        {/* Related Articles */}
        <section className="mt-12">
          <h2 className="font-display text-lg font-bold text-[#0F172A] mb-4">Related Guides</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            {related.map((post) => (
              <button
                key={post.id}
                type="button"
                onClick={() => onSelectBlogSlug(post.slug)}
                className="text-left bg-white border border-[#DCE4EE] rounded-xl p-5 hover:border-[#0B5ED7] transition-colors flex flex-col cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7]"
              >
                <span className="text-xs font-medium text-[#0B5ED7]">{post.category}</span>
                <h3 className="mt-1.5 text-sm font-semibold text-[#0F172A] leading-snug line-clamp-2">
                  {post.title}
                </h3>
                <p className="mt-auto pt-3 text-xs text-[#64748B] tabular-nums">
                  {formatReadableDate(post.publishedDate)} · {post.readTimeMinutes} min read
                </p>
              </button>
            ))}
          </div>
        </section>
      </main>
    );
  }

  const hasActiveFilters = Boolean(query || category !== 'All' || audience !== 'All');

  return (
    <main className="max-w-[1200px] mx-auto px-4 sm:px-6 py-5 sm:py-8">
      {/* Editorial Header */}
      <header className="mb-5 sm:mb-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-3 sm:gap-4">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0B5ED7]">
              <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
              Editorial Resource Library
            </p>
            <h1 className="mt-1.5 font-display text-2xl sm:text-4xl font-bold tracking-tight text-[#0F172A] text-balance">
              Healthcare Blogs &amp; Career Guides
            </h1>
            <p className="mt-2 text-sm sm:text-base leading-relaxed text-[#475569]">
              Explore{' '}
              <span className="font-semibold text-[#0F172A] tabular-nums">
                {SEO_BLOG_POSTS.length}
              </span>{' '}
              practical guides covering medical networking, hiring, hospital leadership, clinical
              education, and health literacy.
            </p>
          </div>
          <div className="text-xs sm:text-sm text-[#64748B] tabular-nums shrink-0">
            Showing <span className="font-semibold text-[#0F172A]">{paginated.totalItems}</span>{' '}
            {paginated.totalItems === 1 ? 'article' : 'articles'}
            <span aria-hidden="true"> · </span>
            Page {paginated.page} of {paginated.totalPages}
          </div>
        </div>
      </header>

      {/* Search & Audience Controls */}
      <section
        aria-label="Filter blog articles"
        className="bg-white border border-[#DCE4EE] rounded-xl p-3.5 sm:p-5 mb-5 sm:mb-6"
      >
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 sm:gap-3">
          <div className="md:col-span-7 relative">
            <Search className="w-4 h-4 text-[#64748B] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search titles, topics, or specialties..."
              aria-label="Search blog posts"
              className="w-full pl-10 pr-4 py-2 min-h-[42px] rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] text-base sm:text-sm text-[#0F172A] placeholder:text-[#64748B] focus:outline-none focus:bg-white focus:border-[#0B5ED7] focus:ring-2 focus:ring-[#0B5ED7]/15"
            />
          </div>
          <div className="md:col-span-3">
            <select
              value={audience}
              onChange={(e) => {
                setAudience(e.target.value as SeoBlogAudience | 'All');
                setPage(1);
              }}
              aria-label="Filter by target audience"
              className="w-full px-3.5 py-2 min-h-[42px] rounded-lg border border-[#DCE4EE] bg-[#F8FAFC] text-base sm:text-sm text-[#0F172A] focus:outline-none focus:bg-white focus:border-[#0B5ED7]"
            >
              <option value="All">All audiences</option>
              {SEO_BLOG_AUDIENCES.map((aud) => (
                <option key={aud} value={aud}>
                  {aud}
                </option>
              ))}
            </select>
          </div>
          <div className={`md:col-span-2 ${hasActiveFilters ? 'block' : 'hidden md:block'}`}>
            <button
              type="button"
              onClick={handleResetFilters}
              disabled={!hasActiveFilters}
              className="w-full min-h-[42px] px-3.5 py-2 rounded-lg border border-[#DCE4EE] bg-white text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:opacity-45 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              Reset
            </button>
          </div>
        </div>

        {/* Category Filter Tabs (wraps cleanly on desktop; scrolls with right-edge fade hint on mobile) */}
        <div
          role="tablist"
          aria-label="Blog categories"
          className="mt-3 sm:mt-4 pt-3 border-t border-[#E5ECF4] flex items-center gap-x-4 sm:gap-x-5 gap-y-2 overflow-x-auto md:flex-wrap md:overflow-visible pb-1 pr-6 md:pr-0 snap-x [mask-image:linear-gradient(to_right,black_calc(100%-28px),transparent)] md:[mask-image:none]"
        >
          <button
            type="button"
            role="tab"
            aria-selected={category === 'All'}
            onClick={() => handleSelectCategory('All')}
            className={`snap-start text-sm font-medium whitespace-nowrap shrink-0 pb-1.5 border-b-2 transition-colors cursor-pointer tabular-nums ${
              category === 'All'
                ? 'text-[#0B5ED7] border-[#0B5ED7]'
                : 'text-[#475569] border-transparent hover:text-[#0F172A]'
            }`}
          >
            All ({categoryCounts.All ?? 0})
          </button>
          {SEO_BLOG_CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={category === cat}
              onClick={() => handleSelectCategory(cat)}
              className={`snap-start text-sm font-medium whitespace-nowrap shrink-0 pb-1.5 border-b-2 transition-colors cursor-pointer tabular-nums ${
                category === cat
                  ? 'text-[#0B5ED7] border-[#0B5ED7]'
                  : 'text-[#475569] border-transparent hover:text-[#0F172A]'
              }`}
            >
              {cat} ({categoryCounts[cat] ?? 0})
            </button>
          ))}
        </div>
      </section>

      {/* Article Grid */}
      {paginated.items.length === 0 ? (
        <div className="bg-white border border-[#DCE4EE] rounded-xl p-10 text-center">
          <h2 className="font-display text-lg font-semibold text-[#0F172A]">
            No matching blog articles found
          </h2>
          <p className="mt-2 text-sm text-[#64748B]">
            Try another keyword, switch category, or clear your active filters.
          </p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="mt-4 px-4 py-2 rounded-lg bg-[#0B5ED7] text-white text-sm font-medium hover:bg-[#084298] cursor-pointer"
          >
            Show all {SEO_BLOG_POSTS.length} articles
          </button>
        </div>
      ) : (
        <section
          aria-label="Blog article listings"
          className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5"
        >
          {paginated.items.map((post) => (
            <article
              key={post.id}
              className="bg-white border border-[#DCE4EE] rounded-xl p-4 sm:p-5 flex flex-col hover:border-[#0B5ED7] transition-colors"
            >
              <p className="text-xs text-[#64748B] flex flex-wrap items-center gap-x-1.5 gap-y-0.5 tabular-nums">
                <span className="font-medium text-[#0B5ED7]">{post.category}</span>
                <span aria-hidden="true">·</span>
                <span>{formatReadableDate(post.publishedDate)}</span>
              </p>

              <h2 className="mt-2 font-display text-base font-bold text-[#0F172A] leading-snug">
                <button
                  type="button"
                  onClick={() => onSelectBlogSlug(post.slug)}
                  className="text-left hover:text-[#0B5ED7] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0B5ED7] rounded"
                >
                  {post.title}
                </button>
              </h2>

              <p className="mt-2 text-sm leading-relaxed text-[#475569] line-clamp-3">
                {post.metaDescription}
              </p>

              <div className="mt-auto pt-4 flex items-center justify-between gap-2 text-xs text-[#64748B]">
                <span className="truncate tabular-nums">
                  {post.targetAudience} · {post.readTimeMinutes} min read
                </span>
                <button
                  type="button"
                  onClick={() => onSelectBlogSlug(post.slug)}
                  className="inline-flex items-center gap-1 font-medium text-[#0B5ED7] hover:text-[#084298] whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Read
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </section>
      )}

      {/* Pagination Controls */}
      {paginated.totalPages > 1 && (
        <nav
          aria-label="Blog pagination"
          className="mt-8 flex flex-wrap items-center justify-center gap-2"
        >
          <button
            type="button"
            onClick={() => {
              setPage((p) => Math.max(1, p - 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            disabled={paginated.page === 1}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#DCE4EE] bg-white text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>

          {pageNumbers.map((num) => (
            <button
              key={num}
              type="button"
              onClick={() => {
                setPage(num);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              aria-current={paginated.page === num ? 'page' : undefined}
              className={`min-w-9 px-3 py-2 rounded-lg text-sm font-medium tabular-nums cursor-pointer transition-colors ${
                paginated.page === num
                  ? 'bg-[#0B5ED7] text-white'
                  : 'border border-[#DCE4EE] bg-white text-[#334155] hover:bg-[#F4F7FB]'
              }`}
            >
              {num}
            </button>
          ))}

          <button
            type="button"
            onClick={() => {
              setPage((p) => Math.min(paginated.totalPages, p + 1));
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            disabled={paginated.page === paginated.totalPages}
            className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#DCE4EE] bg-white text-sm font-medium text-[#334155] hover:bg-[#F4F7FB] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
          >
            Next
            <ChevronRight className="w-4 h-4" />
          </button>
        </nav>
      )}
    </main>
  );
}
