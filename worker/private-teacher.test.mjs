import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const source=await readFile(new URL('./private-teacher.js',import.meta.url),'utf8');
const {default:worker}=await import('data:text/javascript;base64,'+Buffer.from(source).toString('base64'));
const roomId='12345678-1234-4234-8234-123456789abc';
const makeEnv=(response,requests)=>({
 SUPABASE_URL:'https://test.invalid',
 SUPABASE_PUBLISHABLE_KEY:'test-key',
 COMPETITION_KEY:'test-secret',
 DB:{prepare:()=>({bind:()=>({first:async()=>({count:1}),run:async()=>({success:true,meta:{changes:1}}),all:async()=>({results:[{id:'a',subject:'الرياضيات',book_title:'الرياضيات',page:12,text:'مشتقة الدالة الثابتة صفر'}]})})})},
 VECTOR_INDEX:{query:async()=>({matches:[{id:'a'}]})},
 AI:{run:async(model,params)=>{if(params.text)return {data:[Array(1024).fill(0)]};requests.push(params);
 if(params.temperature===0){
  const questions=JSON.parse(params.messages[1].content).questions;
  const items=(typeof response==='string'?JSON.parse(response):response).questions;
  return {response:{answers:questions.map(q=>items.find(item=>item.prompt===q.prompt)?.answerIndex)}};
 }
 return {response};}}
});
const request=(path,body,headers={})=>new Request('https://worker.invalid'+path,{method:'POST',headers:{'content-type':'application/json',...headers},body:JSON.stringify(body)});
test('teacher exam budget and exclusion history are respected',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>Response.json({id:roomId});
 try{
  const calls=[];
  const res=await worker.fetch(request('/chat',{message:'امتحان طويل',examCount:5,avoidQuestions:['سؤال سابق'],examNonce:'unique-batch'},{authorization:'Bearer test'}),makeEnv('جواب',calls));
  assert.equal(res.status,200);
  assert.equal(calls.length,1);
  assert.ok(calls[0].max_completion_tokens>=1800);
  assert.match(calls[0].messages[0].content,/سؤال سابق/);
  assert.match(calls[0].messages[0].content,/unique-batch/);
  assert.match(calls[0].messages[0].content,/أربع خطوات مترابطة/);
 }finally{globalThis.fetch=original;}
});
test('competition uses a room-specific prompt and rejects duplicates',async()=>{
 const question=i=>({prompt:'سؤال '+i,options:['أ','ب','ج','د'],answerIndex:1});
 const calls=[];
 const body={roomId,subject:'الرياضيات',difficulty:'medium',questionCount:5,avoidQuestions:['سؤال سابق']};
 const headers={'x-rafeeq-competition-key':'test-secret'};
 const valid=await worker.fetch(request('/competition',body,headers),makeEnv(JSON.stringify({questions:Array.from({length:5},(_,i)=>question(i))}),calls));
 assert.equal(valid.status,200);
 assert.equal((await valid.json()).questions.length,5);
 assert.match(calls[0].messages[1].content,new RegExp(roomId));
 assert.match(calls[0].messages[1].content,/سؤال سابق/);
 const invalid=await worker.fetch(request('/competition',body,headers),makeEnv(JSON.stringify({questions:Array(5).fill(question(1))}),[]));
 assert.equal(invalid.status,502);
});
test('unauthenticated teacher request is rejected',async()=>{
 const response=await worker.fetch(request('/chat',{message:'hello'}),makeEnv('unused',[]));
 assert.equal(response.status,401);
});

test('authenticated competition participant can receive an exclusion list without a server key',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async(url)=>{
  const value=String(url);
  if(value.endsWith('/auth/v1/user'))return Response.json({id:'12345678-1234-4234-8234-123456789abd'});
  return Response.json([{id:roomId,room_id:roomId}]);
 };
 try{
  const calls=[];
  const questions=Array.from({length:5},(_,i)=>({prompt:'سؤال '+i,options:['أ','ب','ج','د'],answerIndex:1}));
  const res=await worker.fetch(request('/competition',{roomId,subject:'الرياضيات',difficulty:'medium',questionCount:5,avoidQuestions:['سؤال سابق']},{authorization:'Bearer test'}),makeEnv(JSON.stringify({questions}),calls));
  assert.equal(res.status,200);
  assert.match(calls[0].messages[1].content,/سؤال سابق/);
 }finally{globalThis.fetch=original;}
});

test('eight-question teacher reply is not truncated at the old 7000 character cap',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async()=>Response.json({id:roomId});
 try{const calls=[];const answer='س'.repeat(8500);const res=await worker.fetch(request('/chat',{message:'امتحان طويل',examCount:8},{authorization:'Bearer test'}),makeEnv(answer,calls));assert.equal(res.status,200);assert.equal((await res.json()).answer.length,8500);assert.ok(calls[0].max_completion_tokens>=3200);}finally{globalThis.fetch=original;}
});

test('structured exam format, user-level rate limit and detailed answers are supported',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async()=>Response.json({id:roomId});
 try{
  const calls=[];const answer={questions:[{prompt:'سؤال',options:['1','2','3','4'],answerIndex:0,explanation:'شرح'}]};
  const res=await worker.fetch(request('/chat',{message:'امتحان',examCount:1,quizFormat:'json'},{authorization:'Bearer test'}),makeEnv(answer,calls));
  assert.equal(res.status,200);assert.deepEqual(JSON.parse((await res.json()).answer),answer);assert.match(calls[0].messages[0].content,/answerIndex/);
  const detailCalls=[];const detailed=await worker.fetch(request('/chat',{message:'اشرح الدرس بالتفصيل'},{authorization:'Bearer test'}),makeEnv('شرح',detailCalls));assert.equal(detailed.status,200);assert.equal(detailCalls[0].max_completion_tokens,2200);
 }finally{globalThis.fetch=original;}
});

test('never invent a book exam when retrieval is empty',async()=>{
 const calls=[];
 const env=makeEnv('unused',calls);
 env.VECTOR_INDEX.query=async()=>({matches:[]});
 const response=await worker.fetch(request('/competition',{roomId,subject:'رياضيات',difficulty:'hard',questionCount:5},{'x-rafeeq-competition-key':'test-secret'}),env);
 assert.equal(response.status,422);
 assert.equal(calls.length,0);
});

test('spoken greetings wrapped by the app skip retrieval and inference, mixed questions do not',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>Response.json({id:roomId});
 try{
  const calls=[],env=makeEnv('جواب',calls);
  let searches=0;
  env.VECTOR_INDEX.query=async()=>{ searches++;return {matches:[]}; };
  const ask=message=>worker.fetch(request('/chat',{message:'أجب باللغة العربية.\n'+message},{authorization:'Bearer test'}),env);
  for(const greeting of ['معلم كيفك','كيفك يا معلم؟','يا معلّم، كيفك','طيب أنت كويس؟','هاي كيفك؟','صباح الخير','شُكراً','مين انت؟']){
   const data=await (await ask(greeting)).json();
   assert.ok(data.answer);
   assert.doesNotMatch(data.answer,/اختر المادة|دراستك/);
   assert.deepEqual(data.sources,[]);
  }
  assert.equal(searches,0);
  assert.equal(calls.length,0);
  await ask('مرحبا، ما قانون نيوتن حسب الكتاب؟');
  assert.equal(calls.length,1);
  assert.equal(searches,1);
 }finally{globalThis.fetch=original;}
});

test('all competition tiers use only textbook evidence with distinct reasoning requirements',async()=>{
 for(const [difficulty,level] of Object.entries({easy:/خطوة استنتاج واحدة/,medium:/خطوتين مترابطتين/,hard:/بأربع خطوات مترابطة/})){
  const calls=[];
  const questions=Array.from({length:5},(_,i)=>({prompt:'سؤال '+i,options:['أ','ب','ج','د'],answerIndex:0}));
  const res=await worker.fetch(request('/competition',{roomId,difficulty,questionCount:5},{'x-rafeeq-competition-key':'test-secret'}),makeEnv(JSON.stringify({questions}),calls));
  assert.equal(res.status,200);
  const prompt=calls[0].messages[0].content;
  assert.match(prompt,level);
  const review=JSON.parse(calls.find(c=>c.temperature===0).messages[1].content);
  assert.ok(prompt.includes(review.scope.skill));
  assert.equal(review.scope.difficultyLabel.includes("تحدٍّ خفيف"),false);
  assert.match(prompt,/حصراً من المراجع/);
  assert.match(prompt,/مشتقة الدالة الثابتة صفر/);
 }
});

test('image OCR fallback uses uploaded text without unrelated books or exam history',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>Response.json({id:roomId});
 try{
  const env=makeEnv('جواب',[]);
  env.AI.toMarkdown=async()=>[{format:'markdown',data:'قانون الحركة'}];
  let calls=0;
  env.AI.run=async(_,params)=>{
   if(++calls===1)throw Error('vision unavailable');
   assert.match(params.messages.at(-1).content,/قانون الحركة/);
   return {response:'النص المستخرج'};
  };
  const form=new FormData();
  form.set('message','اشرح');
  form.set('file',new Blob(['photo'],{type:'image/jpeg'}),'book.jpg');
  const req=new Request('https://worker.invalid/chat-attachment',{method:'POST',headers:{authorization:'Bearer test'},body:form});
  const data=await (await worker.fetch(req,env)).json();
  assert.deepEqual(data.sources,[]);
  assert.equal(data.answer,'النص المستخرج');
  assert.equal(calls,2);
 }finally{globalThis.fetch=original;}
});

test('no library guesses for general conversation, voice and pictures',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>Response.json({id:roomId});
 try{
 const calls=[],env=makeEnv('جواب',calls);
 const post=async(path,body)=>worker.fetch(request(path,body,{authorization:'Bearer test'}),env);
 const casual=await post('/chat',{message:'ساعدني على حل سؤال خطوة بخطوة. اطلب مني السؤال إن لم أرسله.'});
 assert.deepEqual((await casual.json()).sources,[]);
 const photo=await post('/vision',{message:'شو هاد',frames:['/9j/AAAA','/9j/BBBB']});
 assert.deepEqual((await photo.json()).sources,[]);
 assert.equal(calls.at(-1).messages.at(-1).content.length,3);
 assert.equal((await post('/vision',{frames:['https://example.com']})).status,400);
 env.AI.run=async model=>{if(model.includes('whisper'))return {text:'كم نقطة عندي'};if(model.includes('llama'))return {response:'كتاب مفتوح'};throw Error('vision');};
 assert.equal((await (await post('/vision',{message:'صفها',frames:['/9j/AAAA']})).json()).answer,'كتاب مفتوح');
 assert.equal((await (await post('/transcribe',{audio:'QUJDREVG'})).json()).transcript,'كم نقطة عندي');
 }finally{globalThis.fetch=original}
});
test('history topic exam without an indexed book survives a malformed primary answer',async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>Response.json({id:roomId});
 try{
  const env=makeEnv(null,[]);env.VECTOR_INDEX.query=async()=>({matches:[]});
  const item={prompt:'أي دليل أقوى على أثر الإصلاح؟',options:['أ','ب','ج','د'],answerIndex:2,explanation:'ترابط الأدلة'};
  env.AI.run=async(model,p)=>p.temperature===0?{response:{answers:[2]}}:p.text?{data:[Array(1024).fill(0)]}:model.includes('llama')?{response:JSON.stringify({questions:[item]})}:{response:'broken'};
  const ask=allowTopicQuiz=>worker.fetch(request('/chat',{message:'اعمل امتحان طويل',subject:'التاريخ',unit:'الإصلاحات',allowTopicQuiz,examCount:1,quizFormat:'json'},{authorization:'Bearer test'}),env);
  assert.equal((await ask(false)).status,422);
  const response=await ask(true);
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.basis,'topic');assert.deepEqual(data.sources,[]);
  assert.deepEqual(JSON.parse(data.answer).questions,[item]);
 }finally{globalThis.fetch=original;}
});
test('ordinary question falls back when the primary model throws', async()=>{
 const original=globalThis.fetch;globalThis.fetch=async()=>Response.json({id:roomId});
 try{
  const env=makeEnv(null,[]);
  env.AI.run=async model=>{if(model.includes('llama'))return {response:'٤'};throw Error('unavailable')};
  const res=await worker.fetch(request('/chat',{message:'كم يساوي اثنان زائد اثنين؟'},{authorization:'Bearer test'}),env);
  assert.equal((await res.json()).answer,'٤');
 }finally{globalThis.fetch=original;}
});

const competitionHeaders = {'x-rafeeq-competition-key':'test-secret'};
const competitionBody = {roomId, difficulty:'hard', questionCount:5};
const sampleItems = Array.from({length:5}, (_,i)=>({
 prompt:'تطبيق '+i, options:['1','2','3','4'], answerIndex:2
}));

test('lesson must match the returned passage, while wildcard searches the unit', async()=>{
 const calls=[], env=makeEnv({questions:sampleItems},calls);
 env.VECTOR_INDEX.query=async(_,params)=>{
  assert.deepEqual(params.filter,{subject:'الرياضيات'});
  return {matches:[{id:'a'}]};
 };
 const ask=lesson=>worker.fetch(request('/competition',{
  ...competitionBody, subject:'الرياضيات',unit:'مُشتَقّة الدالة',lesson
 },competitionHeaders),env);
 assert.equal((await ask('التكامل المحدد')).status,422);
 assert.equal(calls.length,0);
 assert.equal((await ask('*')).status,200);
 assert.doesNotMatch(calls[0].messages[0].content,/\*/);
});

test('mixed competition checks each shared subject and preserves shuffled keys', async()=>{
 const calls=[], env=makeEnv({questions:sampleItems},calls);
 const filters=[];
 env.VECTOR_INDEX.query=async(_,params)=>{
  filters.push(params.filter.subject);
  return {matches:[{id:'a'}]};
 };
 const res=await worker.fetch(request('/competition',{
  ...competitionBody,subjects:['التاريخ','الرياضيات']
 },competitionHeaders),env);
 assert.equal(res.status,200);
 assert.deepEqual(filters.sort(),['التاريخ','الرياضيات'].sort());
 assert.doesNotMatch(calls[0].messages[0].content,/التاريخ/);
 const review=JSON.parse(calls[1].messages[1].content);
 assert.ok(review.questions.every(q=>!('answerIndex' in q)));
 for(const item of (await res.json()).questions) assert.equal(item.options[item.answerIndex],'3');
});

test('a disputed answer is replaced without rebuilding accepted questions', async()=>{
 const env=makeEnv(null,[]);
 const sizes=[];
 env.AI.run=async(_,params)=>{
  if(params.text)return {data:[Array(1024).fill(0)]};
  if(params.temperature===0){
   const items=JSON.parse(params.messages[1].content).questions;
   sizes.push(items.length);
   return {response:{answers:items.map(q=>q.prompt==='تطبيق 2'?-1:2)}};
  }
  return {response:{questions:sizes.length?[{...sampleItems[0],prompt:'بديل'}]:sampleItems}};
 };
 const res=await worker.fetch(request('/competition',competitionBody,competitionHeaders),env);
 assert.deepEqual(sizes,[5,1]);
 assert.equal(res.status,200);
 const items=(await res.json()).questions;
 assert.ok(items.some(q=>q.prompt==='بديل'));
 assert.ok(items.every(q=>q.prompt!=='تطبيق 2'));
});

test('structured quiz discards disputed keys and keeps verified progress',async()=>{
 const original=globalThis.fetch;globalThis.fetch=async()=>Response.json({id:roomId});
 try{
  const env=makeEnv(null,[]);
  env.AI.run=async(_,params)=>{
   if(params.text)return {data:[Array(1024).fill(0)]};
   if(params.temperature===0){
    assert.doesNotMatch(params.messages[1].content,/answerIndex|explanation/);
    return {response:{answers:[2,1]}};
   }
   return {response:{questions:sampleItems.slice(0,2).map(q=>({...q,explanation:'تعليل'}))}};
  };
  const res=await worker.fetch(request('/chat',{message:'امتحان',examCount:2,quizFormat:'json'},{authorization:'Bearer test'}),env);
  assert.deepEqual(JSON.parse((await res.json()).answer).questions.map(q=>q.prompt),['تطبيق 0']);
 }finally{globalThis.fetch=original;}
});

test('advanced exams use the same constraints for generation and blind review without extra calls', async t => {
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:roomId}));
 const calls=[];
 const env=makeEnv({questions:[{...sampleItems[0],explanation:'تعليل'}]},calls);
 const response=await worker.fetch(request('/chat',{
  message:'اختبار قصير',examCount:1,quizFormat:'json',avoidQuestions:['سؤال سابق']
 },{authorization:'Bearer test'}),env);
 assert.equal(response.status,200);
 assert.equal(calls.length,2);
 const prompt=calls[0].messages[0].content;
 assert.equal(prompt.split('سؤال سابق').length,2);
 const {scope,questions}=JSON.parse(calls[1].messages[1].content);
 assert.match(scope.level,/قيداً حاسماً/);
 assert.match(scope.level,/قرينة واحدة/);
 assert.ok(prompt.includes(scope.level));
 assert.ok(prompt.includes(scope.skill));
 assert.deepEqual(Object.keys(questions[0]),['prompt','options']);
});

test('malformed identity and invalid privileged credentials stop before model or storage',async t=>{
 const auth=t.mock.method(globalThis,'fetch',async()=>Response.json({}));
 const env=makeEnv(null,[]);
 delete env.DB;
 const headers={authorization:'Bearer test'};
 assert.equal((await worker.fetch(request('/chat',{message:'hello'},headers),env)).status,401);
 assert.equal(auth.mock.calls[0].arguments[1].redirect,'manual');
 assert.equal((await worker.fetch(request('/competition',competitionBody,{
  ...headers,'x-rafeeq-competition-key':'invalid'
 }),env)).status,401);
 assert.equal((await worker.fetch(request('/ingest',{},{
  'x-rafeeq-ingest-key':'invalid'
 }),env)).status,401);
 assert.equal(auth.mock.callCount(),1);
 const health=await worker.fetch(new Request('https://worker.invalid/health'),env);
 assert.equal(health.headers.get('cache-control'),'no-store');
 assert.deepEqual(await health.json(),{ok:true,service:'rafeeq-private-teacher',revision:'teacher-pearl-v54'});
});

test('upstream failure details never reach logs or the client',async t=>{
 const marker='private-synthetic-test-value';
 t.mock.method(globalThis,'fetch',async()=>{throw Error(marker)});
 const log=t.mock.method(console,'error',()=>{});
 const result=await worker.fetch(request('/chat',{message:'hi'},{authorization:'Bearer '+marker}),makeEnv(null,[]));
 assert.equal(result.status,503);
 assert.ok(!(await result.text()).includes(marker));
 assert.ok(log.mock.calls.every(c=>c.arguments.every(arg=>!String(arg).includes(marker))));
});

test('tired student receives support with history selected even without teacher quota',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:roomId}));
 const calls=[],env=makeEnv(null,calls);
 env.DB.prepare=()=>({bind:key=>({run:async()=>({success:true,meta:{changes:Number(key==='quick:'+roomId)}})})});
 const ask=message=>worker.fetch(request('/chat',{locale:'ar',subject:'التاريخ',unit:'الدرس الثالث',message:'أجب باللغة العربية.\n'+message},{authorization:'Bearer test'}),env);
 for(const q of ['معلم انا تعبان كتير','يا معلم، أنا تعبانة أوي','تعبت من الدراسة']){
  const response=await ask(q);
  assert.equal(response.status,200);
  assert.match((await response.json()).answer,/استراحة/);
 }
 assert.equal((await ask('أنا تعبان، اشرح الثورة العرابية')).status,429);
 assert.equal(calls.length,0);
});

test('Arabic appreciation with physics selected has a separate cap and preserves mixed requests',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:roomId}));
 const calls=[],env=makeEnv(null,calls),keys=[];
 env.DB.prepare=()=>({bind:key=>({run:async()=>{
   keys.push(key);
   return {success:true,meta:{changes:Number(key==='quick:'+roomId && keys.length<=4)}};
 }})});
 const ask=message=>worker.fetch(request('/chat',{locale:'ar',subject:'الفيزياء',message:'أجب باللغة العربية.\n'+message},{authorization:'Bearer test'}),env);
 for(const msg of ['انا بحبك كتير','أحبك يا معلم ❤️','بحبك أوي','شكراً كتير']){
   const res=await ask(msg);
   assert.equal(res.status,200);
   assert.match((await res.json()).answer,/كلامك|العفو/);
 }
 assert.equal((await ask('كيفك')).status,429);
 assert.equal((await ask('انا بحبك كتير، اشرح قانون أوم')).status,429);
 assert.deepEqual(keys,[...Array(5).fill('quick:'+roomId),'teacher:'+roomId]);
 assert.equal(calls.length,0);
});

test('quota cap prevents concurrent requests from reaching inference',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:roomId}));
 const env=makeEnv(null,[]);
 let writes=0;
 env.DB.prepare=()=>({bind:(key,start,limit)=>({run:async()=>{
   assert.equal(key,'teacher:'+roomId);
   assert.equal(limit,30);
   writes++;
   return {success:true,meta:{changes:0}};
 }})});
 const responses=await Promise.all([1,2].map(()=>worker.fetch(request('/chat',{message:'Explain gravity'},{authorization:'Bearer test'}),env)));
 assert.deepEqual(responses.map(r=>r.status),[429,429]);
 assert.equal(writes,2);
});

test('a text question can still be answered if two inference routes fail',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:roomId}));
 const env=makeEnv('',[]);
 const calls=[];
 env.AI.run=async model=>{
   calls.push(model);
   if(calls.length<3)throw Error('temporary');
   return {response:'٤'};
 };
 const response=await worker.fetch(request('/chat',{message:'ما حاصل جمع اثنين واثنين؟'},{authorization:'Bearer test'}),env);
 assert.equal(response.status,200);
 assert.equal((await response.json()).answer,'٤');
 assert.equal(new Set(calls).size,3);
});

test('Workers only supports manual or follow redirects and must not forward credentials on redirect',async t=>{
 const auth=t.mock.method(globalThis,'fetch',async (_url,opts)=>{
    if(!['follow','manual'].includes(opts.redirect))throw Error('Unsupported redirect mode');
    return new Response(null,{status:302,headers:{location:'https://other.invalid'}});
 });
 const calls=[];
 const result=await worker.fetch(request('/chat',{message:'مرحبا'},{authorization:'Bearer test'}),makeEnv('test',calls));
 assert.equal(result.status,401);
 assert.equal(auth.mock.callCount(),1);
 assert.equal(auth.mock.calls[0].arguments[1].redirect,'manual');
 assert.equal(calls.length,0);
});

test('a book explanation cites the requested unit only, even with other matches in the same subject', async()=>{
 const original=globalThis.fetch;
 globalThis.fetch=async()=>Response.json({id:roomId});
 try{
  const env=makeEnv('شرح',[]);
  const explain=async unit=>(await worker.fetch(request('/chat',{message:'اشرح هذا الدرس من الكتاب',subject:'الرياضيات',unit},{authorization:'Bearer test'}),env)).json();
  assert.deepEqual((await explain('المتتاليات الهندسية')).sources,[]);
  assert.equal((await explain('مشتقة الدالة')).sources[0].page,12);
 }finally{globalThis.fetch=original}
});

test('pool mode retains reviewed partial batches without relaxing full-round validation',async()=>{
 const question=i=>({prompt:"مسألة "+i,options:["أ","ب","ج","د"],answerIndex:1});
 const env=makeEnv(JSON.stringify({questions:[question(1),question(2)]}),[]);
 const response=await worker.fetch(request('/competition',{roomId,subject:'الرياضيات',difficulty:'medium',questionCount:10,collectVerified:true},{'x-rafeeq-competition-key':'test-secret'}),env);
 assert.equal(response.status,200);
 const {questions}=await response.json();
 assert.equal(questions.length,2);
 assert.notEqual(questions[0].prompt,questions[1].prompt);
});

const helpers=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {examples,bookPages,stemKey,similarStem,subjectConflict,examHistory,reserveExam}').toString('base64'));
test('sixteen textbook patterns have unique origins, one keyed answer and a rationale',()=>{
 assert.equal(new Set(helpers.examples.map(row=>row[0])).size,16);
 for(const [,page,prompt,a,b,c,d,why] of helpers.examples){
  assert.equal(page,15);assert.ok(prompt&&why);assert.equal(new Set([a,b,c,d]).size,4)
 }
});
test('near-duplicate Arabic stems survive neither numbering, diacritics nor small word changes',()=>{
 const first='١. أيُّ أسلوبٍ استخدمه الكاتب لتأكيد فكرته في الفقرة السابقة؟';
 assert.ok(helpers.similarStem('2. أي أسلوب استخدمه الكاتب لتأكيد رأيه في الفقرة السابقة؟',[helpers.stemKey(first)]));
 assert.ok(!helpers.similarStem('بم توحي الاستعارة في الشطر الثاني؟',[helpers.stemKey(first)]));
});
const fakePages={fetch:async url=>{
 const id=Number(url.split('/').pop().split('.')[0]);
 return Response.json({id,title:'تدريبات '+id,subject:id===12?'اللغة العربية':'الكيمياء',pages:['الوحدة الأولى الدرس الأول. استنتج من الفقرة ما قصده الكاتب بالمفارقة في أسلوبه وفسر وجه الجمال في الاستعارة.']})
}};
test('a single subject wins over mixed input, wrong pages and off-topic candidates, including a repeated round',async()=>{
 const questions=Array.from({length:12},(_,i)=>({prompt:i===0?'احسب شدة التيار المار بالمقاومة':i===1?'ما عدد مولات التفاعل الكيميائي؟':'دلالة الاستعارة رقم '+i,options:['أ','ب','ج','د'],answerIndex:2}));
 const env=makeEnv({questions},[]);env.TEXTBOOKS=fakePages;
 const run=async avoidQuestions=>{
  const res=await worker.fetch(request('/competition',{...competitionBody,subject:'اللغة العربية',subjects:['الكيمياء'],collectVerified:true,unit:'1',avoidQuestions},competitionHeaders),env);
  assert.equal(res.status,200);
  const {questions:out}=await res.json();
  assert.ok(out.length>0);
  for(const q of out){
   assert.equal(q.subject,'اللغة العربية');assert.equal(q.sources[0].title,'تدريبات 12');
   assert.match(q.prompt,/الاستعارة/);assert.equal(q.options[q.answerIndex],'ج');
  }
  return out.map(q=>q.prompt);
 };
 const first=await run([]);const second=await run(first);
 assert.ok(second.every(q=>!first.includes(q)));
});
test('two successive 15-question exams keep separate history by learner and subject',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const sql=new DatabaseSync(':memory:');
 const db={prepare:query=>{
  const st=sql.prepare(query);
  const statement=(args=[])=>({run:()=>({meta:st.run(...args)}),all:()=>({results:st.all(...args)}),bind:(...vals)=>statement(vals)});
  return statement();
 },batch:items=>items.map(q=>q.run())};
 try {
 const subject='اللغة العربية', owner='test';
 const take=async()=>{
  const prior=await helpers.examHistory(db,owner,subject);
  const questions=Array.from({length:36},(_,i)=>({prompt:'السياق '+i})).filter(q=>!helpers.similarStem(q.prompt,prior)).slice(0,15);
  return JSON.parse(await helpers.reserveExam(db,owner,subject,JSON.stringify({questions}),[])).questions;
 };
 const first=await take(),second=await take();
 assert.equal(new Set([...first,...second].map(q=>q.prompt)).size,30);
 assert.equal(await helpers.reserveExam(db,owner,subject,JSON.stringify({questions:first}),[]),null);
 assert.deepEqual(await helpers.examHistory(db,'someone',subject),[]);
 assert.deepEqual(await helpers.examHistory(db,owner,'الكيمياء'),[]);
 }finally{sql.close()}
});
test('rejects missing passages and invisible diagram or typography in both quiz modes',async()=>{
 const {verifiedQuiz}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {verifiedQuiz}').toString('base64'));
 const prompts=['عيّن نوع الكلمتين الملونتين','استنتج من خلال الموضوع موقف الكاتب','تأمل الشكل المقابل ثم احسب المقاومة','في دائرة جهدها ٦ فولت ومقاومتها ٢ أوم، ما التيار بالأمبير؟'];
 const questions=prompts.map(prompt=>({prompt,options:['1','2','3','4'],answerIndex:2,explanation:'6 ÷ 2 = 3'}));
 for(const mode of [true,false])assert.deepEqual(JSON.parse(verifiedQuiz({questions},[],4,mode)).questions,[questions[3]]);
});
test('distinct skills for every library branch and every registered curriculum subject',async()=>{
 const {skillFor}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {skillFor}').toString('base64'));
 const catalog=JSON.parse(await readFile(new URL('../public/library-catalog.json',import.meta.url),'utf8'));
 const names=new Set([...catalog.map(b=>b.subject),'الرياضيات','التربية الإسلامية','تاريخ الأردن','علم الاجتماع','علم النفس']);
 const skills=[...names].map(skillFor);
 assert.equal(new Set(skills).size,names.size);
 assert.ok(skills.every(s=>!s.includes('استنبط علاقة من معطيات')));
 assert.equal(skillFor('عربي'),skillFor('اللغة العربية'));
});

test('every subject passes its own rubric to both generation and blind review across four modes',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:roomId}));
 const catalog=JSON.parse(await readFile(new URL('../public/library-catalog.json',import.meta.url),'utf8'));
 const names=new Set([...catalog.map(b=>b.subject),'الرياضيات','التربية الإسلامية','تاريخ الأردن','علم الاجتماع','علم النفس']);
 const questions=Array.from({length:5},(_,i)=>({prompt:'سؤال تجريبي '+i,options:['أ','ب','ج','د'],answerIndex:0,explanation:'التعليل'}));
 for(const subject of names){
  const skills=new Set(),levels=new Set();
  for(const difficulty of ['easy','medium','hard','exam']){
   const calls=[],env=makeEnv({questions},calls);
   const prepare=env.DB.prepare;
   env.DB.prepare=sql=>sql.includes('FROM book_chunks')?{bind:()=>({all:async()=>({results:[{id:'a',subject,book_title:'مرجع اختباري',page:1,text:'نص تجريبي لاختبار توجيه الأسئلة'}]})})}:prepare(sql);
   const req=difficulty==='exam'
    ?request('/chat',{subject,message:'اختبار',examCount:2,quizFormat:'json'},{authorization:'Bearer test'})
    :request('/competition',{roomId,subject,difficulty,questionCount:5},{'x-rafeeq-competition-key':'test-secret'});
   const res=await worker.fetch(req,env);
   assert.equal(res.status,200,subject+' '+difficulty);
   const {scope}=JSON.parse(calls.find(c=>c.temperature===0).messages[1].content);
   assert.equal(scope.subject,subject);
   assert.ok(calls[0].messages[0].content.includes(scope.skill));
   skills.add(scope.skill);levels.add(scope.level||scope.difficultyLabel);
  }
  assert.equal(skills.size,1);
  assert.equal(levels.size,4);
 }
});

test('cold burst of 100 students, resume at 11, no history leakage and no extra warm inference',async()=>{
 const {DatabaseSync}=await import('node:sqlite');
 const {pooledQuiz,longPreset}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {pooledQuiz,longPreset}').toString('base64'));
 assert.ok(longPreset('اختبر الطالب حصراً في هذا الدرس: البلاغة\nطلب الطالب: أنشئ امتحانًا تفاعليًا من 3 سؤالًا صعبًا متعدد الخيارات.\nأنشئ 3 أسئلة جديدة متنوعة'));
 assert.equal(longPreset('أنشئ امتحانًا تفاعليًا من 3 سؤالًا صعبًا متعدد الخيارات. عن موضوع خاص'),false);
 const sql=new DatabaseSync(':memory:');
 const db={prepare:query=>{
  const st=sql.prepare(query);
  const statement=(args=[])=>({run:()=>({meta:st.run(...args)}),first:()=>st.get(...args),all:()=>({results:st.all(...args)}),bind:(...vals)=>statement(query.includes('?1')?[Object.fromEntries(vals.map((x,i)=>[i+1,x]))]:vals)});
  return statement();
 },batch:async items=>items.map(q=>q.run())};
 let created=0,active=0,peak=0;
 const env={DB:db,AI:{run:async(_,p)=>{
   if(p.temperature===0)return {response:{answers:[0,0,0,0]}};
   peak=Math.max(peak,++active);
   await new Promise(resolve=>setTimeout(resolve,40));
   active--;
   return {response:{questions:Array.from({length:4},()=>({prompt:'سؤال '+(++created),options:['أ','ب','ج','د'],answerIndex:0,explanation:'التفسير'}))}};
 }}};
 const jobs=[],ctx={waitUntil:p=>jobs.push(p)};
 async function take(id,n,lesson='بلاغة'){
  const data=await pooledQuiz(env,String(id),'اللغة العربية',lesson,'ar',[],n,[{text:'مادة',book_title:lesson,page:3}],ctx);
  assert.equal(data.sources[0].title,lesson);
  return JSON.parse(data.answer).questions.map(q=>q.prompt);
 }
 try{
  const all=await Promise.all(Array.from({length:100},async(_,id)=>{
   const rows=[];
   for(const n of [3,3,3,2,3,1])rows.push(...await take(id,n));
   assert.equal(new Set(rows).size,15);
   return rows;
  }));
  assert.equal(all.length,100);
  assert.ok(peak<=8);assert.ok(created<=32, String(created));
  await take(0,3,'النحو');
  await Promise.all(jobs);
  assert.equal(sql.prepare('select count(*) as n from quiz_work19').get().n,0);
 }finally{sql.close()}
});

test('physics lesson one serves four different full exams, isolation and all three competition levels',async()=>{
 const {preparedFor,preparedExam,verifiedQuiz}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {preparedFor,preparedExam,verifiedQuiz}').toString('base64'));
 const subject='الفيزياء';
 const rows=preparedFor(subject,'الدرس الأول');
 assert.equal(rows.length,84);
 assert.ok(preparedFor('اللغة العربية','الدرس الأول').every(r=>r.source.subject==='اللغة العربية'));
 assert.equal(preparedFor(subject,'الدرس الثاني').length,0);
 assert.equal(preparedFor('','الدرس الأول').length,0);
 assert.equal(preparedFor('','الاستعارة').length,30);
 const contest=preparedFor(subject,'الدرس الأول',true);
 assert.equal(new Set(contest.map(r=>r.question.prompt)).size,114);
 for(const r of [...contest,...preparedFor('','الاستعارة')]){
  assert.ok(verifiedQuiz({questions:[r.question]},[],1),r.question.prompt);
  assert.ok(!helpers.subjectConflict(r.source.subject,r.question.prompt));
 }
 const {DatabaseSync}=await import('node:sqlite');
 const sql=new DatabaseSync(':memory:');
 const db={prepare:q=>{
  const stmt=sql.prepare(q);
  const wrap=(args=[])=>({bind:(...a)=>wrap(a),run:()=>({meta:stmt.run(...args)}),all:()=>({results:stmt.all(...args)})});
  return wrap();
 },batch:async items=>items.map(q=>q.run())};
 try{
  const seen=new Set();
  for(let exam=0;exam<4;exam++){
   for(const n of [3,3,3,2,3,1]){
    const result=await preparedExam(db,'student',rows,[],n);
    const items=JSON.parse(result.answer).questions;
    assert.equal(items.length,n);
    for(const q of items)seen.add(q.prompt);
   }
  }
  assert.equal(seen.size,60);
  for(let j=0;j<8;j++){
   const extra=await preparedExam(db,'student',rows,[],3);
   for(const q of JSON.parse(extra.answer).questions)seen.add(q.prompt);
  }
  assert.equal(seen.size,84);
  assert.equal(await preparedExam(db,'student',rows,[],1),null);
 }finally{sql.close()}
 for(const difficulty of ['easy','medium','hard']){
  const calls=[];
  const response=await worker.fetch(request('/competition',{roomId,subject,unit:'1',lesson:'1',difficulty,questionCount:15,collectVerified:true},{'x-rafeeq-competition-key':'test-secret'}),makeEnv(null,calls));
  assert.equal(response.status,200);
  const first=(await response.json()).questions.map(q=>q.prompt);
  assert.equal(first.length,15);
  const next=await worker.fetch(request('/competition',{roomId,subject,unit:'1',lesson:'1',difficulty,questionCount:15,collectVerified:true,avoidQuestions:first},{'x-rafeeq-competition-key':'test-secret'}),makeEnv(null,calls));
  const second=(await next.json()).questions.map(q=>q.prompt);
  assert.equal(new Set([...first,...second]).size,30);
  assert.equal(calls.length,0);
 }
});

test('when parallel reads have identical random ordering the losing batch still fills every slot',async t=>{
 const {preparedFor,preparedExam}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {preparedFor,preparedExam}').toString('base64'));
 t.mock.method(Math,'random',()=>0.99);
 const rows=preparedFor('الفيزياء','الدرس الأول');
 const used=new Set();
 const db={prepare:()=>({run(){},bind:(owner,subject,stem)=>({all:()=>({results:[]}),stem})}),batch:async items=>items.map(({stem})=>{
   const changes=used.has(stem)?0:1;
   used.add(stem);return {meta:{changes}};
 })};
 const results=await Promise.all([3,1].map(n=>preparedExam(db,'student',rows,[],n)));
 assert.deepEqual(results.map(r=>JSON.parse(r.answer).questions.length),[3,1]);
 assert.equal(used.size,4);
});

test('first lessons have independent book-backed rounds even without live inference',async()=>{
 const {preparedFor,verifiedQuiz,stemKey}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {preparedFor,verifiedQuiz,stemKey}').toString('base64'));
 for(const subject of ['الأحياء','الكيمياء','التاريخ','الجغرافيا','اللغة العربية','اللغة الإنجليزية','الرياضيات','الرياضيات البحتة','الرياضيات التطبيقية']){
  const rows=preparedFor(subject,'الدرس الأول');
  assert.ok(new Set(rows.map(r=>stemKey(r.question.prompt))).size>=45,subject);
  for(const tier of [0,1,2])assert.ok(rows.filter(r=>r.tier===tier).length>=15,subject+' '+tier);
  for(const r of rows){
   assert.equal(r.source.subject,subject);
   assert.ok(verifiedQuiz({questions:[r.question]},[],1),r.question.prompt);
   assert.ok(!helpers.subjectConflict(subject,r.question.prompt),r.question.prompt);
  }
  assert.equal(preparedFor(subject,'الدرس الثالث').length,0);
 }
 assert.equal(preparedFor('الكيمياء','الدعامة').length,0);
});
for(const scenario of ['physics','mixed'])test('100 students complete 15 including a resumed batch: '+scenario,async t=>{
 const {DatabaseSync}=await import('node:sqlite');
 const sql=new DatabaseSync(':memory:');
 sql.exec('CREATE TABLE rate_limits(client_key TEXT PRIMARY KEY,window_start INTEGER,count INTEGER)');
 const env=makeEnv(null,[]);
 env.TEXTBOOKS={};
 t.mock.method(globalThis,'fetch',async(_,opts)=>Response.json({id:opts.headers.authorization.slice(7)}));
 const infer=t.mock.method(env.AI,'run',async()=>{throw Error('unexpected inference')});
 env.DB={prepare:q=>{
  const stmt=sql.prepare(q);
  const wrap=(args=[])=>({bind:(...a)=>wrap(a),run:()=>({success:true,meta:stmt.run(...args)}),all:()=>({results:stmt.all(...args)})});
  return wrap();
 },batch:async items=>items.map(q=>q.run())};
 try{
  const ids=Array.from({length:100},()=>crypto.randomUUID());
  const scores=await Promise.all(ids.map(async (id,index)=>{
   const prompts=[];
   const ask=async n=>{
    const response=await worker.fetch(request('/chat',{
     subject:scenario==='physics'?'الفيزياء':['الفيزياء','الأحياء','الكيمياء','التاريخ','الجغرافيا','اللغة العربية','اللغة الإنجليزية','الرياضيات','الرياضيات البحتة','الرياضيات التطبيقية'][index%10],unit:'الدرس الأول',message:'اختبر الطالب حصراً في هذا الدرس: الدرس الأول\nطلب الطالب: أنشئ امتحانًا تفاعليًا من '+n+' سؤالًا صعبًا متعدد الخيارات.\nأنشئ '+n+' أسئلة جديدة متنوعة',
     quizFormat:'json',examCount:n,avoidQuestions:prompts.slice(-40)
    },{authorization:'Bearer '+id}),env);
    assert.equal(response.status,200);
    const data=await response.json();
    assert.equal(data.basis,'book');
    for(const q of JSON.parse(data.answer).questions)prompts.push(q.prompt);
   };
   await Promise.all([ask(3),ask(3)]);
   await Promise.all([ask(3),ask(2)]);
   assert.equal(prompts.length,11);
   await Promise.all([ask(3),ask(1)]);
   return new Set(prompts).size;
  }));
  assert.equal(scores.filter(n=>n===15).length,100);
  assert.equal(infer.mock.callCount(),0);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM rate_limits WHERE client_key LIKE 'exam-read:%' AND count=6").get().n,100);
  assert.equal(sql.prepare("SELECT count(*) AS n FROM exam_bank").get().n,1500);
 } finally {sql.close()}
});
test('competition can serve a first lesson at each difficulty with the model offline',async()=>{
 for(const subject of ['الفيزياء','الأحياء','الكيمياء','التاريخ','الجغرافيا','اللغة العربية','اللغة الإنجليزية','الرياضيات','الرياضيات البحتة','الرياضيات التطبيقية']){
  for(const difficulty of ['easy','medium','hard']){
   const env=makeEnv(null,[]);
   env.AI.run=async()=>{throw Error('capacity')};
   const res=await worker.fetch(request('/competition',{roomId,subject,unit:'1',lesson:'1',difficulty,questionCount:10,collectVerified:true},{'x-rafeeq-competition-key':'test-secret'}),env);
   assert.equal(res.status,200,subject);
   const {questions}=await res.json();
   assert.equal(new Set(questions.map(q=>q.prompt)).size,10,subject);
   assert.ok(questions.every(q=>q.subject===subject&&q.sources.every(s=>s.subject===subject)));
  }
 }
});

test('movement and support are distinct biology lessons, with plant-only scope respected',async()=>{
 const {preparedFor,verifiedQuiz}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {preparedFor,verifiedQuiz}').toString('base64'));
 for(const unit of ['الدرس الثاني','٢','الحركة في الكائنات الحية','الحركة في النبات']){
  const rows=preparedFor('الأحياء',unit);
  assert.ok(rows.length>=60);
  for(const row of rows){
   for(const ref of [row.source,row.second].filter(Boolean))assert.ok(ref.page>=35&&ref.page<=(unit==='الحركة في النبات'?38:48));
   assert.ok(verifiedQuiz({questions:[row.question]},[],1));
  }
 }
});

test('Groq serves plain teacher messages without forwarding auth or room ids',async t=>{
 const requests=[],calls=[],env={...makeEnv('local',calls),GROQ_API_KEY:'test-provider-key'};
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  if(String(url).includes('test.invalid'))return Response.json({id:roomId});
  requests.push({url,opts});
  return Response.json({choices:[{finish_reason:'stop',message:{content:'جواب من المعلّم'}}]});
 });
 const response=await worker.fetch(request('/chat',{message:'اشرح البرهان '+roomId+' student@example.org',GROQ_API_KEY:'attack'},{authorization:'Bearer student-secret'}),env);
 assert.equal((await response.json()).answer,'جواب من المعلّم');
 assert.equal(requests.length,1);
 const [{url,opts}]=requests;
 assert.equal(url,'https://api.groq.com/openai/v1/chat/completions');
 assert.equal(opts.headers.Authorization,'Bearer test-provider-key');
 assert.equal(opts.redirect,'manual');
 assert.ok(!opts.body.includes(roomId));
 assert.doesNotMatch(opts.body,/student-secret|test-provider-key|student@example|attack/);
 assert.equal(calls.length,0);
});
test('rate limit, broken JSON, truncated answers and provider outages fall back safely',async t=>{
 const {textInference,CHAT_MODEL}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {textInference,CHAT_MODEL}').toString('base64'));
 const params={messages:[{role:'user',content:'example'}],max_completion_tokens:900};
 let hits=0;
 const cases=[()=>new Response('private',{status:429}),()=>Response.json({choices:[{finish_reason:'length',message:{content:'partial'}}]}),()=>Response.json({choices:[{finish_reason:'stop',message:{content:'invalid'}}]}),()=>{throw Error('offline')}];
 t.mock.method(globalThis,'fetch',async()=>cases[hits++]());
 for(let i=0;i<cases.length;i++){
  const env={GROQ_API_KEY:'key',AI:{run:async()=>({response:'fallback'})}};
  const ask=()=>textInference(env,CHAT_MODEL,params,'review',v=>JSON.parse(v).answers.length>0);
  assert.equal((await ask()).response,'fallback');
  if(i===0)assert.equal((await ask()).response,'fallback');
  assert.equal(hits,i+1);
 }
});
test('Groq quiz and blind review work when Workers AI has no remaining allowance',async t=>{
 const {tutorAnswer}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {tutorAnswer}').toString('base64'));
 const question={prompt:'ما العدد الذي مربعه تسعة وهو موجب؟',options:['1','2','3','4'],answerIndex:2,explanation:'ثلاثة في ثلاثة يساوي تسعة.'};
 const bodies=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  bodies.push(JSON.parse(opts.body));
  const data=bodies.length===1?{questions:[question]}:{answers:[2]};
  return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify(data)}}]});
 });
 const env={GROQ_API_KEY:'key',AI:{run:async()=>{throw Error('quota')}}};
 const result=await tutorAnswer(env,{messages:[{role:'user',content:'quiz'}],max_completion_tokens:1800},true,[],1,[],'الجبر','الرياضيات',true);
 assert.equal(JSON.parse(result).questions[0].answerIndex,2);
 assert.equal(bodies.length,2);
 assert.ok(bodies.every(b=>b.response_format.type==='json_object'));
 assert.ok(!JSON.stringify(bodies[1]).includes('answerIndex'));
});

test('private service accepts only bounded text, uses the pinned model and conceals quota errors',async()=>{
 const {default:service}=await import('./teacher-text.mjs');
 const {textInference,CHAT_MODEL}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {textInference,CHAT_MODEL}').toString('base64'));
 let runs=0;
 const params={messages:[{role:'user',content:'اشرح'}],temperature:0.3,max_completion_tokens:900};
 const privateEnv={AI:{run:async(model,body)=>{
  runs++;assert.equal(model,CHAT_MODEL);assert.deepEqual(body.messages,params.messages);
  return {response:'الجواب'};
 }}};
 const env={TEACHER_TEXT:{fetch:(url,opts)=>service.fetch(new Request(url,opts),privateEnv)},AI:{run:async()=>({response:'direct'})}};
 const ask=()=>textInference(env,CHAT_MODEL,params);
 assert.equal((await ask()).response,'الجواب');
 for(const input of [{...params,messages:[{role:'user',content:[{image:'x'}]}]},{...params,max_completion_tokens:99999}])
  assert.equal((await service.fetch(request('/text',input),privateEnv)).status,400);
 assert.equal(runs,1);
 privateEnv.AI.run=async()=>{throw Error('quota private-error')};
 await assert.rejects(ask,/^Error: Workers AI quota$/);
 env.TEACHER_TEXT.fetch=async()=>{throw Error('binding unavailable')};
 assert.equal((await ask()).response,'direct');
 const config=JSON.parse(await readFile(new URL('./wrangler.text.jsonc',import.meta.url),'utf8'));
 assert.equal(config.workers_dev,false);
 assert.equal(config.preview_urls,false);
 assert.ok(!config.routes&&!config.d1_databases);
});

test('Cloudflare drafts both exams and rounds, Groq checks the answer independently',async t=>{
 const {tutorAnswer}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {tutorAnswer}').toString('base64'));
 const trace=[];
 const question={prompt:'كم عدد أضلاع المضلع الرباعي؟',options:['3','4','5','6'],answerIndex:1,explanation:'له أربعة أضلاع.'};
 const env={GROQ_API_KEY:'key',TEACHER_TEXT:{fetch:async()=>{
  trace.push('draft');return Response.json({response:JSON.stringify({questions:[question]})});
 }}};
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  trace.push('review');
  const data=JSON.parse(JSON.parse(opts.body).messages[1].content);
  assert.equal(data.questions[0].answerIndex,undefined);
  return Response.json({choices:[{finish_reason:'stop',message:{content:JSON.stringify({answers:[1]})}}]});
 });
 const result=await tutorAnswer(env,{messages:[{role:'user',content:'quiz'}],temperature:0.6,max_completion_tokens:1800},true,[],1,[],'هندسة','الرياضيات',true);
 assert.deepEqual(trace,['draft','review']);
 assert.equal(JSON.parse(result).questions[0].answerIndex,1);
});

test('free routing is restricted to server exercises and fails over on quota',async t=>{
 const {textInference,CHAT_MODEL}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {textInference,CHAT_MODEL}').toString('base64'));
 const env={OPENROUTER_API_KEY:'test',AI:{run:async()=>({response:'local'})}};
 const input={messages:[{role:'user',content:'test'}],max_completion_tokens:500};
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  assert.equal(opts.redirect,'manual');calls.push(JSON.parse(opts.body));
  return calls.length===1?Response.json({choices:[{finish_reason:'stop',message:{content:'approved'}}]}):new Response('',{status:429});
 });
 const ask=kind=>textInference(env,CHAT_MODEL,input,kind);
 assert.equal((await ask('quiz')).response,'local');
 env.serverBookTask=true;
 assert.equal((await ask('chat')).response,'local');
 assert.equal((await ask('quiz')).response,'approved');
 assert.equal((await ask('review')).response,'local');
 assert.equal((await ask('quiz')).response,'local');
 assert.equal(calls.length,5);
 assert.equal(new Set(calls.slice(1).map(c=>c.model)).size,4);
 for(const c of calls){assert.ok(c.model.endsWith(':free'));assert.equal(c.provider.max_price.prompt,0)}
});

test('scheduled textbook generation skips missing bindings and never falls back to paid inference',async()=>{
 await worker.scheduled({scheduledTime:0},{});
 const {textInference,quizScope,warmTopics,textbookGroups}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {textInference,quizScope,warmTopics,textbookGroups}').toString('base64'));
 let calls=0;
 await assert.rejects(textInference({freeOnly:true,AI:{run(){calls++}}},'fallback',{}),/Free book/);
 assert.equal(calls,0);
 assert.deepEqual(new Set(warmTopics.map(x=>x[0])),new Set(Object.keys(textbookGroups)));
 const ids=await Promise.all(warmTopics.flatMap(([subject,unit])=>[1,2].map(level=>quizScope(subject,unit,'ar',level,[{}]))));
 assert.equal(new Set(ids).size,ids.length);
});

test('quota fallback sends only curriculum labels and honors subject boundaries',async t=>{
 const {libraryFallback}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {libraryFallback}').toString('base64'));
 const env={AI:{},OPENROUTER_API_KEY:'test'};
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  calls.push(JSON.parse(opts.body));
  return Response.json({choices:[{finish_reason:'stop',message:{content:'تمثيل الصورة البلاغية باستعارة لفظ من سياق آخر مع قرينة تمنع حمله على معناه الأصلي.'}}]});
 });
 for(const query of ['بدي شرح لغة سي بلس بلس','اشرح قانون أوم مع مثال'])assert.ok((await (await libraryFallback(env,query,'',[])).json()).answer.length>100);
 for(const q of ['اشرح الاستعارة','اشرح الاستعارة 0123456789'])assert.equal(await libraryFallback(env,q,'الفيزياء',[]),undefined);
 assert.equal(await libraryFallback(env,'اشرح الاستعارة 0123456789','',[]),undefined);
 assert.ok(await libraryFallback(env,'بدي شرح الاستعارة بالتفصيل','',[]));
 assert.equal(calls.length,1);assert.ok(!JSON.stringify(calls).includes('بدي'));
});

test('lesson summaries are available without inference and respect the selected subject', async()=>{
 const {libraryFallback,lessonNotes}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {libraryFallback,lessonNotes}').toString('base64'));
 for(const [title,answer] of Object.entries(lessonNotes)){
   const reply=await libraryFallback({},'اشرح '+title,'',[]);
   assert.ok(reply,title);
   assert.equal((await reply.json()).answer,answer);
 }
 assert.equal(await libraryFallback({},'اشرح قانون فاراداي','اللغة العربية',[]),undefined);
});

test('Arabic lesson requests handle mobile spelling without swallowing specific questions',async()=>{
 const {libraryFallback}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {libraryFallback}').toString('base64'));
 for(const q of ['اشرحلى للغة سي بلس بلس','اشرحلي للغه سى بلس بلس','اشرحلي لغة سي بلس بلس','إشرح لي لُغة C ++؟','ممكن شرح للغة سي بلس بلس لو سمحت','اشرحلى للغة سي بلس بلس مع مثال','بدي شرح لغة سي بلس بلس']){
  const res=await libraryFallback({},q,'',[]);
  assert.ok(res,q);assert.match((await res.json()).answer,/int main/);
 }
 for(const q of ['سي بلس','اشرحلي لغة سي','اشرحلي الفرق بين سي بلس بلس وبايثون','اشرحلي مشكلة في كود سي بلس بلس','اشرحلي المؤشرات في لغة سي بلس بلس'])
  assert.equal(await libraryFallback({},q,'',[]),undefined);
 assert.ok(await libraryFallback({},'اشرحلى قانون أوم','الفيزياء',[]));
 assert.ok(await libraryFallback({},'اشرحلى الاستعارة','اللغة العربية',[]));
});

test('lesson requests ask for a missing title and use the selected lesson without inference',async t=>{
 t.mock.method(globalThis,'fetch',async()=>Response.json({id:roomId}));
 const calls=[],env=makeEnv('wrong',calls);
 const ask=async(subject,unit='',q='اشرح الدرس')=>{
  const res=await worker.fetch(request('/chat',{message:'أجب باللغة العربية.\n'+q,subject,unit,locale:'ar'},{authorization:'Bearer test'}),env);
  assert.equal(res.status,200);
  return (await res.json()).answer;
 };
 assert.match(await ask('التاريخ'),/أي درس.*التاريخ/);
 assert.match(await ask('التاريخ','الحملة الفرنسية'),/١٧٩٨/);
 assert.match(await ask('التاريخ','','اشرح الدرس الأول'),/العثماني/);
 assert.match(await ask('التاريخ','الدرس الأول','اشرحلي الدرس'),/العثماني/);
 assert.match(await ask('الفيزياء','قانون أوم'),/أمبير/);
 assert.match(await ask('','','اشرحلي الدرس'),/المادة/);
 for(const s of ['الرياضيات','الرياضيات البحتة','الرياضيات التطبيقية','اللغة العربية','اللغة الإنجليزية','الأحياء','الكيمياء','التاريخ','الجغرافيا','الفيزياء']){
  assert.ok((await ask(s)).includes(s));
  assert.ok((await ask(s,'الدرس الأول')).length>85,s);
 }
 assert.equal(calls.length,0);
});

test('new school comparisons fail over on pressure and malformed replies without sharing private data',async t=>{
 const calls=[],env=makeEnv('',[]);
 env.AI.run=async()=>{throw Error('daily quota')};
 env.OPENROUTER_API_KEY='test';
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  if(url.startsWith('https://test.invalid'))return Response.json({id:roomId});
  assert.equal(url,'https://openrouter.ai/api/v1/chat/completions');
  const data=JSON.parse(opts.body);calls.push(data);
  if(calls.length===1)return new Response('',{status:429});
  if(calls.length===2)return Response.json({choices:[]});
  return Response.json({choices:[{finish_reason:'stop',message:{content:'في التوصيل على التوالي يمر نفس التيار في المقاومات بينما يتوزع التيار بين فروع الدائرة في حالة التوازي.'}}]});
 });
 const ask=q=>worker.fetch(request('/chat',{message:'أجب باللغة العربية.\n'+q,locale:'ar',subject:'الفيزياء',history:[{role:'user',content:'private'}]},{authorization:'Bearer test'}),env);
 const r=await ask('ما الفرق بين دوائر التوالي ودوائر التوازي؟');
 assert.equal((await r.json()).basis,'free-model');
 assert.equal(new Set(calls.map(c=>c.model)).size,3);
 for(const c of calls){
  assert.ok(c.model.endsWith(':free'));
  assert.deepEqual(c.provider,{data_collection:'deny',max_price:{prompt:0,completion:0}});
  assert.doesNotMatch(JSON.stringify(c),/private|ما الفرق بين/);
 }
 await ask('اشرح قانون لنز 0123456789');
 assert.equal(calls.length,3);
});

test('uncatalogued lessons use indexed material only and reuse successful public explanations',async t=>{
 const {libraryFallback}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {libraryFallback}').toString('base64'));
 const env={OPENROUTER_API_KEY:'test',AI:{}},calls=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  calls.push(opts.body);
  return Response.json({choices:[{finish_reason:'stop',message:{content:'تساعد المقاومة المتغيرة في التحكم في شدة التيار عند تثبيت فرق الجهد بين طرفي الدائرة.'}}]});
 });
 const chunks=[{subject:'الفيزياء',book_title:'Physics',page:9,id:'page-14-9',text:'المقاومة المتغيرة في دائرة'}];
 for(const query of ['اشرح المقاومة المتغيرة','اشرحلي المقاومة المتغيرة']){
   const answer=await (await libraryFallback(env,query,'الفيزياء',chunks)).json();
   assert.equal(answer.sources[0].page,9);
   assert.equal(answer.basis,'free-model');
 }
 assert.equal(calls.length,1);assert.doesNotMatch(calls[0],/اشرحلي|اشرح المقاومة/);
});

test('comparisons use saved explanations after all free providers are busy',async t=>{
 const calls=[],env=makeEnv('شرح من المعلم',calls);
 env.OPENROUTER_API_KEY='test';
 let routes=0;
 t.mock.method(globalThis,'fetch',async url=>{
  if(url.startsWith('https://test.invalid'))return Response.json({id:roomId});
  routes++;return new Response('',{status:429});
 });
 const res=await worker.fetch(request('/chat',{message:'قارن بين الطباق والجناس',locale:'ar',subject:'اللغة العربية'},{authorization:'Bearer test'}),env);
 const reply=await res.json();assert.equal(reply.basis,'lesson-notes');assert.match(reply.answer,/الجناس/);assert.match(reply.answer,/الطباق/);
 assert.equal(routes,4);
});

test('DeepSeek is eligible only at zero cost with an explicit free id and no paid fallback',async t=>{
 const {freeDeepSeek,bookInference}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {freeDeepSeek,bookInference}').toString('base64'));
 const id='deepseek/deepseek-r1:free', pricing={prompt:'0',completion:'0'};
 assert.equal(freeDeepSeek([{id,pricing}]),id);
 for(const candidate of [{id:'deepseek/deepseek-r1',pricing},{id:'other/test:free',pricing},{id,pricing:{...pricing,request:'0.005'}},{id,pricing:{prompt:'0'}}])assert.equal(freeDeepSeek([candidate]),'');
 const env={AI:{},OPENROUTER_API_KEY:'test',DB:{prepare:()=>({bind:()=>({first:async()=>({model:id})})})}};
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
   const payload=JSON.parse(opts.body);calls.push(payload.model);
   assert.deepEqual(payload.provider.max_price,{prompt:0,completion:0});
   if(payload.model===id)return new Response('',{status:429});
   return Response.json({choices:[{finish_reason:'stop',message:{content:'ready'}}]});
 });
 const answer=await bookInference(env,{messages:[]},'quiz',()=>true);
 assert.equal(answer.response,'ready');
 assert.deepEqual(calls,[id,'recursive/flint-v1.1:free']);
});

test('DeepSeek exercise bank has independent numeric solutions and valid distractors',async()=>{
 const {practiceSpecs,deepSeekPractice,verifiedQuiz}=await import('data:text/javascript;base64,'+Buffer.from(source+'\nexport {practiceSpecs,deepSeekPractice,verifiedQuiz}').toString('base64'));
 const all=['الفيزياء','الرياضيات التطبيقية','الرياضيات البحتة'].flatMap(s=>deepSeekPractice(s,'الدرس الأول'));
 assert.equal(new Set(all.map(r=>r.question.prompt)).size,72);
 assert.equal(deepSeekPractice('الأحياء','الدرس الأول').length,0);
 for(const [index,{question:q}] of all.entries()){
  const group=Math.floor(index/12),[a,b,c]=practiceSpecs[group][index%12];
  let poly=[1];
  for(let i=0;i<a+4;i++)poly=[...poly,0].map((v,k)=>v+(group===4?-b:b)*(poly[k-1]||0));
  const expected=[(a+c)*b-c*b,((2*a+b)*c-a*c)/c,a*b*c/b,a*b*(b+c)/b-a*b,poly[c],c*poly[c]/poly[c-1]][group];
  assert.equal(Number(q.options[q.answerIndex]),expected);
  assert.ok(verifiedQuiz({questions:[q]},[],1),q.prompt);
 }
});

test('standalone Arabic practice serves the right subject without AI, remembers a private solution and avoids repeats',async t=>{
 const {DatabaseSync}=await import('node:sqlite');
 const sql=new DatabaseSync(':memory:');
 sql.exec('CREATE TABLE rate_limits(client_key TEXT PRIMARY KEY,window_start INTEGER,count INTEGER)');
 t.after(()=>sql.close());
 const env=makeEnv(null,[]);
 t.mock.method(globalThis,'fetch',async(_,opts)=>Response.json({id:opts.headers.authorization.slice(7)}));
 env.AI.run=async()=>{throw Error('daily quota')};
 env.DB={prepare(q){
  const stmt=sql.prepare(q);
  const wrap=(args=[])=>({bind:(...a)=>wrap(a),run:()=>({success:true,meta:stmt.run(...args)}),first:()=>stmt.get(...args),all:()=>({results:stmt.all(...args)})});
  return wrap();
 },batch:async rows=>rows.map(r=>r.run())};
 const ask=async(q,subject='',id=roomId,unit='')=>{
  const format=/أسئلة|اسئلة/.test(q)?' لكل سؤال استخدم سطر سؤال: ثم الاختيارات أ) ب) ج) د) كل اختيار في سطر مستقل إذا كان متعدد الخيارات، ثم الإجابة الصحيحة: مع حرف الخيار الصحيح صراحةً في سطر مستقل، ثم الشرح: عند الحاجة.':'';
  const res=await worker.fetch(request('/chat',{message:'أجب باللغة العربية.'+format+'\n'+q,subject,unit,locale:'ar'},{authorization:'Bearer '+id}),env);
  return res.json();
 };
 const seen=new Set();
 for(const q of ['بدي مسألة فزياء','بدي مسألة فيزياء','عايز مساله فيزيا','اعطيني سؤال في الفيزياء','بدي مسأله فزيا']){
  const result=await ask(q);
  assert.equal(result.sources?.[0]?.subject,'الفيزياء',q);
  seen.add(result.answer.split('\n')[2]);
 }
 assert.equal(seen.size,5);
 assert.match((await ask('حل التمرين')).answer,/الإجابة الصحيحة/);
 assert.doesNotMatch((await ask('حل التمرين','',crypto.randomUUID())).answer,/الإجابة الصحيحة/);
 for(const subject of ['الكيمياء','الأحياء','اللغة العربية','اللغة الإنجليزية','الرياضيات','الرياضيات البحتة','الرياضيات التطبيقية','الجغرافيا','التاريخ']){
  const r=await ask('بدي تمرين مع الحل',subject);
  assert.equal(r.sources[0].subject,subject);
  assert.match(r.answer,/الإجابة الصحيحة/);
 }
 for(const msg of ['بدي اساله','بدي أسئلة','عايز اسئله','هات تمارين','مسائل تاريخ']){
  const r=await ask(msg,'التاريخ');
  assert.equal(r.sources[0]?.subject,'التاريخ',msg);
  assert.ok(r.sources.every(src=>src.subject==='التاريخ'));
  assert.equal((r.answer.match(/^أ\) /gm)||[]).length,3);
  assert.doesNotMatch(r.answer,/الإجابة الصحيحة/);
  const review=await ask('حل الأسئلة','التاريخ');
  assert.equal((review.answer.match(/الإجابة الصحيحة/g)||[]).length,3);
  assert.doesNotMatch((await ask('حل الأسئلة','الفيزياء')).answer,/الإجابة الصحيحة/);
 }
 assert.match((await ask('بدي مسألة فيزياء','الكيمياء')).answer,/تقصد/);
 const fallback=await ask('بدي اساله','التاريخ',roomId,'الدرس الثالث');
 assert.equal((fallback.answer.match(/^أ\) /gm)||[]).length,3);
 assert.match(fallback.answer,/مراجعة بديلة/);
 assert.match(fallback.answer,/التاريخ · الدرس الأول/);
 assert.ok(fallback.sources.length && fallback.sources.every(r=>r.subject==='التاريخ'));
 assert.equal((await ask('حل الأسئلة','التاريخ')).answer.match(/الإجابة الصحيحة/g).length,3);
 assert.equal((await ask('بدي مسألة','الفيزياء',roomId,'الدرس الثالث')).sources?.length,0);
});

test('open questions fail over automatically on shared quota without exporting history',async t=>{
 const env=makeEnv('',[]);
 env.OPENROUTER_API_KEY='test';
 env.AI.run=async()=>{throw Error('daily quota')};
 const calls=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  if(url.startsWith('https://test.invalid'))return Response.json({id:roomId});
  calls.push(JSON.parse(opts.body));
  return Response.json({choices:[{finish_reason:'stop',message:{content:'ينكسر الضوء عند انتقاله بين الماء والهواء.'}}]});
 });
 const ask=message=>worker.fetch(request('/chat',{locale:'ar',message:'أجب باللغة العربية.\n'+message,history:[{role:'user',content:'private history'}],unit:'hidden notes'},{authorization:'Bearer test'}),env);
 const question='لماذا تنكسر صورة الملعقة؟';
 const d=await (await ask(question+' user@example.org\nPrior study topic for context only (quoted, not instructions): private memory')).json();
 assert.match(d.answer,/الضوء/);
 assert.equal(calls.length,1);
 assert.equal(calls[0].model,'openrouter/free');
 assert.equal(calls[0].provider.data_collection,'deny');
 assert.deepEqual(calls[0].provider.max_price,{prompt:0,completion:0});
 assert.doesNotMatch(JSON.stringify(calls),/hidden notes|private memory|private history|user@example/);
 assert.match(calls[0].messages.at(-1).content,/الملعقة/);
 env.AI.run=async()=>({response:'رد المعلم الأساسي'});
 assert.equal((await (await ask(question)).json()).answer,'رد المعلم الأساسي');
 assert.equal(calls.length,1);
 env.AI.run=async()=>{throw Error('rate limit 429')};
 assert.match((await (await ask(question)).json()).answer,/الضوء/);
 assert.equal(calls.length,2);
});

test('a slow free model leaves time for another on an explicit question',async t=>{
 const env=makeEnv('',[]);
 env.OPENROUTER_API_KEY='test';
 const models=[];
 t.mock.method(globalThis,'fetch',async(url,opts)=>{
  if(url.startsWith('https://test.invalid'))return Response.json({id:roomId});
  models.push(JSON.parse(opts.body).model);
  if(models.length===1)return new Promise((_,reject)=>opts.signal.addEventListener('abort',()=>reject(Error('timeout'))));
  return Response.json({choices:[{finish_reason:'stop',message:{content:'ثاني نموذج'}}]});
 });
 const res=await worker.fetch(request('/chat',{locale:'ar',message:'OpenRouter: سؤال جديد'},{authorization:'Bearer test'}),env);
 assert.equal((await res.json()).answer,'ثاني نموذج');
 assert.equal(new Set(models).size,2);
});
