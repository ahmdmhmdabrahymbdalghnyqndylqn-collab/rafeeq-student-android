export function dragVoice(dx: number, dy: number) {
  if (dy <= -56 && -dy > Math.abs(dx)) return 'lock';
  if (Math.abs(dx) >= 82 && Math.abs(dx) > Math.abs(dy)) return 'discard';
  return 'hold';
}
export function quoteParts(text: string) {
  const match = /^↪ «([^\n]{1,96})»\n([\s\S]+)$/u.exec(text);
  return match ? { quote: match[1]!, body: match[2]! } : { quote: '', body: text };
}
export function quotePrefix(text: string) {
  const snippet = Array.from(quoteParts(text).body.replace(/\s+/gu, ' ').trim())
    .slice(0, 90)
    .join('');
  return snippet ? '↪ «' + snippet + '»\n' : '';
}
export function replyDrag(dx: number, dy: number) {
  return Math.abs(dx) >= 54 && Math.abs(dx) > Math.abs(dy) * 1.5;
}
