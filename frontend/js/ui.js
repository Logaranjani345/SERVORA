import {SERVICE_CATEGORIES} from './data.js';

const inrFormatter = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 2,
});

export function formatInr(amount) {
  const value = Number(amount);
  return Number.isFinite(value) ? inrFormatter.format(value) : 'Price unavailable';
}

export function formatHistoricalAmount(amount, currencyReviewRequired = false) {
  return currencyReviewRequired ? 'Currency review required' : formatInr(amount);
}

export function getServiceImage(service, categories = []) {
  const reduceMotion =
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const serviceImage =
    service?.image_url ||
    service?.images?.[0] ||
    service?.image ||
    (!reduceMotion && service?.animation_url);
  if (typeof serviceImage === 'string' && serviceImage.trim()) return serviceImage;
  return getServiceFallbackImage(service, categories);
}

export function getServiceFallbackImage(service, categories = []) {
  const category =
    categories.find((item) => item.slug === service?.category_slug) ||
    SERVICE_CATEGORIES.find((item) => item.slug === service?.category_slug);
  return category?.image || '';
}

export function escapeHtml(value) {
  if (value === null || value === undefined) return '';
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export function getCategoryIconSvg(iconName) {
  const attrs = 'width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
  switch (iconName) {
    case 'sparkles':
      return `<svg ${attrs}><path d="M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3z"/><path d="M5 17l.9 2.1L8 20l-2.1.9L5 23l-.9-2.1L2 20l2.1-.9L5 17z"/></svg>`;
    case 'wrench':
      return `<svg ${attrs}><path d="M14.7 6.3a1 1 0 0 0 0 1.4l1.6 1.6a1 1 0 0 0 1.4 0l3.77-3.77a6 6 0 0 1-7.94 7.94l-6.91 6.91a2.12 2.12 0 0 1-3-3l6.91-6.91a6 6 0 0 1 7.94-7.94l-3.76 3.76z"/></svg>`;
    case 'bolt':
      return `<svg ${attrs}><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>`;
    case 'cog':
      return `<svg ${attrs}><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/></svg>`;
    case 'heart':
      return `<svg ${attrs}><path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z"/></svg>`;
    case 'brush':
      return `<svg ${attrs}><path d="M18.37 2.63 14 7l-1.59-1.59a2 2 0 0 0-2.82 0L8 7l9 9 1.59-1.59a2 2 0 0 0 0-2.82L17 10l4.37-4.37a2.12 2.12 0 1 0-3-3Z"/><path d="M9 8c-2 3-4 3.5-7 4l8 10c2-1 6-5 6-7"/></svg>`;
    case 'truck':
      return `<svg ${attrs}><rect x="1" y="3" width="15" height="13"/><polygon points="16 8 20 8 23 11 23 16 16 16 16 8"/><circle cx="5.5" cy="18.5" r="2.5"/><circle cx="18.5" cy="18.5" r="2.5"/></svg>`;
    case 'laptop':
      return `<svg ${attrs}><rect x="2" y="4" width="20" height="12" rx="2"/><line x1="2" y1="20" x2="22" y2="20"/></svg>`;
    case 'tools':
      return `<svg ${attrs}><path d="m14 7 3 3"/><path d="M5 19 15.8 8.2a4 4 0 0 0 5.2-5.2l-3.1 3.1-2-2L19 1a4 4 0 0 0-5.2 5.2L3 17a2.1 2.1 0 0 0 3 3z"/></svg>`;
    case 'bug':
      return `<svg ${attrs}><path d="M8 8h8a4 4 0 0 1 4 4v5a4 4 0 0 1-4 4H8a4 4 0 0 1-4-4v-5a4 4 0 0 1 4-4Z"/><path d="M12 8V4m-5 5L4 6m13 3 3-3M4 13H2m20 0h-2M4 18H2m20 0h-2M9 13h.01M15 13h.01M9 17h.01M15 17h.01"/></svg>`;
    case 'car':
      return `<svg ${attrs}><path d="m5 11 1.5-5h11l1.5 5"/><path d="M3 11h18v7H3z"/><path d="M6 18v2m12-2v2"/><circle cx="7" cy="14" r="1"/><circle cx="17" cy="14" r="1"/></svg>`;
    case 'leaf':
      return `<svg ${attrs}><path d="M20 4c-9 0-15 3-15 10a6 6 0 0 0 6 6c7 0 10-7 9-16Z"/><path d="M4 21c3-6 7-10 13-13"/></svg>`;
    case 'book':
      return `<svg ${attrs}><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v17H6.5A2.5 2.5 0 0 1 4 17.5z"/><path d="M4 16.5A2.5 2.5 0 0 1 6.5 14H20"/></svg>`;
    case 'camera':
      return `<svg ${attrs}><path d="M4 7h3l2-3h6l2 3h3a2 2 0 0 1 2 2v10H2V9a2 2 0 0 1 2-2Z"/><circle cx="12" cy="12.5" r="3.5"/></svg>`;
    case 'medical':
      return `<svg ${attrs}><path d="M12 22s-9-5.5-9-12a5 5 0 0 1 9-3 5 5 0 0 1 9 3c0 6.5-9 12-9 12Z"/><path d="M12 8v7m-3.5-3.5h7"/></svg>`;
    case 'calendar':
      return `<svg ${attrs}><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 17h.01M12 17h.01"/></svg>`;
    default:
      return `<svg ${attrs}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>`;
  }
}

export function renderImageWithFallback(src, alt, fallbackTitle, fallbackSrc = '') {
  const safeSrc = escapeHtml(src);
  const safeAlt = escapeHtml(alt);
  const safeTitle = escapeHtml(fallbackTitle);
  const safeFallbackSrc = escapeHtml(fallbackSrc);
  return `
    <img
      src="${safeSrc}"
      alt="${safeAlt}"
      loading="lazy"
      decoding="async"
      ${safeFallbackSrc ? `data-fallback-src="${safeFallbackSrc}"` : ''}
      referrerpolicy="no-referrer"
      onerror="if (this.dataset.fallbackSrc && !this.dataset.fallbackAttempted) { this.dataset.fallbackAttempted = 'true'; this.src = this.dataset.fallbackSrc; } else { this.style.display='none'; this.nextElementSibling.style.display='flex'; }"
    />
    <div class="img-fallback" style="display:none;">
      <span>${safeTitle}</span>
    </div>
  `;
}
