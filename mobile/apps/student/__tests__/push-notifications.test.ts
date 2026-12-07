import { notifyCompetitionMessage } from '../lib/push-notifications';
import { supabase } from '../lib/supabase';

jest.mock('../lib/supabase', () => ({
  supabase: { functions: { invoke: jest.fn() } },
}));

const invoke = jest.mocked(supabase!.functions.invoke);

beforeEach(() => { invoke.mockReset(); });

it('dispatches the persisted message ID to the existing competition push function', async () => {
  invoke.mockResolvedValue({ data: { accepted: 1 }, error: null });
  await notifyCompetitionMessage('saved-message-id');
  expect(invoke).toHaveBeenCalledTimes(1);
  expect(invoke).toHaveBeenCalledWith('competition-chat-push', { body: { messageId: 'saved-message-id' } });
});

it('retries a transient failure without rejecting a saved chat message', async () => {
  invoke.mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({ data: { accepted: 1 }, error: null });
  await expect(notifyCompetitionMessage('saved-message-id')).resolves.toBeUndefined();
  expect(invoke).toHaveBeenCalledTimes(2);
});
