import {examHtml} from '../lib/exam-pdf';
const questions=Array.from({length:15},(_,i)=>({prompt:'Q'+(i+1)+' <img src=x>',options:['A','B','C','D'],correct:1,explanation:'SECRET'+i}));
test('during an exam all questions are present without any answer key or injected markup',()=>{
 const html=examHtml({questions,language:'ar',topic:'<script>bad()</script>'});
 expect(html).toContain('dir="rtl"');
 expect(html.match(/<article>/g)).toHaveLength(15);
 expect(html).toContain('Q15 &lt;img');
 expect(html).not.toMatch(/SECRET|<script|<img|الإجابة الصحيحة/);
});
test('archive exports answers, score, corrections and missed questions only for this exam',()=>{
 const html=examHtml({questions,language:'ar',submitted:{0:1,1:0}});
 expect(html).toContain('1 / 15');
 expect(html).toContain('SECRET14');
 expect(html).toContain('دون إجابة');
 expect(html).toContain('الإجابة الصحيحة');
});
test.each(['en','fr'] as const)('single exam in %s',language=>{
 const html=examHtml({questions:questions.slice(0,3),language});
 expect(html).toContain('dir="ltr"');
 expect(html).not.toContain('Q4 ');
 expect(html).toContain(language==='fr'?'Épreuve':'Exam');
});
