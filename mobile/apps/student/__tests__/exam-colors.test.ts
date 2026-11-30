import {examLines,displayExamLines,teacherPrompt} from '../lib/exam-colors';
it('classifies questions, choices and correct answers in both languages',()=>{
 expect(examLines('سؤال 1: ما الناتج؟\nأ) 2\nب) 4\nالإجابة الصحيحة: ب').map(line=>line.kind)).toEqual(['question','option','option','answer']);
 expect(examLines('Question 1: What?\nA) One\nB) Two\nAnswer: B').map(line=>line.kind)).toEqual(['question','option','option','answer']);
 expect(teacherPrompt('اشرح الدرس','en',false)).toContain('Respond entirely in English');
});

it('marks only an explicitly identified choice inside its own question',()=>{
 const rows=displayExamLines('سؤال 1: ما الناتج؟\nأ) 2\nب) 4\nالإجابة الصحيحة: (ب)\nسؤال 2: آخر؟\nأ) نعم\nب) لا\nالإجابة: غير محددة');
 expect(rows.filter(r=>r.correct).map(r=>r.text)).toEqual(['4']);
 expect(displayExamLines('Question 1: What?\nA) One\nB) Two\nAnswer: B').filter(r=>r.correct).map(r=>r.text)).toEqual(['Two']);
 expect(displayExamLines('Question 1: What?\nA) One\nB) Two\nAnswer: Because of the rule').filter(r=>r.correct)).toHaveLength(0);
});
