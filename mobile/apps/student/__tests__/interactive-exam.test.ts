import {parseQuiz,quizReport} from '../lib/interactive-exam';
it('parses only complete options and produces a report for the student selections',()=>{
 const q=parseQuiz('سؤال: ما وحدة القوة؟\nأ) جول\nب) نيوتن\nج) متر\nد) واط\nالإجابة الصحيحة: ب\nالشرح: وحدة القوة هي النيوتن');
 expect(q).toHaveLength(1);expect(q[0]?.correct).toBe(1);expect(quizReport(q,{0:2},true)).toContain('0/1');expect(quizReport(q,{0:1},true)).toContain('1/1');
 expect(parseQuiz('سؤال: مثال\nالإجابة: ب')).toHaveLength(0);
});
