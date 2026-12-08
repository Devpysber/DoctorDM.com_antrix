/** Normalisation helpers used for matching and uniqueness, never for display. */

/** Registration numbers: upper-case, strip spaces and common separators. */
export function normalizeRegistrationNumber(raw: string): string {
  return raw
    .normalize('NFKC')
    .toUpperCase()
    .replace(/[\s\-./\\]/g, '');
}

/** Indian mobile numbers to E.164 (+91XXXXXXXXXX). Returns null when not a valid mobile. */
export function normalizeIndianMobile(raw: string): string | null {
  const digits = raw.replace(/\D/g, '');
  const local =
    digits.length === 12 && digits.startsWith('91')
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith('0')
        ? digits.slice(1)
        : digits;
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : null;
}

export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** URL-safe slug from a display name. Uniqueness is enforced by the database. */
export function slugify(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}
