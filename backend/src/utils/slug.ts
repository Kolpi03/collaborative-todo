import crypto from 'crypto';

/** Turns "Northwind Labs!" into "northwind-labs" for readable organization URLs. */
export function slugify(value: string): string {
  const base = value
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return base || 'organization';
}

/** Appends a short random suffix so slugs stay unique without a retry loop. */
export function uniqueSlug(value: string): string {
  return `${slugify(value)}-${crypto.randomBytes(3).toString('hex')}`;
}
