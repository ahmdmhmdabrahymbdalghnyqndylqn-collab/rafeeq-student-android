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
 const format=exam?(locale==='ar'?' لكل سؤال استخدم سطر سؤال: ثم الاختيارات أ) ب) ج) د) كل اختيار في سطر مستقل إذا كان متعدد الخيارات، ثم الإجابة الصحيحة: مع حرف الخيار الصحيح صراحةً في سطر مستقل، ثم الشرح: عند الحاجة.':' For exams use Question: on its own line, A) B) C) D) choices each on a separate line when requested, and Answer: with the correct choice letter on a separate line, then Explanation: if needed.'): '';
 return (lang+format+'\n'+question).slice(0,1100);
}

export type DisplayExamLine={text:string;kind:ExamLineKind|'explanation';letter?:string;correct?:boolean};
const optionPattern=/^(?:[-•]\s*)?([أإاآبجدA-D])\s*[).:\-：]\s*(.+)$/iu;
const normalizeLetter=(letter:string)=>(({أ:'A',إ:'A',ا:'A',آ:'A',ب:'B',ج:'C',د:'D'} as Record<string,string>)[letter]??letter.toUpperCase());
export function displayExamLines(content:string):DisplayExamLine[]{
 const rows:DisplayExamLine[]=examLines(content).map(line=>({...line}));
 let start=0;
 for(let i=0;i<rows.length;i++){
  const row=rows[i]!;
  if(/^(?:سؤال|السؤال|Question|Q)\s*(?:[٠-٩0-9]+)?\s*[:：.\-]/iu.test(row.text)||row.kind==='question'&&/^\d+[.)]\s+/.test(row.text))start=i;
  const option=row.text.match(optionPattern);
  if(row.kind==='option'&&option){row.letter=option[1];row.text=option[2]!;}
  if(/^(?:الشرح|التفسير|التوضيح|Explanation|Rationale)\s*[:：]/iu.test(row.text)){row.kind='explanation';continue;}
  if(row.kind!=='answer')continue;
  const answer=row.text.match(/^(?:الإجابة(?: الصحيحة)?|الاجابة(?: الصحيحة)?|إجابة|الجواب|Correct answer|Answer)\s*[:：-]\s*\(?\s*([أإاآبجدA-D])(?=\s|[).:\-：]|$)/iu);
  if(!answer?.[1])continue;
  const matches=rows.slice(start,i).filter(item=>item.letter&&normalizeLetter(item.letter)===normalizeLetter(answer[1]!));
  if(matches.length===1)matches[0]!.correct=true;
 }
 return rows;
}
