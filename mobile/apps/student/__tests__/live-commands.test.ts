import {
  appendSegment,
  parseSchedule,
  schedulePreview,
  scheduleAction,
  requestsSchedule,
  voiceTool,
} from '../lib/live-commands';
const now = new Date(2027, 0, 28, 14);
it('combines Android restarts and preserves the full Arabic request until explicit confirmation', () => {
  const parts = ['اعملي جلسة للغة العربية', 'بكرة', 'خمسة المسا', 'ساعة ونص'];
  const input = parts.reduce(appendSegment, '');
  expect(requestsSchedule(input)).toBe(true);
  expect(appendSegment(input, 'ساعة ونص')).toBe(input);
  const draft = parseSchedule(input, {}, now);
  expect(parts.reduce((d, q) => parseSchedule(q, d, now), {})).toEqual(draft);
  const { task } = schedulePreview(draft, 'ar', now);
  expect(task?.subject).toBe('اللغة العربية');
  expect(task?.startsAt).toBe(new Date(2027, 0, 29, 17).toISOString());
  expect(task?.endsAt).toBe(new Date(2027, 0, 29, 18, 30).toISOString());
  expect(scheduleAction('نعم', false)).not.toBe('save');
  expect(scheduleAction('نعم', true)).toBe('save');
  expect(scheduleAction('لا', true)).toBe('cancel');
});
it('asks for ambiguity instead of guessing and rejects past times', () => {
  const d = parseSchedule('اعمل جلسة فيزياء اليوم الساعة ٥ لمدة ساعة', {}, now);
  expect(schedulePreview(d, 'ar', now).task).toBeUndefined();
  expect(schedulePreview(parseSchedule('صباحا', d, now), 'ar', now).task).toBeUndefined();
  expect(schedulePreview(parseSchedule('مساء', d, now), 'ar', now).task).toBeTruthy();
});
it('routes specific tools while asking only for missing exam length', () => {
  expect(voiceTool('امتحني في الفيزياء')).toBe('ask');
  expect(voiceTool('طويل', true)).toBe('long');
  expect(voiceTool('اعمل امتحان قصير')).toBe('short');
  expect(voiceTool('افتح السبورة')).toBe('board');
  expect(voiceTool('explain again')).toBe('');
  expect(voiceTool('Résume le cours')).toBe('summary');
});
