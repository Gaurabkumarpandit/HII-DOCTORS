const DEFAULT_SUPPORT_EMAIL = 'support@hiidoctors.com';

export function resolveSupportEmail(raw?: string): string {
  const trimmed = raw?.trim();
  if (!trimmed) return DEFAULT_SUPPORT_EMAIL;
  if (/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(trimmed)) return trimmed;
  return DEFAULT_SUPPORT_EMAIL;
}

export const SUPPORT_EMAIL = resolveSupportEmail(
  import.meta.env.VITE_SUPPORT_EMAIL as string | undefined
);
