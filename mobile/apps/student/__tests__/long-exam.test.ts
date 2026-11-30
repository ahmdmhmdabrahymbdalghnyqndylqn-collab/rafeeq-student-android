import {requestedExamCount,examPairs,uniquePairs,formatExam,examBatchPrompt} from '../lib/long-exam';
it('recognizes explicit long exam requests without treating solve requests as generation',()=>{
 expect(requestedExamCount('اعمل امتحان ٣٠ سؤال')).toBe(30);
 expect(requestedExamCount('Create a 20-question exam')).toBe(20);
 expect(requestedExamCount('امتحان طويل')).toBe(15);
 expect(requestedExamCount('حل امتحان 20 سؤال')).toBe(0);
});
it('combines and numbers complete nonduplicate pairs',()=>{
 const first=examPairs('**سؤال 1:** ما الجاذبية؟\n**الإجابة:** قوة جذب');
 const more=examPairs('سؤال: ما الجاذبية؟\nالإجابة: قوة جذب\nسؤال: ما السرعة؟\nالإجابة: المسافة على الزمن');
 expect(first.length).toBe(1);
 expect(uniquePairs(first,more).length).toBe(1);
 expect(formatExam([...first,...uniquePairs(first,more)],'ar')).toContain('سؤال 2: ما السرعة؟');
 expect(examPairs('سؤال: غير مكتمل')).toEqual([]);
 expect(examBatchPrompt('اكتب امتحانًا',3,4,first,'ar')).toContain('بدءًا من 4');
});
