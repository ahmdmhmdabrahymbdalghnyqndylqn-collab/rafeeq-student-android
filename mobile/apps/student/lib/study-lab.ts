import type {QuizQuestion} from './interactive-exam';
import type {DailyAttempt} from './daily-history';

export type StudyRecord={
  id:string; role:'student'|'assistant';content:string;topic?:string;
  quiz?:QuizQuestion[];submitted?:Record<number,number>;gradedAt?:number;
  preparedMs?:number;deadline?:number;
};
export type Drill=QuizQuestion&{key:string;topic:string;selected?:number;at:number};
export type Recall={stage:number;due:number;best?:number;last:number;success:boolean};
export function pool(records:StudyRecord[],daily:DailyAttempt[],lang:'ar'|'en'|'fr',fallback:string):Drill[]{
  const exams=records.flatMap(m=>m.submitted&&m.quiz?m.quiz.map((q,i)=>({
    ...q,key:m.id+':'+i,topic:m.topic||fallback,selected:m.submitted?.[i],
    at:m.gradedAt??m.deadline??(Number(m.id.split('-')[0])||0),
  })):[]);
  const challenges=daily.map(a=>{
    const q=a.questions[lang];
    return {...q,options:[...q.options],key:'daily:'+a.day,topic:q.subject,selected:a.selected,at:new Date(a.day+'T00:00:00').getTime()};
  });
  return [...exams,...challenges].sort((a,b)=>b.at-a.at);
}
export function nextRecall(old:Recall|undefined,success:boolean,elapsed:number,now:number):Recall{
  const stage=success?Math.min(5,(old?.stage??0)+1):0;
  return {stage,due:now+(success?[0,1,3,7,14,30][stage]!*86400000:600000),
    best:success?Math.min(old?.best??Infinity,elapsed):old?.best,last:elapsed,success};
}
export function readiness(items:Drill[]){
  return items.length?Math.round(100*items.filter(q=>q.selected===q.correct).length/items.length):null;
}
export function rescue(items:Drill[],minutes:number){
  const weights=new Map<string,number>();
  for(const q of items)weights.set(q.topic,(weights.get(q.topic)??0)+(q.selected===q.correct?1:4));
  const top=[...weights].sort((a,b)=>b[1]-a[1]).slice(0,Math.min(5,minutes));
  let left=minutes,weight=top.reduce((sum,[,n])=>sum+n,0);
  return top.map(([topic,n],i)=>{
    const time=Math.min(left-(top.length-i-1),Math.max(1,Math.round(n*left/weight)));
    left-=time;weight-=n;
    return {topic,time};
  });
}
export function spokenOption(text:string,options:string[]){
  const norm=(s:string)=>s.toLowerCase().replace(/[أإآ]/gu,'ا').replace(/[^\p{L}\p{N}]/gu,'');
  const answer=norm(text);
  const exact=options.findIndex(o=>norm(o)===answer);
  if(exact>=0&&answer)return exact;
  return [['1','١','الاول','الاولى','واحد','one','first','a','un','premier','ا'],
    ['2','٢','الثاني','الثانية','اثنين','two','second','b','deux','deuxieme','ب'],
    ['3','٣','الثالث','الثالثة','ثلاثة','three','third','c','trois','troisieme','ج'],
    ['4','٤','الرابع','الرابعة','اربعة','four','fourth','d','quatre','quatrieme','د']]
    .findIndex(group=>group.includes(answer.normalize('NFD').replace(/\p{M}/gu,'')));
}
export function rotateChoices(q:QuizQuestion,position:number){
  const shift=(q.correct-position+4)%4;
  return {...q,correct:position,options:[...q.options.slice(shift),...q.options.slice(0,shift)]};
}
