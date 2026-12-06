import {
  DEFAULT_BASE_URL,
  DEFAULT_OG_IMAGE,
  INDEX_ROBOTS,
  PUBLIC_SITEMAP_ENTRIES,
  resolveRouteSEO,
  type SEOMeta,
} from '../src/lib/seoConfig.ts';

function escapeHtmlAttr(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeHtmlText(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function serializeJsonLd(data: Record<string, unknown> | Record<string, unknown>[]): string {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

function replaceMetaTag(
  html: string,
  attrName: 'name' | 'property',
  attrValue: string,
  content: string,
): string {
  const escapedContent = escapeHtmlAttr(content);
  const pattern = new RegExp(
    `<meta\\b[^>]*\\b${attrName}="${attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*\\/?>`,
    'i',
  );
  const replacement = `<meta ${attrName}="${attrValue}" content="${escapedContent}" />`;
  if (pattern.test(html)) {
    return html.replace(pattern, () => replacement);
  }
  return html.replace('</head>', () => `    ${replacement}\n  </head>`);
}

function replaceCanonicalLink(html: string, canonical?: string): string {
  const pattern = /<link\b[^>]*\brel="canonical"[^>]*\/?>/i;
  if (!canonical) {
    return html.replace(pattern, '');
  }
  const replacement = `<link rel="canonical" href="${escapeHtmlAttr(canonical)}" />`;
  if (pattern.test(html)) {
    return html.replace(pattern, () => replacement);
  }
  return html.replace('</head>', () => `    ${replacement}\n  </head>`);
}

function replaceJsonLdScript(
  html: string,
  jsonLd?: Record<string, unknown> | Record<string, unknown>[],
): string {
  const pattern = /<script\b[^>]*\btype="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/gi;
  if (!jsonLd) {
    return html.replace(pattern, '');
  }
  const replacement = `<script id="kindo-jsonld" type="application/ld+json">${serializeJsonLd(jsonLd)}</script>`;
  if (pattern.test(html)) {
    let replaced = false;
    return html.replace(pattern, () => {
      if (replaced) return '';
      replaced = true;
      return replacement;
    });
  }
  return html.replace('</head>', () => `    ${replacement}\n  </head>`);
}

export function injectRouteSEO(
  htmlTemplate: string,
  pathname: string,
  baseUrl: string = DEFAULT_BASE_URL,
  overrideMeta?: SEOMeta,
): string {
  const meta = overrideMeta ?? resolveRouteSEO(pathname, baseUrl);
  const ogTitle = meta.ogTitle ?? meta.title;
  const ogDescription = meta.ogDescription ?? meta.description;
  const ogImage = meta.ogImage ?? DEFAULT_OG_IMAGE;
  const ogType = meta.ogType ?? 'website';
  const robots = meta.robots ?? INDEX_ROBOTS;

  let html = htmlTemplate;

  html = html.replace(
    /<title>[\s\S]*?<\/title>/i,
    () => `<title>${escapeHtmlText(meta.title)}</title>`,
  );
  html = replaceMetaTag(html, 'name', 'description', meta.description);
  html = replaceMetaTag(html, 'name', 'robots', robots);
  html = replaceCanonicalLink(html, meta.canonical);

  html = replaceMetaTag(html, 'property', 'og:type', ogType);
  html = replaceMetaTag(html, 'property', 'og:title', ogTitle);
  html = replaceMetaTag(html, 'property', 'og:description', ogDescription);
  html = replaceMetaTag(html, 'property', 'og:image', ogImage);
  if (meta.canonical) {
    html = replaceMetaTag(html, 'property', 'og:url', meta.canonical);
  }

  html = replaceMetaTag(html, 'name', 'twitter:title', ogTitle);
  html = replaceMetaTag(html, 'name', 'twitter:description', ogDescription);
  html = replaceMetaTag(html, 'name', 'twitter:image', ogImage);
  if (meta.canonical) {
    html = replaceMetaTag(html, 'name', 'twitter:url', meta.canonical);
  }

  html = replaceJsonLdScript(html, meta.jsonLd);

  return html;
}

export function buildSitemapXml(baseUrl: string = DEFAULT_BASE_URL): string {
  const base = baseUrl.replace(/\/+$/, '');
  const toUrl = (routePath: string) =>
    routePath === '/' ? `${base}/` : `${base}${routePath.startsWith('/') ? routePath : `/${routePath}`}`;

  const urls = PUBLIC_SITEMAP_ENTRIES.map((entry) => {
    const lines = [
      '  <url>',
      `    <loc>${toUrl(entry.path)}</loc>`,
      `    <lastmod>${entry.lastmod}</lastmod>`,
      `    <changefreq>${entry.changefreq}</changefreq>`,
      `    <priority>${entry.priority}</priority>`,
    ];
    if (entry.alternates) {
      for (const alt of entry.alternates) {
        lines.push(
          `    <xhtml:link rel="alternate" hreflang="${alt.hreflang}" href="${toUrl(alt.path)}"/>`,
        );
      }
    }
    if (entry.image) {
      lines.push(
        '    <image:image>',
        `      <image:loc>${entry.image.loc}</image:loc>`,
        `      <image:caption>${entry.image.caption}</image:caption>`,
        `      <image:title>${entry.image.title}</image:title>`,
        '    </image:image>',
      );
    }
    lines.push('  </url>');
    return lines.join('\n');
  });

  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"',
    '        xmlns:xhtml="http://www.w3.org/1999/xhtml"',
    '        xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">',
    ...urls,
    '</urlset>',
  ].join('\n');
}

export function buildRobotsTxt(baseUrl: string = DEFAULT_BASE_URL): string {
  const base = baseUrl.replace(/\/+$/, '');
  return [
    '# Robots.txt untuk Kindo (kindo.fun)',
    '# Platform Pemantauan Tumbuh Kembang Anak Berbasis KPSP',
    '',
    'User-agent: *',
    '# Izinkan akses halaman publik',
    'Allow: /',
    'Allow: /panduan',
    'Allow: /auth/login',
    'Allow: /auth/register',
    'Allow: /privacy-policy',
    'Allow: /terms-of-service',
    '',
    '# Blokir crawling dashboard privat & API internal (dilindungi login & noindex)',
    'Disallow: /dashboard',
    'Disallow: /onboarding',
    'Disallow: /questionnaire',
    'Disallow: /result',
    'Disallow: /admin',
    'Disallow: /nakes',
    'Disallow: /chat',
    'Disallow: /api/',
    'Disallow: /*.json$',
    '',
    '# Izinkan resource penting agar Googlebot dapat merender halaman dengan sempurna',
    'Allow: /*.js$',
    'Allow: /*.css$',
    'Allow: /*.webp$',
    'Allow: /*.png$',
    'Allow: /*.jpg$',
    'Allow: /*.jpeg$',
    'Allow: /*.svg$',
    'Allow: /sitemap.xml',
    '',
    '# Sitemap',
    `Sitemap: ${base}/sitemap.xml`,
  ].join('\n');
}
