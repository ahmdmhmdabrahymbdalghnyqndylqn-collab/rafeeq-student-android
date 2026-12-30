import {pool,readiness,spokenOption,rescue,nextRecall,rotateChoices} from '../lib/study-lab';
const q={prompt:'Test',options:['a','b','c','d'],correct:1,explanation:'reason',subject:'English'};
it('combines graded exams and daily attempts without leaking unsubmitted questions',()=>{
 const data=pool([{id:'1',role:'assistant',content:'',quiz:[q],topic:'Math',submitted:{0:1},gradedAt:100},{id:'2',role:'assistant',content:'',quiz:[q]}],
 [{day:'2026-03-01',questions:{ar:q,en:q,fr:q},selected:0,track:'math'}],'en','Exam');
 expect(data).toHaveLength(2);
 expect(readiness(data)).toBe(50);
 expect(readiness([])).toBeNull();
 expect(rescue(data,45)).toEqual([{topic:'English',time:36},{topic:'Math',time:9}]);
});
it('uses time measured on correct answers and resets spacing after an error',()=>{
 const one=nextRecall(undefined,true,7000,100);
 expect(one.due).toBe(86400100);
 const two=nextRecall(one,true,4100,200);
 expect(two.best).toBe(4100);
 const wrong=nextRecall(two,false,10,300);
 expect(wrong.best).toBe(4100);
 expect(wrong.due).toBe(600300);
});
it('recognizes oral numbers and rotates answer positions without changing the key',()=>{
 for(const word of ['٢','اثنين','deux','second'])expect(spokenOption(word,q.options)).toBe(1);
 expect(spokenOption('maybe',q.options)).toBe(-1);
 for(let i=0;i<4;i++)expect(rotateChoices(q,i).options[i]).toBe('b');
});
