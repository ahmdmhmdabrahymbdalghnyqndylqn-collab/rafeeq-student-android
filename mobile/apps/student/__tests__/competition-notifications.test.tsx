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
  await screen.findByText(/Send unconfirmed/);
  expect(insert).toHaveBeenCalledWith(expect.objectContaining({ id: 'msg', content: '😀' }));
  await screen.unmount();
  const reopened = await render(chat);
  await fireEvent.press(await reopened.findByLabelText('Send'));
  await waitFor(() =>
    expect(supabase!.functions.invoke).toHaveBeenCalledWith('competition-chat-push', {
      body: { messageId: 'msg' },
    }),
  );
  expect(insert).toHaveBeenCalledTimes(1);
  expect(supabase!.functions.invoke).toHaveBeenCalledTimes(1);
});
