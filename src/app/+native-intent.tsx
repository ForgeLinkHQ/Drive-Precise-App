/**
 * Links into the app from outside it. Emails from Drive Precise link to the
 * website's /account pages; on a phone with the app installed those open here
 * instead (universal links / app links), and land on the matching screen.
 * Anything else — the app's own scheme, a tapped notification — passes through.
 */
import { routeForPath } from '@/lib/outbox';

export function redirectSystemPath({ path }: { path: string; initial: boolean }): string {
  try {
    // Expo passes either the whole https URL or just its path; both parse against this base.
    const { pathname } = new URL(path, 'https://app.invalid');
    if (pathname === '/account' || pathname.startsWith('/account/')) return routeForPath(pathname);
    return path;
  } catch {
    return '/';
  }
}
