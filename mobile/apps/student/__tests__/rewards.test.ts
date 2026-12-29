import {awardExam,rewardScore} from '../lib/rewards';
it('credits each completion once per account and retains earned levels',async()=>{
 expect(await rewardScore('student1',[])).toBe(0);
 expect(await rewardScore('student1',['a','a'])).toBe(10);
 await Promise.all([awardExam('student1','x'),awardExam('student1','x')]);
 expect(await rewardScore('student1',['a'])).toBe(25);
 expect(await rewardScore('student1',[])).toBe(25);
 expect(await rewardScore('student2',[])).toBe(0);
});
