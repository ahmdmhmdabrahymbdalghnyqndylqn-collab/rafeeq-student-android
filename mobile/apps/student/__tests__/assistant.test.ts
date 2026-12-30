import { memoryEnabled } from '../lib/feedback';
import { accountReply, rememberStudy, resumeStudy } from '../lib/assistant';
import { notifyCompetitionMessage } from '../lib/competition-push';
import { supabase } from '../lib/supabase';
jest.mock('../lib/feedback', () => ({ memoryEnabled: jest.fn(async () => true) }));
jest.mock('../lib/study-plan', () => ({ loadStudyTasks: async () => [] }));
jest.mock('../lib/supabase', () => ({
  supabase: {
    auth: { getSession: async () => ({ data: { session: { user: { id: 'a' } } } }) },
    rpc: jest.fn(async () => ({ data: [{ points: 17, wins: 3, losses: 1, draws: 0 }] })),
    from: () => ({
      select: () => ({
        eq: (_: string, id: string) => ({
          maybeSingle: async () => ({ data: { requests: id === 'a' ? ['اشرح الطاقة'] : [] } }),
        }),
      }),
    }),
    functions: { invoke: jest.fn(async () => ({ data: { accepted: 0 } })) },
  },
}));
const a = { id: 'a', user_metadata: { display_name: 'أحمد محمد' } };
test('personal replies do not drag an old exam into greetings', async () => {
  expect(await accountReply('مرحبا', true, a)).toContain('أستاذ أحمد');
  expect(await accountReply('طيب أنت كويس؟', true, a, 'امتحان طويل')).toContain('بخير');
  expect(await accountReply('كم نقاط فوزي', true, a)).toContain('17');
});
test('recall is scoped and activated on request', async () => {
  expect(await accountReply('شو كنت طالب', true, a)).toContain('الطاقة');
  expect(await resumeStudy('كمل آخر درس', 'a')).toContain('الطاقة');
  expect(await resumeStudy('كمل آخر درس', 'b')).not.toContain('الطاقة');
  expect(await resumeStudy('كيفك', 'a')).toBe('كيفك');
});
test('skip stale sessions and private detail', async () => {
  jest.clearAllMocks();
  await rememberStudy('b', 'اشرح الحركة');
  await rememberStudy('a', 'اشرح كلمة المرور');
  expect(supabase!.rpc).not.toHaveBeenCalled();
  await rememberStudy('a', 'اشرح الحركة');
  expect(supabase!.rpc).toHaveBeenCalledTimes(1);
});
test('zero accepted devices is not push success', async () => {
  expect((await notifyCompetitionMessage('mock')).ok).toBe(false);
  (supabase!.functions.invoke as jest.Mock).mockResolvedValueOnce({ data: { accepted: 1 } });
  expect((await notifyCompetitionMessage('mock')).ok).toBe(true);
});

test('opt-out prevents both recall and writes', async () => {
  (memoryEnabled as jest.Mock).mockResolvedValue(false);
  jest.clearAllMocks();
  expect(await resumeStudy('كمل آخر درس', 'a')).toBe('كمل آخر درس');
  expect(await accountReply('شو كنت طالب', true, a)).not.toContain('الطاقة');
  await rememberStudy('a', 'اشرح الطاقة');
  expect(supabase!.rpc).not.toHaveBeenCalled();
});

it('answers the exact greetings in the report locally without swallowing real questions',async()=>{
 for(const q of ['معلم كيفك','كيفك يا معلم؟','يا معلم، كيف حالك؟','كيفك يا رفيق','معلّم كيفك انت','أهلاً يا أستاذ']){
   expect(await accountReply(q,true,undefined)).toBeTruthy();
 }
 expect(await accountReply('يا معلم كيفك اشرح الانقسام',true,undefined)).toBeNull();
});
