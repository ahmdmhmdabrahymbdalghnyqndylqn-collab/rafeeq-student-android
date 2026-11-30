import {examLines,teacherPrompt} from '../lib/exam-colors';
it('classifies questions, choices and correct answers in both languages',()=>{
 expect(examLines('سؤال 1: ما الناتج؟\nأ) 2\nب) 4\nالإجابة الصحيحة: ب').map(line=>line.kind)).toEqual(['question','option','option','answer']);
 expect(examLines('Question 1: What?\nA) One\nB) Two\nAnswer: B').map(line=>line.kind)).toEqual(['question','option','option','answer']);
 expect(teacherPrompt('اشرح الدرس','en',false)).toContain('Respond entirely in English');
});
