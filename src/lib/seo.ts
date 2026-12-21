/**
 * SEO utility — manages dynamic <head> metadata for each route/view.
 * Since this is a SPA (CSR) with server-injected initial metadata, we update
 * the existing head tags and single #kindo-jsonld script tag directly via useEffect.
 */

import {
  DEFAULT_OG_IMAGE,
  INDEX_ROBOTS,
  PAGE_SEO,
  type SEOMeta,
} from './seoConfig';

export { PAGE_SEO, type SEOMeta };

/** Identifier shared with index.html and server HTML injector so JSON-LD never duplicates. */
export const JSONLD_SCRIPT_ID = 'kindo-jsonld';

function findJsonLdScript(): HTMLScriptElement | null {
  return (
    (document.getElementById(JSONLD_SCRIPT_ID) as HTMLScriptElement | null) ??
    document.querySelector<HTMLScriptElement>('script[type="application/ld+json"]')
  );
}

/**
 * Replace or inject the single JSON-LD <script> tag for Rich Results.
 */
function applyJsonLd(data: Record<string, unknown> | Record<string, unknown>[]): void {
  let el = findJsonLdScript();
  if (!el) {
    el = document.createElement('script');
    el.type = 'application/ld+json';
    document.head.appendChild(el);
  }
  el.id = JSONLD_SCRIPT_ID;
  el.textContent = JSON.stringify(data);
}

/** Remove all JSON-LD script tags (e.g., on private authenticated views). */
function removeJsonLd(): void {
  document.querySelectorAll('script[type="application/ld+json"]').forEach((node) => {
    node.remove();
  });
}

/**
 * Apply SEO meta tags to the current document <head>.
 * Call this inside a useEffect on route/view changes.
 */
export function applySEO(meta: SEOMeta): void {
  const {
    title,
    description,
    canonical,
    robots = INDEX_ROBOTS,
    ogTitle,
    ogDescription,
    ogImage = DEFAULT_OG_IMAGE,
    ogImageAlt,
    ogImageType,
    ogLocale = 'id_ID',
    ogType = 'website',
    jsonLd,
  } = meta;

  // --- Title ---
  document.title = title;

  // --- Helpers ---
  function setMeta(selector: string, attribute: string, value: string): void {
    let el = document.querySelector<HTMLMetaElement>(selector);
    if (!el) {
      el = document.createElement('meta');
      const [attr, val] = selector.replace('[', '').replace(']', '').split('=');
      el.setAttribute(attr.trim(), val.replace(/"/g, '').trim());
      document.head.appendChild(el);
    }
    el.setAttribute(attribute, value);
  }

  function setLink(rel: string, href: string): void {
    let el = document.querySelector<HTMLLinkElement>(`link[rel="${rel}"]`);
    if (!el) {
      el = document.createElement('link');
      el.rel = rel;
      document.head.appendChild(el);
    }
    el.href = href;
  }

  // --- Standard meta ---
  setMeta('meta[name="description"]', 'content', description);
  setMeta('meta[name="robots"]', 'content', robots);

  // --- Canonical ---
  if (canonical) {
    setLink('canonical', canonical);
  } else {
    document.querySelector('link[rel="canonical"]')?.remove();
  }

  // --- Open Graph ---
  setMeta('meta[property="og:title"]', 'content', ogTitle ?? title);
  setMeta('meta[property="og:description"]', 'content', ogDescription ?? description);
  setMeta('meta[property="og:image"]', 'content', ogImage);
  if (ogImageType ?? (ogImage.endsWith('.webp') ? 'image/webp' : undefined)) {
    setMeta(
      'meta[property="og:image:type"]',
      'content',
      ogImageType ?? 'image/webp',
    );
  }
  if (ogImageAlt) {
    setMeta('meta[property="og:image:alt"]', 'content', ogImageAlt);
  }
  setMeta('meta[property="og:locale"]', 'content', ogLocale);
  setMeta('meta[property="og:type"]', 'content', ogType);
  if (canonical) {
    setMeta('meta[property="og:url"]', 'content', canonical);
  } else {
    document.querySelector('meta[property="og:url"]')?.remove();
  }

  // --- Twitter Card ---
  setMeta('meta[name="twitter:title"]', 'content', ogTitle ?? title);
  setMeta('meta[name="twitter:description"]', 'content', ogDescription ?? description);
  setMeta('meta[name="twitter:image"]', 'content', ogImage);
  if (ogImageAlt) {
    setMeta('meta[name="twitter:image:alt"]', 'content', ogImageAlt);
  }
  if (canonical) {
    setMeta('meta[name="twitter:url"]', 'content', canonical);
  } else {
    document.querySelector('meta[name="twitter:url"]')?.remove();
  }

  // --- JSON-LD Rich Results ---
  if (jsonLd) {
    applyJsonLd(jsonLd);
  } else {
    removeJsonLd();
  }
}
