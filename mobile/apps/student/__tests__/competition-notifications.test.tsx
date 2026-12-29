import { enqueue, flushOutbox, queued, discard } from '../lib/competition-outbox';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { CompetitorChat } from '../components/CompetitorChat';
import { supabase } from '../lib/supabase';
jest.mock('expo-crypto', () => ({ randomUUID: () => 'msg' }));
jest.mock('../components/AppSurface', () => ({
  AppSurface: jest.requireActual('react-native').View,
  GlassPanel: jest.requireActual('react-native').View,
  Material: () => null,
  palette: {},
  pearlGlass: {},
}));
jest.mock('../components/Premium', () => ({ TitleBar: () => null, JewelButton: () => null }));
jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'student' } } } }) },
    rpc: async (name: string) => ({
      data:
        name === 'rafeeq_chat_contacts'
          ? [{ peer_id: 'peer', room_id: 'room', display_name: 'Peer' }]
          : [],
    }),
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: jest.fn(),
    from: jest.fn(),
    functions: { invoke: jest.fn(async () => ({ data: { accepted: 1 } })) },
  },
}));
it('keeps an emoji draft across a lost response and pushes the saved ID once on retry', async () => {
  const insert = jest.fn().mockRejectedValue(new Error('offline'));
  const query = {
    insert,
    select: jest.fn().mockReturnThis(),
    eq: jest.fn().mockReturnThis(),
    maybeSingle: async () => ({ data: { id: 'msg' } }),
  };
  (supabase!.from as jest.Mock).mockReturnValue(query);
  const chat = (
    <CompetitorChat userId="student" initialPeer="peer" visible locale="en" close={() => {}} />
  );
  const screen = await render(chat);
  await fireEvent.press(await screen.findByLabelText('Emoji'));
  await fireEvent.press(await screen.findByText('😀'));
  await fireEvent.press(screen.getByLabelText('Send'));
  await screen.findByText(/Retrying automatically/);
  expect(insert).toHaveBeenCalledWith(expect.objectContaining({ id: 'msg', content: '😀' }));
  await screen.unmount();
  await render(chat);
  await waitFor(() =>
    expect(supabase!.functions.invoke).toHaveBeenCalledWith('competition-chat-push', {
      body: { messageId: 'msg' },
    }),
  );
  expect(insert).toHaveBeenCalledTimes(1);
  expect(supabase!.functions.invoke).toHaveBeenCalledTimes(1);
});

it('drains only the signed-in account in order and ignores overlapping retries', async () => {
  const message = {
    user: 'student',
    id: 'one',
    room: 'room',
    peer: 'peer',
    content: 'hello',
    created: 1,
    attachment: null,
  };
  const other = { ...message, user: 'other', id: 'other' };
  await enqueue(other);
  await enqueue({ ...message, id: 'two', created: 2 });
  await enqueue(message);
  const insert = jest.fn().mockResolvedValue({ error: null });
  (supabase!.from as jest.Mock).mockReturnValue({ insert });
  const notify = jest.fn(async () => ({ ok: true }));
  await flushOutbox('other', notify);
  expect(insert).not.toHaveBeenCalled();
  await Promise.all([flushOutbox('student', notify), flushOutbox('student', notify)]);
  expect(insert.mock.calls.map(([row]) => row.id)).toEqual(['one', 'two']);
  expect(await queued('student')).toEqual([]);
  expect(await queued('other')).toEqual([other]);
  await discard(other);
});
