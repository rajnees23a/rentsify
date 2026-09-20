// Validates a `next` redirect target (e.g. /login?next=/listings/123) before
// it's ever passed to router.push(). Only an in-app, path-relative URL is
// allowed -- anything else (a protocol-relative "//evil.com", an absolute
// "https://evil.com", or garbage) is rejected, so a crafted `next` value in
// a shared link can never be used to bounce a logged-in user off-site right
// after they authenticate (an open-redirect).
export function getSafeNextPath(raw: string | null | undefined): string | null {
  if (!raw) return null;
  if (!raw.startsWith("/")) return null; // must be relative to this app
  if (raw.startsWith("//")) return null; // protocol-relative -> off-site
  if (raw.includes("://")) return null;
  return raw;
}
