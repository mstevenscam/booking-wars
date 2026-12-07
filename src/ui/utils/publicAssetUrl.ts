/**
 * BOOKING WARS — Subpath-Safe Public Asset URL Resolver
 *
 * Prepends Vite's configured `import.meta.env.BASE_URL` (e.g. `/booking-wars/`
 * on GitHub Pages production builds, `/` during local dev and Node tests) to
 * root-relative `/assets/...` paths so all static artwork, audio, comic panels,
 * and tutorial clips resolve cleanly under repository subpaths without mutating
 * canonical campaign or card data definitions.
 */

export function resolvePublicAssetUrl(assetPath: string, baseOverride?: string): string {
  if (!assetPath || typeof assetPath !== 'string') {
    return assetPath;
  }
  const trimmed = assetPath.trim();
  if (!trimmed.startsWith('/assets/')) {
    return assetPath;
  }

  const envBase =
    typeof import.meta !== 'undefined'
      ? (import.meta as { env?: { BASE_URL?: string } }).env?.BASE_URL
      : undefined;
  const rawBase: string = baseOverride ?? envBase ?? '/';
  const normalizedBase = rawBase.endsWith('/') ? rawBase : `${rawBase}/`;
  if (normalizedBase === '/') {
    return trimmed;
  }
  if (trimmed.startsWith(normalizedBase)) {
    return trimmed;
  }
  return `${normalizedBase}${trimmed.slice(1)}`;
}
