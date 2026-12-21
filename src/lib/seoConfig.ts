export interface SEOMeta {
  title: string;
  description: string;
  canonical?: string;
  robots?: string;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  ogImageAlt?: string;
  ogImageType?: string;
  ogLocale?: string;
  ogType?: string;
  /** JSON-LD structured data object (Rich Results). Injected into the single #kindo-jsonld script tag. */
  jsonLd?: Record<string, unknown> | Record<string, unknown>[];
}

export interface BreadcrumbItem {
  name: string;
  path: string;
}

export interface SitemapEntry {
  path: string;
  lastmod: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
  alternates?: Array<{ hreflang: string; path: string }>;
  image?: {
    loc: string;
    title: string;
    caption: string;
  };
}

export const DEFAULT_BASE_URL = 'https://kindo.fun';
export const DEFAULT_OG_IMAGE =
  'https://res.cloudinary.com/airlanggapradana/image/upload/v1780069902/landing-page_z1k25e.webp';
export const KINDO_LOGO_IMAGE =
  'https://res.cloudinary.com/airlanggapradana/image/upload/v1793887621/Smiling_Child_Growth_Healthcare_Logo_bwwi6q.png';

export const INDEX_ROBOTS =
  'index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1';
export const NOINDEX_ROBOTS = 'noindex, nofollow';

export const PUBLIC_SITEMAP_ENTRIES: readonly SitemapEntry[] = [
  {
    path: '/',
    lastmod: '2026-12-20',
    changefreq: 'weekly',
    priority: '1.0',
    alternates: [
      { hreflang: 'id', path: '/' },
      { hreflang: 'en', path: '/' },
      { hreflang: 'x-default', path: '/' },
    ],
    image: {
      loc: DEFAULT_OG_IMAGE,
      caption: 'Kindo UMS - Platform Pemantauan Tumbuh Kembang Anak',
      title: 'Kindo UMS Beranda',
    },
  },
  {
    path: '/panduan',
    lastmod: '2026-11-28',
    changefreq: 'monthly',
    priority: '0.9',
  },
  {
    path: '/auth/login',
    lastmod: '2026-12-20',
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    path: '/auth/register',
    lastmod: '2026-12-20',
    changefreq: 'monthly',
    priority: '0.8',
  },
  {
    path: '/privacy-policy',
    lastmod: '2026-11-07',
    changefreq: 'monthly',
    priority: '0.5',
  },
  {
    path: '/terms-of-service',
    lastmod: '2026-11-07',
    changefreq: 'monthly',
    priority: '0.5',
  },
] as const;

export const PUBLIC_ROUTES = new Set<string>(PUBLIC_SITEMAP_ENTRIES.map((entry) => entry.path));

export const KNOWN_PRIVATE_ROUTES = new Set<string>([
  '/dashboard',
  '/onboarding',
  '/questionnaire',
  '/result',
  '/nakes',
  '/admin',
  '/chat',
]);

export function isKnownRoute(pathname: string): boolean {
  const normalized = normalizePathname(pathname);
  return PUBLIC_ROUTES.has(normalized) || KNOWN_PRIVATE_ROUTES.has(normalized);
}

/**
 * Safely resolve the canonical site origin from environment variables.
 * Ignores placeholder values (e.g. "MY_APP_URL"), invalid URLs, and loopback hosts
 * so canonical URLs and sitemaps never leak localhost origins into production HTML.
 */
export function resolveSiteUrl(rawUrl?: string): string {
  const trimmed = rawUrl?.trim();
  if (!trimmed || trimmed === 'MY_APP_URL') return DEFAULT_BASE_URL;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return DEFAULT_BASE_URL;
    }
    if (
      parsed.hostname === 'localhost' ||
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '0.0.0.0' ||
      parsed.hostname === '::1'
    ) {
      return DEFAULT_BASE_URL;
    }
    return `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
  } catch {
    return DEFAULT_BASE_URL;
  }
}

function normalizeBaseUrl(baseUrl: string): string {
  return baseUrl.replace(/\/+$/, '');
}

function buildUrl(baseUrl: string, routePath: string): string {
  const base = normalizeBaseUrl(baseUrl);
  if (!routePath || routePath === '/') return `${base}/`;
  return `${base}${routePath.startsWith('/') ? routePath : `/${routePath}`}`;
}

export function buildOrganizationNode(baseUrl: string = DEFAULT_BASE_URL): Record<string, unknown> {
  const homeUrl = buildUrl(baseUrl, '/');
  return {
    '@type': 'Organization',
    '@id': `${homeUrl}#organization`,
    name: 'Kindo UMS',
    alternateName: ['Kindo', 'KINDO', 'KINDO UMS', 'Kindo Universitas Muhammadiyah Surakarta'],
    url: homeUrl,
    logo: {
      '@type': 'ImageObject',
      url: KINDO_LOGO_IMAGE,
      width: 512,
      height: 512,
    },
    description:
      'Kindo UMS adalah platform digital pemantauan tumbuh kembang anak berbasis KPSP dari Universitas Muhammadiyah Surakarta (UMS).',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Jl. A. Yani, Pabelan, Kartasura',
      addressLocality: 'Sukoharjo',
      addressRegion: 'Jawa Tengah',
      postalCode: '57169',
      addressCountry: 'ID',
    },
    foundingOrganization: {
      '@type': 'EducationalOrganization',
      name: 'Universitas Muhammadiyah Surakarta',
      alternateName: 'UMS',
      url: 'https://www.ums.ac.id/',
    },
    contactPoint: {
      '@type': 'ContactPoint',
      contactType: 'customer support',
      availableLanguage: ['Indonesian', 'English'],
    },
  };
}

export function buildWebsiteNode(baseUrl: string = DEFAULT_BASE_URL): Record<string, unknown> {
  const homeUrl = buildUrl(baseUrl, '/');
  return {
    '@type': 'WebSite',
    '@id': `${homeUrl}#website`,
    url: homeUrl,
    name: 'Kindo UMS',
    alternateName: ['Kindo', 'KINDO UMS'],
    description:
      'Platform digital pemantauan tumbuh kembang anak berbasis KPSP dari Universitas Muhammadiyah Surakarta (UMS).',
    publisher: {
      '@id': `${homeUrl}#organization`,
    },
    inLanguage: 'id-ID',
  };
}

export function buildSoftwareApplicationNode(
  baseUrl: string = DEFAULT_BASE_URL,
): Record<string, unknown> {
  const homeUrl = buildUrl(baseUrl, '/');
  return {
    '@type': 'SoftwareApplication',
    '@id': `${homeUrl}#app`,
    name: 'Kindo UMS',
    alternateName: ['Kindo', 'KINDO', 'KINDO UMS'],
    url: homeUrl,
    applicationCategory: 'HealthApplication',
    operatingSystem: 'Web, Android, iOS',
    browserRequirements: 'Requires JavaScript. Requires HTML5.',
    isAccessibleForFree: true,
    screenshot: DEFAULT_OG_IMAGE,
    description:
      'Aplikasi web Kindo UMS dari Universitas Muhammadiyah Surakarta untuk pemantauan tumbuh kembang anak usia 0-72 bulan berbasis kuisioner KPSP. Dilengkapi analisis AI dan konsultasi tenaga kesehatan.',
    offers: {
      '@type': 'Offer',
      price: '0',
      priceCurrency: 'IDR',
    },
    inLanguage: ['id-ID', 'en-US'],
    featureList: [
      'Kuisioner KPSP untuk usia 0-72 bulan',
      'Analisis tumbuh kembang berbasis AI',
      'Konsultasi virtual dengan bidan dan dokter',
      'Laporan evaluasi perkembangan anak',
      'Peta Puskesmas terdekat',
    ],
    author: {
      '@id': `${homeUrl}#organization`,
    },
    publisher: {
      '@id': `${homeUrl}#organization`,
    },
  };
}

export function buildBreadcrumbList(
  baseUrl: string,
  pagePath: string,
  items: readonly BreadcrumbItem[],
): Record<string, unknown> {
  const pageUrl = buildUrl(baseUrl, pagePath);
  return {
    '@type': 'BreadcrumbList',
    '@id': `${pageUrl}#breadcrumb`,
    itemListElement: items.map((crumb, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: crumb.name,
      item: buildUrl(baseUrl, crumb.path),
    })),
  };
}

function buildSubpageGraph(
  baseUrl: string,
  options: {
    path: string;
    name: string;
    description: string;
    inLanguage?: string;
    dateModified?: string;
    breadcrumbs: readonly BreadcrumbItem[];
  },
): Record<string, unknown> {
  const homeUrl = buildUrl(baseUrl, '/');
  const pageUrl = buildUrl(baseUrl, options.path);
  return {
    '@context': 'https://schema.org',
    '@graph': [
      buildOrganizationNode(baseUrl),
      buildWebsiteNode(baseUrl),
      {
        '@type': 'WebPage',
        '@id': `${pageUrl}#webpage`,
        url: pageUrl,
        name: options.name,
        description: options.description,
        isPartOf: {
          '@id': `${homeUrl}#website`,
        },
        publisher: {
          '@id': `${homeUrl}#organization`,
        },
        inLanguage: options.inLanguage ?? 'id-ID',
        ...(options.dateModified ? { dateModified: options.dateModified } : {}),
        breadcrumb: {
          '@id': `${pageUrl}#breadcrumb`,
        },
      },
      buildBreadcrumbList(baseUrl, options.path, options.breadcrumbs),
    ],
  };
}

export function createPageSEO(baseUrl: string = DEFAULT_BASE_URL) {
  const base = normalizeBaseUrl(baseUrl);
  const homeUrl = buildUrl(base, '/');

  return {
    landing: (): SEOMeta => ({
      title: 'Kindo UMS - Aplikasi Pemantauan Tumbuh Kembang Anak (KPSP)',
      description:
        'Kindo UMS adalah platform pemantauan tumbuh kembang anak berbasis KPSP dari Universitas Muhammadiyah Surakarta (UMS) dengan analisis AI dan konsultasi gratis.',
      canonical: homeUrl,
      robots: INDEX_ROBOTS,
      ogType: 'website',
      jsonLd: {
        '@context': 'https://schema.org',
        '@graph': [
          buildOrganizationNode(base),
          buildWebsiteNode(base),
          buildSoftwareApplicationNode(base),
          {
            '@type': 'WebPage',
            '@id': `${homeUrl}#webpage`,
            url: homeUrl,
            name: 'Kindo UMS - Aplikasi Pemantauan Tumbuh Kembang Anak (KPSP)',
            description:
              'Kindo UMS adalah platform pemantauan tumbuh kembang anak berbasis KPSP dari Universitas Muhammadiyah Surakarta (UMS) dengan analisis AI dan konsultasi gratis.',
            isPartOf: {
              '@id': `${homeUrl}#website`,
            },
            about: {
              '@id': `${homeUrl}#app`,
            },
            primaryImageOfPage: {
              '@type': 'ImageObject',
              url: DEFAULT_OG_IMAGE,
              width: 1200,
              height: 630,
            },
            inLanguage: 'id-ID',
          },
        ],
      },
    }),

    guide: (language: 'id' | 'en' = 'id'): SEOMeta => {
      const isEn = language === 'en';
      const title = isEn ? 'KINDO User Guide - Kindo UMS' : 'Buku Panduan KINDO - Kindo UMS';
      const description = isEn
        ? 'Step-by-step help for Kindo UMS accounts, child profiles, growth records, KPSP screening, PDF reports, consultations, and health center search.'
        : 'Panduan lengkap penggunaan Kindo UMS: akun, profil anak, pencatatan pertumbuhan, skrining KPSP, laporan PDF, konsultasi tenaga kesehatan, dan pencarian puskesmas.';

      return {
        title,
        description,
        canonical: buildUrl(base, '/panduan'),
        robots: INDEX_ROBOTS,
        ogLocale: isEn ? 'en_US' : 'id_ID',
        ogType: 'article',
        jsonLd: buildSubpageGraph(base, {
          path: '/panduan',
          name: isEn ? 'KINDO User Guide' : 'Buku Panduan KINDO',
          description,
          inLanguage: isEn ? 'en-US' : 'id-ID',
          dateModified: '2026-11-28',
          breadcrumbs: [
            { name: isEn ? 'Home' : 'Beranda', path: '/' },
            { name: isEn ? 'User Guide' : 'Buku Panduan', path: '/panduan' },
          ],
        }),
      };
    },

    login: (): SEOMeta => {
      const description =
        'Masuk ke akun Kindo UMS Anda untuk melanjutkan pemantauan tumbuh kembang anak berbasis KPSP, analisis AI, dan konsultasi tenaga kesehatan.';
      return {
        title: 'Masuk - Kindo UMS',
        description,
        canonical: buildUrl(base, '/auth/login'),
        robots: INDEX_ROBOTS,
        ogType: 'website',
        jsonLd: buildSubpageGraph(base, {
          path: '/auth/login',
          name: 'Masuk - Kindo UMS',
          description,
          breadcrumbs: [
            { name: 'Beranda', path: '/' },
            { name: 'Masuk', path: '/auth/login' },
          ],
        }),
      };
    },

    register: (): SEOMeta => {
      const description =
        'Buat akun Kindo UMS gratis untuk orang tua atau tenaga kesehatan dan mulai pantau tumbuh kembang anak usia 0-72 bulan dengan skrining KPSP.';
      return {
        title: 'Daftar Akun Gratis - Kindo UMS',
        description,
        canonical: buildUrl(base, '/auth/register'),
        robots: INDEX_ROBOTS,
        ogType: 'website',
        jsonLd: buildSubpageGraph(base, {
          path: '/auth/register',
          name: 'Daftar Akun Gratis - Kindo UMS',
          description,
          breadcrumbs: [
            { name: 'Beranda', path: '/' },
            { name: 'Daftar Akun', path: '/auth/register' },
          ],
        }),
      };
    },

    privacyPolicy: (): SEOMeta => {
      const description =
        'Kebijakan privasi Kindo UMS (Universitas Muhammadiyah Surakarta). Pelajari bagaimana kami menjaga dan mengenkripsi data pribadi anak dan keluarga Anda.';
      return {
        title: 'Kebijakan Privasi - Kindo UMS',
        description,
        canonical: buildUrl(base, '/privacy-policy'),
        robots: INDEX_ROBOTS,
        ogType: 'article',
        jsonLd: buildSubpageGraph(base, {
          path: '/privacy-policy',
          name: 'Kebijakan Privasi - Kindo UMS',
          description,
          dateModified: '2026-11-07',
          breadcrumbs: [
            { name: 'Beranda', path: '/' },
            { name: 'Kebijakan Privasi', path: '/privacy-policy' },
          ],
        }),
      };
    },

    termsOfService: (): SEOMeta => {
      const description =
        'Syarat dan ketentuan penggunaan platform Kindo UMS (Universitas Muhammadiyah Surakarta). Ketahui panduan layanan pemantauan tumbuh kembang anak, analisis AI, dan konsultasi nakes.';
      return {
        title: 'Syarat dan Ketentuan Layanan - Kindo UMS',
        description,
        canonical: buildUrl(base, '/terms-of-service'),
        robots: INDEX_ROBOTS,
        ogType: 'article',
        jsonLd: buildSubpageGraph(base, {
          path: '/terms-of-service',
          name: 'Syarat dan Ketentuan Layanan - Kindo UMS',
          description,
          dateModified: '2026-11-07',
          breadcrumbs: [
            { name: 'Beranda', path: '/' },
            { name: 'Syarat dan Ketentuan', path: '/terms-of-service' },
          ],
        }),
      };
    },

    dashboard: (): SEOMeta => ({
      title: 'Dashboard - Kindo',
      description: 'Dashboard pemantauan tumbuh kembang anak Anda di Kindo.',
      robots: NOINDEX_ROBOTS,
    }),

    questionnaire: (ageLabel?: string): SEOMeta => ({
      title: ageLabel
        ? `Kuisioner Usia ${ageLabel} - Kindo`
        : 'Kuisioner Tumbuh Kembang - Kindo',
      description: 'Isi kuisioner KPSP untuk memantau tumbuh kembang anak Anda.',
      robots: NOINDEX_ROBOTS,
    }),

    result: (): SEOMeta => ({
      title: 'Hasil Evaluasi - Kindo',
      description: 'Lihat hasil evaluasi dan analisis tumbuh kembang anak Anda.',
      robots: NOINDEX_ROBOTS,
    }),

    nakesDashboard: (): SEOMeta => ({
      title: 'Dashboard Tenaga Kesehatan - Kindo',
      description: 'Panel konsultasi untuk tenaga kesehatan di platform Kindo.',
      robots: NOINDEX_ROBOTS,
    }),

    adminDashboard: (): SEOMeta => ({
      title: 'Dashboard Admin - Kindo',
      description: 'Panel administrasi platform Kindo.',
      robots: NOINDEX_ROBOTS,
    }),
  } as const;
}

export const PAGE_SEO = createPageSEO(DEFAULT_BASE_URL);

export function normalizePathname(pathname: string): string {
  const clean = pathname.split('?')[0].split('#')[0];
  if (!clean || clean === '/') return '/';
  return clean.replace(/\/+$/, '') || '/';
}

export function resolveRouteSEO(
  pathname: string,
  baseUrl: string = DEFAULT_BASE_URL,
): SEOMeta {
  const normalized = normalizePathname(pathname);
  const seo = createPageSEO(baseUrl);

  switch (normalized) {
    case '/':
      return seo.landing();
    case '/panduan':
      return seo.guide('id');
    case '/auth/login':
      return seo.login();
    case '/auth/register':
      return seo.register();
    case '/privacy-policy':
      return seo.privacyPolicy();
    case '/terms-of-service':
      return seo.termsOfService();
    case '/dashboard':
    case '/onboarding':
    case '/chat':
      return seo.dashboard();
    case '/questionnaire':
      return seo.questionnaire();
    case '/result':
      return seo.result();
    case '/nakes':
      return seo.nakesDashboard();
    case '/admin':
      return seo.adminDashboard();
    default:
      return {
        title: 'Kindo - Aplikasi Pemantauan Tumbuh Kembang Anak',
        description:
          'Platform digital pemantauan tumbuh kembang anak berbasis KPSP.',
        robots: NOINDEX_ROBOTS,
      };
  }
}
