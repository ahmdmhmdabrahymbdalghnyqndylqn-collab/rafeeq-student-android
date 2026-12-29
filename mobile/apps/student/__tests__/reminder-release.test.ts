import * as Notifications from 'expo-notifications';
import { createStudyTask, removeReminder } from '../lib/study-plan';
jest.mock('expo-crypto', () => ({ randomUUID: () => 'test-task' }));
jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'timer-test' } } } }) },
    rpc: async () => ({ error: null }),
  },
}));
it('requests one reminder at the saved session time and cancels it when removed', async () => {
  const start = new Date(Date.now() + 120000);
  const task = await createStudyTask({
    subject: 'رياضيات',
    title: 'الجبر',
    startsAt: start.toISOString(),
    endsAt: new Date(start.getTime() + 3600000).toISOString(),
  });
  expect(Notifications.scheduleNotificationAsync).toHaveBeenCalledWith(
    expect.objectContaining({
      trigger: expect.objectContaining({ date: start }),
      content: expect.objectContaining({ body: expect.stringContaining('رياضيات') }),
    }),
  );
  await removeReminder(task);
  expect(Notifications.cancelScheduledNotificationAsync).toHaveBeenCalledWith('test-reminder');
});
it('identifies the session and account on a reminder tap', async () => {
  const start = new Date(Date.now() + 120000);
  const task = await createStudyTask({
    subject: 'Math',
    title: 'Algebra',
    startsAt: start.toISOString(),
    endsAt: new Date(start.getTime() + 3600000).toISOString(),
  });
  expect(Notifications.scheduleNotificationAsync).toHaveBeenLastCalledWith(
    expect.objectContaining({
      identifier: 'study-' + task.id,
      content: expect.objectContaining({
        body: expect.stringContaining('Math · Algebra'),
        data: {
          type: 'study-start',
          taskId: task.id,
          userId: 'timer-test',
          startsAt: task.startsAt,
        },
      }),
    }),
  );
});
