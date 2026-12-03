/**
 * Referral codes and invite links. The website opens `/account/club?ref=CODE`
 * with the friend's code already filled in; the Control Centre decides whether
 * a code is valid. Mirrors drive-precise-website/src/lib/account/referral.ts.
 */

/** The same characters the Control Centre keeps in normaliseReferralCode(). */
export function cleanReferralCode(input: string): string {
  return input
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9-]/g, '')
    .slice(0, 16);
}

export function inviteLink(websiteUrl: string, code: string): string {
  return `${websiteUrl.replace(/\/$/, '')}/account/club?ref=${encodeURIComponent(cleanReferralCode(code))}`;
}

/** What a member sends a friend: who it's from, what Drive Precise does, the code and the link. */
export function inviteMessage(opts: { friend?: string; from?: string; code: string; websiteUrl: string; refereePoints: number }): string {
  const friend = opts.friend?.trim();
  const from = opts.from?.trim().split(/\s+/)[0];
  const opener = friend ? `Hi ${friend} — ${from ? `it's ${from}. ` : ''}` : from ? `It's ${from}. ` : '';
  return (
    `${opener}I use Drive Precise to look after my car. They come to you, and the app reminds you about MOT, tax and servicing. ` +
    `Join the Car Club with my code ${cleanReferralCode(opts.code)} and you get ${opts.refereePoints} points after your first visit: ` +
    inviteLink(opts.websiteUrl, opts.code)
  );
}
