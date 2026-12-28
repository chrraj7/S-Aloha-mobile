import { api, type Organisation } from './api';
import { themeName } from './theme';

let pending: Promise<Organisation | null> | null = null;

/**
 * The organisation, loaded once per launch, before sign-in. An older Tafarina (no route) gives `null`
 * and the app looks as it does without any setting; an unreachable server gives `null` too, and the
 * next call tries again.
 */
export function loadOrganisation(): Promise<Organisation | null> {
  pending ??= api.organisation().catch(() => {
    pending = null;
    return null;
  });
  return pending;
}

/** Forgets the organisation read, after a change of server: the next call reads the new one. */
export function resetOrganisation() { pending = null; }

/** The logo made for the theme of this launch first (dark background or light), then the other one. */
export function logoOf(org: Organisation | null): string | null {
  const order: ('sombre' | 'clair')[] = themeName === 'dark' ? ['sombre', 'clair'] : ['clair', 'sombre'];
  for (const theme of order) {
    const hash = org?.logos?.[theme];
    if (hash) return api.logoUrl(theme, hash);
  }
  return null;
}

/** Name shown in headers: the short name, then the name, then Tafarina. */
export const shortNameOf = (org: Organisation | null) => org?.shortName?.trim() || org?.name?.trim() || 'Tafarina';

/** Support actions that the organisation has set, in display order. */
export function supportActionsOf(org: Organisation | null): { label: string; url: string }[] {
  const s = org?.support;
  if (!s) return [];
  return [
    s.email && { label: s.email, url: `mailto:${s.email}` },
    s.phone && { label: s.phone, url: `tel:${s.phone.replace(/[^\d+]/g, '')}` },
    s.url && { label: 'Support site', url: s.url },
  ].filter((a): a is { label: string; url: string } => !!a);
}

/** The app's source code (AGPLv3), linked from every screen. */
export const SOURCE_URL = 'https://github.com/tafarina-project/tafarina-mobile';
