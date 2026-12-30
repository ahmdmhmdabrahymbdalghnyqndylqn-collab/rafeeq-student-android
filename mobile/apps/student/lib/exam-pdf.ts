import type { QuizQuestion } from './interactive-exam';

type ExamSheet = {
  questions: QuizQuestion[];
  language: 'ar' | 'fr' | 'en';
  topic?: string;
  submitted?: Record<number,number>;
};
const escapeText=(value:string)=>value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');

export function examHtml({questions,language,topic,submitted}:ExamSheet){
  const ar=language==='ar';
  const tr=(arabic:string,english:string,french:string)=>ar?arabic:language==='fr'?french:english;
  const title=submitted?tr('مراجعة الامتحان','Exam review','Correction'):tr('ورقة الامتحان','Exam paper','Épreuve');
  const letters=ar?['أ','ب','ج','د']:['A','B','C','D'];
  const score=submitted?questions.filter((q,i)=>q.correct===submitted[i]).length:0;
  const count=questions.length;
  const info=submitted?tr('النتيجة','Score','Note')+' <bdi dir="ltr">'+score+' / '+count+'</bdi>':
    count+tr(count>10?' سؤالًا':' أسئلة',' questions',' questions')+' · '+count+tr(count>10?' دقيقة':' دقائق',' min',' min');
  const rows=questions.map((q,i)=>{
    const options=q.options.map((option,j)=>'<div class="option"><b>'+letters[j]+'</b> <bdi>'+escapeText(option)+'</bdi></div>').join('');
    let correction='';
    if(submitted){
      const answer=submitted[i];
      const chosen=answer===undefined?undefined:letters[answer];
      correction='<aside>'+tr('إجابتك','Your answer','Votre réponse')+' · '+(chosen??tr('دون إجابة','Unanswered','Sans réponse'))+
        ' &nbsp; | &nbsp; '+tr('الإجابة الصحيحة','Correct answer','Bonne réponse')+' · '+letters[q.correct]+
        (q.explanation?'<p dir="auto">'+escapeText(q.explanation)+'</p>':'')+'</aside>';
    }
    return '<article><h2><span>'+(i+1)+'</span> <bdi>'+escapeText(q.prompt)+'</bdi></h2>'+options+correction+'</article>';
  }).join('');
  return `<!doctype html><html lang="${language}" dir="${ar?'rtl':'ltr'}"><head><meta charset="utf-8">
<title>Rafeeq – ${title}</title><style>
@page{size:A4;margin:15mm 14mm}
*{box-sizing:border-box}body{margin:0;font:11.5pt/1.6 Arial,sans-serif;color:#271b12;overflow-wrap:anywhere}
header{border-bottom:2px solid #ae8047;padding-bottom:10px;break-after:avoid}
strong{color:#80521f;font-size:16pt}small{float:${ar?'left':'right'};font-size:11pt}
h1{font-size:17pt;margin:5px 0}article{padding:12px 0;border-bottom:1px solid #d9c7b2;break-inside:avoid;page-break-inside:avoid}
h2{font-size:12pt;line-height:1.65;margin:0 0 6px;break-after:avoid}span,b{display:inline-block;text-align:center;min-width:26px;color:#774719}
span{border:1px solid #c1a17b;border-radius:9px;margin-inline-end:5px}
.option{padding-inline-start:12px;break-inside:avoid}bdi,p{white-space:pre-wrap}
aside{border-inline-start:3px solid #ac7b42;margin-top:8px;padding-inline-start:10px;color:#563813;font-weight:bold;break-inside:avoid}
p{margin:2px 0;font-weight:normal;color:#30261d}
</style></head><body><header><strong>${tr('رفيق','Rafeeq','Rafeeq')}</strong><small>${info}</small>
<h1>${title}</h1>${topic?'<bdi>'+escapeText(topic)+'</bdi>':''}</header>${rows}</body></html>`;
}
