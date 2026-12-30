import {
  voiceName,
  voiceMeta,
  dragVoice,
  replyDrag,
  quoteParts,
  quotePrefix,
} from '../lib/chat-gesture';
test('vertical scroll does not quote', () => {
  expect(replyDrag(65, 96)).toBe(false);
  expect(replyDrag(-55, 4)).toBe(true);
  expect(replyDrag(58, 3)).toBe(true);
  expect(replyDrag(10, 0)).toBe(false);
});
test('short drags hold, up locks and horizontal cancels', () => {
  expect(dragVoice(-2, -22)).toBe('hold');
  expect(dragVoice(10, -63)).toBe('lock');
  expect(dragVoice(-87, -24)).toBe('discard');
  expect(dragVoice(90, 3)).toBe('discard');
});
test('quoted reply survives plain text transport and does not nest', () => {
  const quoted = quotePrefix('كيف\nحالك؟') + 'بخير';
  expect(quoteParts(quoted)).toEqual({ quote: 'كيف حالك؟', body: 'بخير' });
  expect(quotePrefix(quoted)).toBe('↪ «بخير»\n');
  expect(quoteParts('نعم').body).toBe('نعم');
  expect(quoteParts(quotePrefix('🌙'.repeat(100)) + 'ok').quote).toBe('🌙'.repeat(90));
});

test('voice metadata keeps duration and peaks, accepts old names without metadata', () => {
  const info = voiceMeta(voiceName(4321, [0, 1]));
  expect(info?.seconds).toBe(4.321);
  expect(info?.bars).toHaveLength(20);
  expect(info?.bars[0]).toBe(4);
  expect(info?.bars[19]).toBe(28);
  expect(voiceMeta('voice.m4a')).toBeUndefined();
  expect(voiceMeta('voice-999999-0123456789abcdef0123.m4a')).toBeUndefined();
});
