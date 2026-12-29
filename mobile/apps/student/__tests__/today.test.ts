import {dailySummary,asksAboutToday} from '../lib/today';
it('uses only today and separates completed tasks',()=>{
 const now=new Date(2026,4,10,11);
 const item={id:'1',subject:'رياضيات',title:'تفاضل',completed:true,startsAt:now.toISOString(),endsAt:now.toISOString()};
 const answer=dailySummary([item,{...item,title:'تكامل',completed:false},{...item,title:'قديم',startsAt:new Date(2026,4,9).toISOString()}],true,now);
 expect(answer).toMatch(/أنجزت اليوم.*تفاضل.*المتبقي.*تكامل/);
 expect(answer).not.toContain('قديم');
 expect(asksAboutToday('شو المطلوب مني اليوم؟')).toBe(true);
 expect(asksAboutToday('أنا شو عملت اليوم')).toBe(true);
 expect(asksAboutToday('اشرح التكامل')).toBe(false);
});
