/**
 * Links into the app from outside it. Texts and emails from Drive Precise link
 * to the website (`/l/<token>` one-tap links, `/account/...` pages); on a phone
 * with the app installed those open here instead (universal links / app links)
 * and land on the matching screen. Anything else — the app's own scheme, a
 * tapped notification — passes through.
 *
 * A friend's referral code (`?ref=`) is kept until the Car Club join, and the
 * screen a signed-out customer was heading for is reopened after they sign in.
 */
import { rememberReferral, rememberRoute } from '@/lib/pending-referral';
import { routeForPath } from '@/lib/outbox';

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    // Expo passes either the whole https URL or just its path; both parse against this base.
    const url = new URL(path, 'https://app.invalid');
    const ref = url.searchParams.get('ref');
    if (ref) void rememberReferral(ref);
    if (url.pathname.startsWith('/l/')) return routeForPath(url.pathname);
    if (url.pathname === '/account' || url.pathname.startsWith('/account/')) {
      const route = routeForPath(url.pathname);
      rememberRoute(route);
      return route;
    }
    return path;
  } catch {
    return '/';
  }
}
