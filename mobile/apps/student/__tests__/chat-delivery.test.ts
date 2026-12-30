import { mergeMessages } from '../lib/chat-delivery';
import { address } from '../lib/chat-links';
test('confirmed delivery survives stale responses and missing receipt rows', () => {
  const old = [{ id: '1', delivered: true }];
  expect(
    mergeMessages(old, [
      { id: '1', delivered: false },
      { id: '2', delivered: false },
    ]),
  ).toEqual([...old, { id: '2', delivered: false }]);
  expect(mergeMessages([{ id: '1', delivered: false }], old)).toEqual(old);
});
test('open web links only', () => {
  expect(address('javascript:alert(1)')).toBeUndefined();
  expect(address('https://good.example@else.example')).toBeUndefined();
  expect(address('www.example.com،')?.hostname).toBe('www.example.com');
});
