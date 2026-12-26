import {
  DEFAULT_BASE_URL,
  DEFAULT_OG_IMAGE,
  INDEX_ROBOTS,
  PUBLIC_SITEMAP_ENTRIES,
  normalizePathname,
  resolveRouteSEO,
  type SEOMeta,
} from '../src/lib/seoConfig.ts';

export const SEO_SSR_START = '<!--seo-ssr-start-->';
export const SEO_SSR_END = '<!--seo-ssr-end-->';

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

function removeMetaTag(
  html: string,
  attrName: 'name' | 'property',
  attrValue: string,
): string {
  const pattern = new RegExp(
    `\\s*<meta\\b[^>]*\\b${attrName}="${attrValue.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*\\/?>`,
    'i',
  );
  return html.replace(pattern, '');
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

export function buildRouteFallbackHtml(pathname: string): string {
  const normalized = normalizePathname(pathname);

  switch (normalized) {
    case '/':
      return [
        '<div style="min-height:100vh;background:#050A07;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif">',
        '  <header style="max-width:72rem;margin:0 auto;padding:1.25rem 1.5rem;display:flex;align-items:center;justify-content:space-between">',
        '    <a href="/" style="color:#ffffff;font-weight:700;text-decoration:none;letter-spacing:0.12em">KINDO UMS</a>',
        '    <nav aria-label="Navigasi utama Kindo" style="display:flex;gap:1.25rem;flex-wrap:wrap">',
        '      <a href="/panduan" style="color:#e2e8f0;text-decoration:none">Buku Panduan</a>',
        '      <a href="/auth/login" style="color:#e2e8f0;text-decoration:none">Masuk</a>',
        '      <a href="/auth/register" style="color:#bef264;font-weight:700;text-decoration:none">Daftar Gratis</a>',
        '    </nav>',
        '  </header>',
        '  <main id="landing-main" style="max-width:64rem;margin:0 auto;padding:3rem 1.5rem 4rem">',
        '    <section id="beranda" aria-label="Beranda Kindo UMS">',
        '      <p style="color:#d9f99d;font-weight:600;margin-bottom:0.75rem">Kindo UMS • Skrining KPSP &amp; Bantuan AI</p>',
        '      <h1 style="font-size:clamp(2rem,5vw,3.5rem);line-height:1.15;margin:0 0 1.25rem;color:#ffffff">Kesehatan yang tumbuh bersama anak Anda.</h1>',
        '      <p style="color:#cbd5e1;font-size:1.125rem;line-height:1.7;max-width:44rem;margin:0 0 1.5rem">Kindo UMS adalah platform pemantauan tumbuh kembang anak usia 0–72 bulan berbasis KPSP dari Universitas Muhammadiyah Surakarta (UMS), dilengkapi analisis AI dan konsultasi tenaga kesehatan gratis.</p>',
        '      <p><a href="/auth/register" style="color:#050A07;background:#bef264;padding:0.75rem 1.5rem;border-radius:9999px;font-weight:700;text-decoration:none;display:inline-block">Mulai Evaluasi Gratis</a></p>',
        '    </section>',
        '    <section id="fitur" aria-label="Fitur Kindo UMS" style="margin-top:3rem">',
        '      <h2 style="color:#ffffff">Fitur Utama Kindo UMS</h2>',
        '      <ul>',
        '        <li><strong>Kuisioner Akurat (KPSP):</strong> Pertanyaan disesuaikan dengan rentang usia spesifik dari 0 bulan hingga 6 tahun untuk deteksi dini penyimpangan perkembangan.</li>',
        '        <li><strong>Analisis Cerdas AI:</strong> Ringkasan hasil skrining dan panduan stimulasi harian yang terarah bagi orang tua.</li>',
        '        <li><strong>Konsultasi Nakes:</strong> Terhubung dengan bidan dan dokter terverifikasi serta pencarian Puskesmas terdekat.</li>',
        '      </ul>',
        '    </section>',
        '    <section id="cara-kerja" aria-label="Cara Kerja Kindo UMS" style="margin-top:2.5rem">',
        '      <h2 style="color:#ffffff">Proses yang Mudah, Aman &amp; Cepat</h2>',
        '      <ol>',
        '        <li>Buat Profil Anak — isi jenis kelamin dan tanggal lahir anak.</li>',
        '        <li>Jawab Kuisioner KPSP — sesuai kelompok usia anak.</li>',
        '        <li>Dapatkan Laporan — evaluasi perkembangan dan rekomendasi stimulasi AI.</li>',
        '        <li>Tindakan Medis — konsultasi virtual dengan tenaga kesehatan tersertifikasi.</li>',
        '      </ol>',
        '    </section>',
        '    <section id="tim-kami" aria-label="Tim Pengembang Kindo UMS" style="margin-top:2.5rem">',
        '      <h2 style="color:#ffffff">Tim Pengembang Kindo UMS</h2>',
        '      <p>Dikembangkan oleh mahasiswa lintas disiplin <a href="https://www.ums.ac.id/" rel="noopener noreferrer" style="color:#d9f99d">Universitas Muhammadiyah Surakarta (UMS)</a> untuk mendukung deteksi dini tumbuh kembang anak Indonesia: Asrofi Noor Masithoh, Putri Azzahra Namora, Reja Arrafi, Airlangga Pradana Prakusa, Shafwan Aulia Rahman, dan Alfin Andhika Mardanni.</p>',
        '    </section>',
        '  </main>',
        '  <footer style="max-width:64rem;margin:0 auto;padding:2rem 1.5rem;border-top:1px solid rgba(255,255,255,0.12);color:#cbd5e1">',
        '    <p>Didukung oleh <a href="https://www.ums.ac.id/" rel="noopener noreferrer" style="color:#d9f99d">Universitas Muhammadiyah Surakarta (UMS)</a>.</p>',
        '    <nav aria-label="Tautan footer" style="display:flex;gap:1rem;flex-wrap:wrap">',
        '      <a href="/panduan" style="color:#e2e8f0">Buku Panduan</a>',
        '      <a href="/auth/login" style="color:#e2e8f0">Masuk</a>',
        '      <a href="/auth/register" style="color:#e2e8f0">Daftar Akun</a>',
        '      <a href="/privacy-policy" style="color:#e2e8f0">Kebijakan Privasi</a>',
        '      <a href="/terms-of-service" style="color:#e2e8f0">Syarat dan Ketentuan</a>',
        '    </nav>',
        '  </footer>',
        '</div>',
      ].join('\n');

    case '/panduan':
      return [
        '<div style="min-height:100vh;background:#f8fafc;color:#0f172a;font-family:system-ui,-apple-system,sans-serif">',
        '  <main style="max-width:56rem;margin:0 auto;padding:2.5rem 1.5rem">',
        '    <nav aria-label="Breadcrumb"><a href="/">Beranda</a> / <span>Buku Panduan</span></nav>',
        '    <h1>Buku Panduan KINDO UMS</h1>',
        '    <p>Panduan lengkap penggunaan Kindo UMS dari Universitas Muhammadiyah Surakarta (UMS): pendaftaran akun orang tua dan tenaga kesehatan, profil anak, pencatatan pertumbuhan WHO Z-Score, skrining KPSP usia 3–72 bulan, laporan PDF, konsultasi nakes, dan pencarian puskesmas.</p>',
        '    <ul>',
        '      <li><a href="/panduan#mengenal-kindo">Mengenal KINDO UMS</a></li>',
        '      <li><a href="/panduan#akun-dan-pengaturan">Akun dan Pengaturan</a></li>',
        '      <li><a href="/panduan#profil-dan-pertumbuhan">Profil Anak dan Pertumbuhan</a></li>',
        '      <li><a href="/panduan#skrining-kpsp">Skrining KPSP</a></li>',
        '      <li><a href="/panduan#konsultasi-dan-puskesmas">Konsultasi Nakes dan Puskesmas</a></li>',
        '    </ul>',
        '    <p><a href="/">Kembali ke Beranda Kindo UMS</a> | <a href="/auth/register">Daftar Gratis</a></p>',
        '  </main>',
        '</div>',
      ].join('\n');

    case '/auth/login':
      return [
        '<div style="min-height:100vh;background:#050A07;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif">',
        '  <main style="max-width:40rem;margin:0 auto;padding:3rem 1.5rem">',
        '    <nav aria-label="Breadcrumb"><a href="/" style="color:#d9f99d">Beranda</a> / <span>Masuk</span></nav>',
        '    <h1>Masuk ke Kindo UMS</h1>',
        '    <p>Masuk ke akun Kindo UMS (Universitas Muhammadiyah Surakarta) untuk melanjutkan pemantauan tumbuh kembang anak berbasis KPSP, analisis AI, dan konsultasi tenaga kesehatan.</p>',
        '    <p><a href="/auth/register" style="color:#d9f99d">Belum punya akun? Daftar gratis</a> | <a href="/panduan" style="color:#e2e8f0">Buku Panduan</a></p>',
        '  </main>',
        '</div>',
      ].join('\n');

    case '/auth/register':
      return [
        '<div style="min-height:100vh;background:#050A07;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif">',
        '  <main style="max-width:40rem;margin:0 auto;padding:3rem 1.5rem">',
        '    <nav aria-label="Breadcrumb"><a href="/" style="color:#d9f99d">Beranda</a> / <span>Daftar Akun</span></nav>',
        '    <h1>Daftar Akun Gratis Kindo UMS</h1>',
        '    <p>Buat akun Kindo UMS dari Universitas Muhammadiyah Surakarta untuk orang tua atau tenaga kesehatan dan mulai pantau tumbuh kembang anak usia 0–72 bulan dengan skrining KPSP.</p>',
        '    <p><a href="/auth/login" style="color:#d9f99d">Sudah punya akun? Masuk</a> | <a href="/panduan" style="color:#e2e8f0">Buku Panduan</a></p>',
        '  </main>',
        '</div>',
      ].join('\n');

    case '/privacy-policy':
      return [
        '<div style="min-height:100vh;background:#f8fafc;color:#0f172a;font-family:system-ui,-apple-system,sans-serif">',
        '  <main style="max-width:56rem;margin:0 auto;padding:2.5rem 1.5rem">',
        '    <nav aria-label="Breadcrumb"><a href="/">Beranda</a> / <span>Kebijakan Privasi</span></nav>',
        '    <h1>Kebijakan Privasi Kindo UMS</h1>',
        '    <p>Kebijakan perlindungan data pribadi pengguna dan catatan tumbuh kembang anak di platform Kindo UMS, dikembangkan oleh tim mahasiswa Universitas Muhammadiyah Surakarta (UMS).</p>',
        '    <p><a href="/">Beranda Kindo UMS</a> | <a href="/terms-of-service">Syarat dan Ketentuan</a></p>',
        '  </main>',
        '</div>',
      ].join('\n');

    case '/terms-of-service':
      return [
        '<div style="min-height:100vh;background:#f8fafc;color:#0f172a;font-family:system-ui,-apple-system,sans-serif">',
        '  <main style="max-width:56rem;margin:0 auto;padding:2.5rem 1.5rem">',
        '    <nav aria-label="Breadcrumb"><a href="/">Beranda</a> / <span>Syarat dan Ketentuan</span></nav>',
        '    <h1>Syarat dan Ketentuan Layanan Kindo UMS</h1>',
        '    <p>Ketentuan penggunaan layanan skrining mandiri digital KPSP, analisis edukasi AI, dan telekonsultasi tenaga kesehatan pada platform Kindo UMS dari Universitas Muhammadiyah Surakarta.</p>',
        '    <p><a href="/">Beranda Kindo UMS</a> | <a href="/privacy-policy">Kebijakan Privasi</a></p>',
        '  </main>',
        '</div>',
      ].join('\n');

    default:
      return '';
  }
}

function replaceRootFallback(html: string, fallbackHtml: string): string {
  const ssrPayload = `${SEO_SSR_START}${fallbackHtml}${SEO_SSR_END}`;
  const markerPattern = new RegExp(
    `${SEO_SSR_START}[\\s\\S]*?${SEO_SSR_END}`,
    'i',
  );
  if (markerPattern.test(html)) {
    return html.replace(markerPattern, () => ssrPayload);
  }
  const emptyRootPattern = /<div\b[^>]*\bid="root"[^>]*>\s*<\/div>/i;
  if (emptyRootPattern.test(html)) {
    return html.replace(emptyRootPattern, () => `<div id="root">${ssrPayload}</div>`);
  }
  return html;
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
  const ogImageType = meta.ogImageType ?? (ogImage.endsWith('.webp') ? 'image/webp' : undefined);
  const ogLocale = meta.ogLocale ?? 'id_ID';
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
  if (ogImageType) {
    html = replaceMetaTag(html, 'property', 'og:image:type', ogImageType);
  }
  if (meta.ogImageAlt) {
    html = replaceMetaTag(html, 'property', 'og:image:alt', meta.ogImageAlt);
  }
  html = replaceMetaTag(html, 'property', 'og:locale', ogLocale);
  if (meta.canonical) {
    html = replaceMetaTag(html, 'property', 'og:url', meta.canonical);
  } else {
    html = removeMetaTag(html, 'property', 'og:url');
  }

  html = replaceMetaTag(html, 'name', 'twitter:title', ogTitle);
  html = replaceMetaTag(html, 'name', 'twitter:description', ogDescription);
  html = replaceMetaTag(html, 'name', 'twitter:image', ogImage);
  if (meta.ogImageAlt) {
    html = replaceMetaTag(html, 'name', 'twitter:image:alt', meta.ogImageAlt);
  }
  if (meta.canonical) {
    html = replaceMetaTag(html, 'name', 'twitter:url', meta.canonical);
  } else {
    html = removeMetaTag(html, 'name', 'twitter:url');
  }

  html = replaceJsonLdScript(html, meta.jsonLd);
  html = replaceRootFallback(
    html,
    robots.startsWith('noindex') ? '' : buildRouteFallbackHtml(pathname),
  );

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
        `      <image:loc>${escapeHtmlText(entry.image.loc)}</image:loc>`,
        `      <image:caption>${escapeHtmlText(entry.image.caption)}</image:caption>`,
        `      <image:title>${escapeHtmlText(entry.image.title)}</image:title>`,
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
  let hostname = 'kindo.fun';
  try {
    hostname = new URL(base).hostname;
  } catch {
    hostname = 'kindo.fun';
  }
  return [
    `# Robots.txt untuk Kindo (${hostname})`,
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
