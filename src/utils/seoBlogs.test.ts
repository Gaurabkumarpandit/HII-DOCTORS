import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { SEED_POSTS } from '../data/seedData';
import { SEO_BLOG_CATEGORIES, SEO_BLOG_POSTS } from '../data/seoBlogCatalog';
import {
  buildArticleJsonLd,
  buildBlogHubJsonLd,
  buildBreadcrumbJsonLd,
  buildFaqJsonLd,
  countBlogsByCategory,
  filterSeoBlogs,
  findBlogBySlug,
  getRelatedBlogs,
  paginateSeoBlogs,
} from './seoBlogs';

describe('SEO Blog Catalog integrity', () => {
  it('contains at least 300 unique healthcare blog posts (320 expected)', () => {
    assert.ok(SEO_BLOG_POSTS.length >= 300, `Expected >= 300 posts, got ${SEO_BLOG_POSTS.length}`);
    assert.equal(SEO_BLOG_POSTS.length, 320);
  });

  it('has strictly unique IDs, slugs, and titles across all 320 posts', () => {
    const ids = new Set(SEO_BLOG_POSTS.map((p) => p.id));
    const slugs = new Set(SEO_BLOG_POSTS.map((p) => p.slug));
    const titles = new Set(SEO_BLOG_POSTS.map((p) => p.title.toLowerCase()));
    assert.equal(ids.size, SEO_BLOG_POSTS.length);
    assert.equal(slugs.size, SEO_BLOG_POSTS.length);
    assert.equal(titles.size, SEO_BLOG_POSTS.length);
  });

  it('uses URL-safe slugs and SEO-length meta descriptions (120-160 chars)', () => {
    for (const post of SEO_BLOG_POSTS) {
      assert.match(post.slug, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, `Invalid slug: ${post.slug}`);
      assert.ok(
        post.metaDescription.length >= 120 && post.metaDescription.length <= 160,
        `Meta description out of 120-160 range (${post.metaDescription.length}) for ${post.id}: ${post.metaDescription}`
      );
      assert.ok(post.primaryKeyword.trim().length > 3);
      assert.equal(post.sections.length, 3);
      assert.equal(post.faqs.length, 3);
    }
  });

  it('distributes posts evenly across all 10 healthcare keyword clusters', () => {
    const counts = countBlogsByCategory(SEO_BLOG_POSTS);
    assert.equal(SEO_BLOG_CATEGORIES.length, 10);
    for (const cat of SEO_BLOG_CATEGORIES) {
      assert.equal(counts[cat], 32, `Expected 32 posts in ${cat}, got ${counts[cat]}`);
    }
  });

  it('stays completely isolated from user Feed seed posts', () => {
    const feedIds = new Set(SEED_POSTS.map((p) => p.postId));
    const feedContents = new Set(SEED_POSTS.map((p) => p.content.trim().toLowerCase()));
    for (const blog of SEO_BLOG_POSTS) {
      assert.equal(feedIds.has(blog.id), false);
      assert.equal(feedContents.has(blog.intro.trim().toLowerCase()), false);
    }
  });
});

describe('SEO Blog utilities & Schema.org builders', () => {
  it('filters by query, category, and target audience', () => {
    const card = filterSeoBlogs(SEO_BLOG_POSTS, { category: 'Cardiology Insights' });
    assert.equal(card.length, 32);

    const search = filterSeoBlogs(SEO_BLOG_POSTS, { query: 'fhir interoperability' });
    assert.ok(search.length >= 1);
    assert.ok(search.some((p) => p.primaryKeyword.toLowerCase().includes('fhir')));

    const leaders = filterSeoBlogs(SEO_BLOG_POSTS, {
      category: 'Hospital Management',
      audience: 'Hospital Leaders',
    });
    assert.ok(leaders.length >= 20);
  });

  it('paginates cleanly and clamps out-of-range page numbers', () => {
    const p1 = paginateSeoBlogs(SEO_BLOG_POSTS, 1, 12);
    assert.equal(p1.items.length, 12);
    assert.equal(p1.totalPages, 27);

    const last = paginateSeoBlogs(SEO_BLOG_POSTS, 999, 12);
    assert.equal(last.page, 27);
    assert.equal(last.items.length, 8);
  });

  it('finds posts by slug and builds related recommendations excluding self', () => {
    const sample = SEO_BLOG_POSTS[10];
    assert.equal(findBlogBySlug(SEO_BLOG_POSTS, sample.slug)?.id, sample.id);
    assert.equal(findBlogBySlug(SEO_BLOG_POSTS, 'non-existent-slug'), null);

    const related = getRelatedBlogs(SEO_BLOG_POSTS, sample, 4);
    assert.equal(related.length, 4);
    assert.ok(related.every((r) => r.id !== sample.id));
  });

  it('generates valid Article, FAQPage, Blog, and BreadcrumbList JSON-LD', () => {
    const sample = SEO_BLOG_POSTS[0];
    const origin = 'https://hiidoctors.example';
    const url = `${origin}/?blog=${sample.slug}`;

    const articleLd = buildArticleJsonLd(sample, url);
    assert.equal(articleLd['@type'], 'Article');
    assert.equal(articleLd.headline, sample.title);

    const faqLd = buildFaqJsonLd(sample);
    assert.equal(faqLd['@type'], 'FAQPage');
    assert.equal((faqLd.mainEntity as unknown[]).length, 3);

    const hubLd = buildBlogHubJsonLd(SEO_BLOG_POSTS, origin);
    assert.equal(hubLd['@type'], 'Blog');

    const crumbs = buildBreadcrumbJsonLd(origin, sample);
    assert.equal(crumbs['@type'], 'BreadcrumbList');
    assert.equal((crumbs.itemListElement as unknown[]).length, 3);
  });
});
