import AsyncStorage from '@react-native-async-storage/async-storage';
import * as N from 'expo-notifications';
import { questionsFor, profileTrack, submitDaily, dailyMistakes } from '../lib/daily';
import { dailyHistory, dailyProgress, localDay, type DailyAttempt } from '../lib/daily-history';
import { setDailyReminder, refreshDailyReminders, validTime } from '../lib/daily-reminders';
import { rewardScore } from '../lib/rewards';
import { supabase } from '../lib/supabase';
jest.mock('../lib/supabase', () => ({ supabase: { from: jest.fn() } }));
jest.mock('expo-notifications', () => ({
  AndroidImportance: { LOW: 2, NONE: 0 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  getAllScheduledNotificationsAsync: jest.fn(async () => []),
  setNotificationChannelAsync: jest.fn(async () => ({ importance: 2 })),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
  scheduleNotificationAsync: jest.fn(async () => 'test'),
}));
beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
});
it('uses the authenticated profile, keeps the last confirmed offline track per user and asks on unknown', async () => {
  const lookup = jest
    .fn()
    .mockResolvedValueOnce({ data: { study_track: 'math' } })
    .mockRejectedValueOnce(Error('offline'))
    .mockRejectedValueOnce(Error('offline'))
    .mockResolvedValueOnce({ data: { study_track: 'unknown' } });
  const db = {
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    maybeSingle: lookup,
  };
  (supabase!.from as jest.Mock).mockReturnValue(db);
  expect(await profileTrack('A')).toBe('math');
  expect(db.eq).toHaveBeenCalledWith('id', 'A');
  expect(await profileTrack('A')).toBe('math');
  expect(await profileTrack('B')).toBeNull();
  expect(await profileTrack('A')).toBeNull();
});
it('generates distinct daily prompts and four unique answers with language-independent grading for each track', () => {
  for (const track of ['literary', 'math', 'scientific'] as const) {
    const prompts = new Set<string>(),
      positions = new Set<number>(),
      subjects = new Set<string>();
    for (let i = 0; i < 776; i++) {
      const day = localDay(new Date(2028, 0, i + 1));
      const q = questionsFor('me', track, day);
      prompts.add(q.en.prompt);
      positions.add(q.en.correct);
      subjects.add(q.en.subject);
      for (const version of Object.values(q)) {
        if (
          new Set(version.options).size !== 4 ||
          version.correct !== q.en.correct ||
          !version.explanation ||
          !version.options[version.correct]
        )
          throw Error(JSON.stringify(version));
      }
    }
    expect(prompts.size).toBe(776);
    expect(positions.size).toBe(4);
    expect([...subjects].sort()).toEqual(
      track === 'literary'
        ? ['Geography', 'History']
        : track === 'math'
          ? ['Chemistry', 'Mathematics', 'Physics']
          : ['Biology', 'Chemistry', 'Physics'],
    );
  }
});
it('retains the first answer across concurrent taps and reopens and isolates notebook and points', async () => {
  const day = localDay(),
    correct = questionsFor('me', 'math', day).ar.correct;
  await Promise.all([
    submitDaily('me', 'math', day, correct),
    submitDaily('me', 'math', day, (correct + 1) % 4),
  ]);
  await submitDaily('me', 'math', day, correct);
  expect(await rewardScore('me', [])).toBe(20);
  expect(await dailyHistory('me')).toHaveLength(1);
  expect(await dailyMistakes('me')).toHaveLength(0);
  const wrong = (questionsFor('other', 'literary', day).en.correct + 1) % 4;
  await submitDaily('other', 'literary', day, wrong);
  expect((await dailyMistakes('other'))[0].selected).toBe(wrong);
  expect(await rewardScore('other', [])).toBe(0);
  await expect(submitDaily('me', 'math', '2001-01-01', correct)).rejects.toThrow();
});
it('grants one 30-point bonus at day three and keeps the highest unlocked streak after a gap', () => {
  const history: DailyAttempt[] = Array.from({ length: 30 }, (_, i) => {
    const day = localDay(new Date(2028, 1, i + 1)),
      questions = questionsFor('me', 'math', day);
    return { day, questions, track: 'math', selected: questions.ar.correct };
  });
  expect(dailyProgress(history.slice(0, 3), '2028-02-03')).toEqual({
    current: 3,
    best: 3,
    points: 90,
  });
  expect(dailyProgress(history, '2028-03-01')).toEqual({ current: 30, best: 30, points: 630 });
  expect(dailyProgress([...history, ...history], '2028-03-05')).toEqual({
    current: 0,
    best: 30,
    points: 630,
  });
});
it('keeps reminders optional, schedules only unanswered dates, and cancels today on submission', async () => {
  expect(validTime('24:00')).toBe(false);
  await refreshDailyReminders('me');
  expect(N.scheduleNotificationAsync).not.toHaveBeenCalled();
  await submitDaily('me', 'math', localDay(), 0);
  expect(N.cancelScheduledNotificationAsync).toHaveBeenCalledWith('daily-me-' + localDay());
  await setDailyReminder('me', '18:10', 'fr');
  const calls = jest.mocked(N.scheduleNotificationAsync).mock.calls;
  expect(calls).toHaveLength(27);
  expect(new Set(calls.map(([r]) => r.identifier)).size).toBe(27);
  expect(calls[0][0].content.data).toEqual({
    type: 'daily-challenge',
    userId: 'me',
    day: expect.any(String),
  });
  expect(calls[0][0].trigger).toEqual(expect.objectContaining({ date: expect.any(Date) }));
  expect(calls[0][0].content.sound).toBe(false);
});
