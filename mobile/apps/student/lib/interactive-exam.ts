import {examPairs} from './long-exam';
export type QuizQuestion={prompt:string;options:string[];correct:number;explanation:string};
export function parseQuiz(raw:string):QuizQuestion[]{
 // The current worker returns JSON; older workers and cached replies may use text.
 const cleaned=raw.trim().replace(/^\s*```(?:json)?\s*/iu,'').replace(/\s*```\s*$/u,'');
 const start=cleaned.indexOf('{'),end=cleaned.lastIndexOf('}');
 if(start>=0&&end>start){
  try{
   const parsed=JSON.parse(cleaned.slice(start,end+1)) as {questions?:unknown[]};
   if(Array.isArray(parsed.questions)){
    return parsed.questions.flatMap(value=>{
     if(!value||typeof value!=='object')return [];
     const q=value as {prompt?:unknown;options?:unknown;answerIndex?:unknown;explanation?:unknown};
     const prompt=typeof q.prompt==='string'?q.prompt.trim():'';
     const options=Array.isArray(q.options)?q.options.map(o=>typeof o==='string'?o.trim():''):[];
     const correct=q.answerIndex;
     if(!prompt||options.length!==4||options.some(o=>!o)||new Set(options).size!==4||typeof correct!=='number'||!Number.isInteger(correct)||correct<0||correct>3)return [];
     return [{prompt,options,correct,explanation:typeof q.explanation==='string'?q.explanation.trim():''}];
    });
   }
  }catch{ /* recover legacy text below */ }
 }
 return examPairs(raw).flatMap(pair=>{
 const lines=pair.question.split('\n');const prompt:string[]=[];const options:string[]=[];const keys:string[]=[];
 for(const line of lines){const match=line.trim().match(/^(?:[-•]\s*)?([أإاآبجدA-D])\s*[).:\-：]\s*(.+)$/iu);if(match?.[1]&&match[2]){keys.push(norm(match[1]));options.push(match[2].trim());}else if(!options.length)prompt.push(line.trim());}
 const match=pair.answer.match(/^\s*\(?\s*([أإاآبجدA-D])(?=\s|[).:\-：]|$)/iu);const correct=match?.[1]?keys.indexOf(norm(match[1])):-1;
 if(!prompt.join(' ').trim()||options.length!==4||new Set(keys).size!==4||new Set(options).size!==4||correct<0)return [];
 return [{prompt:prompt.join(' '),options,correct,explanation:pair.answer.replace(/^.*?(?:\n|$)/u,'').trim()}];
 });
}
export function quizQuestionKey(v:string){return v.normalize('NFKC').toLowerCase().replace(/[\u064b-\u065f\u0640]/gu,'').replace(/[أإآ]/gu,'ا').replace(/[^\p{L}\p{N}]/gu,'');}
export function freshQuizQuestions(previous:QuizQuestion[],incoming:QuizQuestion[],limit:number){const seen=new Set(previous.map(q=>quizQuestionKey(q.prompt)));return incoming.filter(q=>{const k=quizQuestionKey(q.prompt);if(!k||seen.has(k))return false;seen.add(k);return true;}).slice(0,limit);}
function norm(v:string){return ({أ:'A',إ:'A',ا:'A',آ:'A',ب:'B',ج:'C',د:'D'} as Record<string,string>)[v]??v.toUpperCase();}
export function quizReport(questions:QuizQuestion[],answers:Record<number,number>,ar:boolean){
 const score=questions.filter((q,i)=>answers[i]===q.correct).length;
 return (ar?'النتيجة: ':'Score: ')+score+'/'+questions.length+'\n\n'+questions.map((q,i)=>(ar?'سؤال ':'Question ')+(i+1)+': '+q.prompt+'\n'+q.options.map((o,j)=>'ABCD'[j]+') '+o).join('\n')+'\n'+(ar?'اختيارك: ':'Your choice: ')+(q.options[answers[i]??-1]??'—')+'\n'+(ar?'الإجابة الصحيحة: ':'Answer: ')+'ABCD'[q.correct]+') '+q.options[q.correct]+'\n'+q.explanation).join('\n\n');
}
export function isQuizRequest(text:string){return /(?:امتحان|اختبار|quiz|exam)/iu.test(text)&&!/(?:حل|جاوب|أجب|answer|solve)\s+(?:هذا|هذه|the|this)?\s*(?:امتحان|اختبار|exam|quiz)/iu.test(text);}
