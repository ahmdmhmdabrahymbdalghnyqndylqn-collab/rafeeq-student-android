export const links = /(https?:\/\/[^\s<>"«»]+|www\.[^\s<>"«»]+)/giu;
export function address(s: string) {
  try {
    const u = new URL((/^www\./i.test(s) ? 'https://' : '') + s.replace(/[،؛.!؟,]+$/u, ''));
    if (!['http:', 'https:'].includes(u.protocol) || u.username || u.password) return;
    return u;
  } catch {
    return;
  }
}
