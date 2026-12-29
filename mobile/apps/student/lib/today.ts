import type {StudyTask} from './study-plan';

export function dailySummary(tasks:StudyTask[], ar:boolean, now=new Date()){
  const today=tasks.filter(t=>new Date(t.startsAt).toDateString()===now.toDateString())
    .sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt));
  if(!today.length)return ar?'ما عندك مهام مجدولة اليوم.':'No tasks scheduled today.';
  const list=(done:boolean)=>today.filter(t=>t.completed===done).map(t=>{
    const time=new Date(t.startsAt).toLocaleTimeString(ar?'ar':'en',{hour:'2-digit',minute:'2-digit'});
    return t.subject+'، '+t.title+(done?'':' '+time);
  }).join('، ')||(ar?'لا شيء':'None');
  return ar?'أنجزت اليوم: '+list(true)+'. المتبقي: '+list(false)+'.':'Completed today: '+list(true)+'. Remaining: '+list(false)+'.';
}
export const asksAboutToday=(q:string)=>/(اليوم|النهارده|today)/i.test(q)&&/(عملت|أنجز|انجز|مطلوب|مهام|جدول|باقي|عليّ|عندي|درست|خلصت|tasks?|schedule|done|complete|what did i)/i.test(q);
