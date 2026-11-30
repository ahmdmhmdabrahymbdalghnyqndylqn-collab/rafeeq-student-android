export type ExamLineKind='question'|'option'|'answer'|'body';
export function examLines(content:string):{text:string;kind:ExamLineKind}[]{
 let current:ExamLineKind='body';
 return content.split('\n').map(raw=>{
 const text=raw.replace(/\*\*|__/g,'').trim();
 if(!text){current='body';return {text,kind:current};}
 if(/^(?:[-•]\s*)?(?:الإجابة(?: الصحيحة)?|الاجابة(?: الصحيحة)?|إجابة|الجواب|Correct answer|Answer)\s*[:：-]/iu.test(text))current='answer';
 else if(/^(?:[-•]\s*)?(?:سؤال|السؤال|Question|Q)\s*(?:[٠-٩0-9]+)?\s*[:：.\-]/iu.test(text)||/^\d+[.)]\s+/.test(text))current='question';
 else if(/^(?:[-•]\s*)?(?:[أابتجدهـب]|[A-D])\s*[).:\-：]\s*/iu.test(text)||/^(?:الاختيارات|الخيارات|Options)\s*[:：]/iu.test(text))current='option';
 return {text,kind:current};
 });
}
export function teacherPrompt(question:string,locale:'ar'|'en',exam:boolean):string{
 const lang=locale==='ar'?'أجب باللغة العربية.':'Respond entirely in English, even if the source or question is Arabic. Translate the explanation, question labels and options; preserve formulas and proper names.';
 const format=exam?(locale==='ar'?' لكل سؤال استخدم سطر سؤال: ثم الاختيارات أ) ب) ج) د) كل اختيار في سطر مستقل إذا كان متعدد الخيارات، ثم الإجابة: في سطر مستقل.':' For exams use Question: on its own line, A) B) C) D) choices each on a separate line when requested, and Answer: on a separate line.'): '';
 return (lang+format+'\n'+question).slice(0,1100);
}
