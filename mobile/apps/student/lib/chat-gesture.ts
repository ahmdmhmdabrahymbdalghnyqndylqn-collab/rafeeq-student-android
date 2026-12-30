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

export function voiceName(ms: number, levels: number[]) {
  const bins = Array.from({ length: 20 }, (_, i) => {
    const start = Math.floor((i * levels.length) / 20);
    const peak = Math.max(
      0,
      ...levels.slice(start, Math.max(start + 1, Math.floor(((i + 1) * levels.length) / 20))),
    );
    return Math.min(15, Math.round(peak * 15)).toString(16);
  });
  return 'voice-' + Math.min(120000, Math.max(1, Math.round(ms))) + '-' + bins.join('') + '.m4a';
}
export function voiceMeta(name?: string | null) {
  const match = /^voice-([1-9]\d{0,5})-([0-9a-f]{20})\.m4a$/.exec(name || '');
  if (!match || Number(match[1]) > 120000) return;
  return {
    seconds: Number(match[1]) / 1000,
    bars: Array.from(match[2]!, (v) => 4 + parseInt(v, 16) * 1.6),
  };
}
