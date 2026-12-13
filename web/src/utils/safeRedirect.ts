/**
 * Only allow redirects to paths on this site. Blocks "//evil.com",
 * "/\\evil.com", "https://evil.com", "javascript:" and control characters,
 * which would otherwise turn a login link into a phishing redirect.
 */
export function safeRedirect(target: unknown, fallback = "/"): string {
  if (typeof target !== "string") return fallback;
  if (!target.startsWith("/") || target.startsWith("//")) return fallback;
  // eslint-disable-next-line no-control-regex
  if (/[\u0000-\u001f\u007f\\]/.test(target)) return fallback;
  return target;
}
