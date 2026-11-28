/** Returns the URL only if it is an http(s) link, so user-entered links can never run `javascript:` code. */
export const safeUrl = (url?: string | null): string | undefined => {
  if (!url) return undefined;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.href : undefined;
  } catch {
    return undefined;
  }
};

/** Turns any text into a URL slug: lowercase letters, digits and single hyphens. */
export const toSlug = (value: string): string =>
  value
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^-/, '');

/** Picks black or white text, whichever reads better on the given hex background. */
export const readableTextOn = (hex: string): string => {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex);
  if (!match) return '#ffffff';
  const n = parseInt(match[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  const luminance = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return luminance > 0.4 ? '#0B0F19' : '#ffffff';
};

export const formatSalary = (min?: number | null, max?: number | null, currency?: string | null): string | null => {
  if (!min || !max) return null;
  const symbol = currency === 'INR' ? '₹' : '$';
  return `${symbol}${min.toLocaleString()} – ${symbol}${max.toLocaleString()}`;
};

export const isPastDeadline = (deadline?: string | null): boolean =>
  !!deadline && new Date(deadline) < new Date();
