import AsyncStorage from '@react-native-async-storage/async-storage';
import {freshQuizQuestions,parseQuiz} from '../lib/interactive-exam';
import {act,render,fireEvent,waitFor} from '@testing-library/react-native';
import Teacher from '../app/(tabs)/teacher';
import {LocaleProvider} from '../lib/locale';
import * as Speech from 'expo-speech';
import {useSpeechRecognitionEvent, ExpoSpeechRecognitionModule as Mic} from 'expo-speech-recognition';
jest.mock('../lib/auth',()=>({useAuth:()=>({session:{user:{id:'test-student'},access_token:'test-token'}})}));
jest.mock('../lib/study-plan',()=>({loadStudyTasks:async()=>[]}));
jest.mock('../lib/usage',()=>({trackUsage:jest.fn(async()=>undefined)}));
jest.mock('../lib/library',()=>({fetchLibraryCatalog:async()=>[]}));
jest.mock('expo-router',()=>({useLocalSearchParams:()=>({}),useFocusEffect:jest.fn(),router:{navigate:jest.fn()}}));
jest.mock('expo-speech',()=>({stop:jest.fn(async()=>undefined),speak:jest.fn()}));
jest.mock('expo-speech-recognition',()=>({useSpeechRecognitionEvent:jest.fn(),ExpoSpeechRecognitionModule:{abort:jest.fn(),start:jest.fn(),isRecognitionAvailable:()=>true,requestPermissionsAsync:async()=>({granted:true})}}));
beforeEach(async()=>{await AsyncStorage.removeItem('rafeeq.chat.test-student');});
it('opens voice input and hides generated answers before the student begins',async()=>{
 const fetchMock=jest.spyOn(globalThis,'fetch').mockImplementation(async()=>({ok:true,json:async()=>({answer:Array.from({length:3},(_,i)=>'سؤال: نموذج '+i+'؟\nأ) خيار أول\nب) خيار ثان\nج) خيار ثالث\nد) خيار رابع\nالإجابة: ب').join('\n'),sources:[]})}) as Response);
 try{const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);await fireEvent.press(screen.getByLabelText('الميكروفون'));await waitFor(()=>expect(Mic.start).toHaveBeenCalledWith(expect.objectContaining({lang:'ar-JO'})));await fireEvent.press(screen.getByText('امتحان قصير'));expect(fetchMock).not.toHaveBeenCalled();await fireEvent.changeText(screen.getByLabelText('اسم الدرس'),'قوانين الحركة');await fireEvent.press(screen.getByText('أنشئ امتحان الدرس'));expect(await screen.findByText('ابدأ الامتحان')).toBeTruthy();expect(screen.queryByText(/الإجابة الصحيحة:/)).toBeNull();}finally{fetchMock.mockRestore();}
},60000);

it('deduplicates repeated Arabic quiz prompts across exams and inside one batch',()=>{const q=(prompt:string)=>({prompt,options:['1','2','3','4'],correct:0,explanation:''});expect(freshQuizQuestions([q('ما أهمية الماء؟')],[q('ما أهميّة الماء!'),q('أين يقع القلب؟'),q('اين يقع القلب!'),q('ما وظيفة الرئة؟')],5).map(x=>x.prompt)).toEqual(['أين يقع القلب؟','ما وظيفة الرئة؟']);});

it('assembles a complete long exam from five bounded replies',async()=>{
 let ordinal=0;
 const requestedCounts:number[]=[];
 const fetchMock=jest.spyOn(globalThis,'fetch').mockImplementation(async(_url,init)=>{
  const body=JSON.parse(String(init?.body));
  if(!String(_url).endsWith('/chat'))throw new Error('Unexpected non-teacher request in isolated exam test');
  const count=body.examCount as number;
  expect(body.unit).toBe('قوانين الحركة');expect(body.message).toContain('حصراً في هذا الدرس: قوانين الحركة');requestedCounts.push(count);
  const answer=Array.from({length:count},()=>{ordinal++;return 'سؤال: اختبار متنوع رقم '+ordinal+'؟\nأ) خيار أول\nب) خيار ثان\nج) خيار ثالث\nد) خيار رابع\nالإجابة: ب';}).join('\n');
  return {ok:true,json:async()=>({answer,sources:[]})} as Response;
 });
 try{
  const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);
  await fireEvent.press(screen.getByText('امتحان طويل'));expect(fetchMock).not.toHaveBeenCalled();await fireEvent.changeText(screen.getByLabelText('اسم الدرس'),'قوانين الحركة');await fireEvent.press(screen.getByText('أنشئ امتحان الدرس'));
  await waitFor(()=>expect(fetchMock).toHaveBeenCalledTimes(5),{timeout:10000});
  expect(await screen.findByText('ابدأ الامتحان',{}, {timeout:10000})).toBeTruthy();
  expect(ordinal).toBe(15);
  expect(requestedCounts).toEqual([3,3,3,3,3]);
  expect(fetchMock).toHaveBeenCalledTimes(5);
 }finally{fetchMock.mockRestore();}
},60000);

it('stops retrying an incomplete short exam after at most three replies',async()=>{
 const fetchMock=jest.spyOn(globalThis,'fetch').mockImplementation(async()=>({ok:true,json:async()=>({answer:'No valid questions',sources:[]})}) as Response);
 try{const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);await fireEvent.press(screen.getByText('امتحان قصير'));expect(fetchMock).not.toHaveBeenCalled();await fireEvent.changeText(screen.getByLabelText('اسم الدرس'),'قوانين الحركة');await fireEvent.press(screen.getByText('أنشئ امتحان الدرس'));await waitFor(()=>expect(screen.getByText(/لم يكتمل الامتحان/)).toBeTruthy(),{timeout:10000});expect(fetchMock).toHaveBeenCalledTimes(3);expect(screen.queryByText('ابدأ الامتحان')).toBeNull();}finally{fetchMock.mockRestore();}
},60000);

it('parses structured quiz JSON and rejects malformed entries',()=>{
 const valid={prompt:'ما وظيفة القلب؟',options:['ضخ الدم','التنفس','الهضم','الإبصار'],answerIndex:0,explanation:'القلب يضخ الدم.'};
 expect(parseQuiz(JSON.stringify({questions:[valid,{...valid,answerIndex:5},{...valid,options:['أ','أ','ج','د']}]}))).toEqual([{prompt:valid.prompt,options:valid.options,correct:0,explanation:valid.explanation}]);
});
it('continues a long exam after one transient server failure and completes fifteen structured questions',async()=>{
 let ordinal=0,calls=0;
 const fetchMock=jest.spyOn(globalThis,'fetch').mockImplementation(async(_url,init)=>{
  const body=JSON.parse(String(init?.body));calls++;
  if(calls===2)return {ok:false,status:503,json:async()=>({error:'Temporary unavailable'})} as Response;
  const questions=Array.from({length:body.examCount},()=>({prompt:'سؤال منظم رقم '+(++ordinal),options:['أول','ثان','ثالث','رابع'],answerIndex:1,explanation:'شرح'}));
  return {ok:true,status:200,json:async()=>({answer:JSON.stringify({questions}),sources:[]})} as Response;
 });
 try{const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);await fireEvent.press(screen.getByText('امتحان طويل'));expect(fetchMock).not.toHaveBeenCalled();await fireEvent.changeText(screen.getByLabelText('اسم الدرس'),'قوانين الحركة');await fireEvent.press(screen.getByText('أنشئ امتحان الدرس'));await waitFor(()=>expect(ordinal).toBe(15),{timeout:10000});await waitFor(()=>expect(screen.getByText('ابدأ الامتحان')).toBeTruthy());expect(calls).toBe(6);expect(screen.queryByText(/لم يكتمل الامتحان/)).toBeNull();}finally{fetchMock.mockRestore();}
},60000);

it('keeps tools available in a compact conversation without resending the exam',async()=>{
 const mock=jest.spyOn(globalThis,'fetch').mockResolvedValue({
  ok:true,json:async()=>({answer:JSON.stringify({questions:[1,2,3].map(i=>({prompt:'سؤال '+i,options:['أ','ب','ج','د'],answerIndex:1}))})}),
 } as Response);
 try{
  const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);
  await fireEvent.press(screen.getByText('امتحان قصير'));
  await fireEvent.changeText(screen.getByLabelText('اسم الدرس'),'الكسور');
  await fireEvent.press(screen.getByText('أنشئ امتحان الدرس'));
  await screen.findByText('ابدأ الامتحان');
  expect(screen.queryByText('امتحان قصير')).toBeNull();
  await fireEvent.press(screen.getByText('أدوات الدراسة'));
  expect(screen.getByText('امتحان قصير')).toBeTruthy();
  await fireEvent.press(screen.getByText('إخفاء أدوات الدراسة'));
  expect(mock).toHaveBeenCalledTimes(1);
 }finally{mock.mockRestore();}
});

it('answers a spoken daily request locally, once the transcript is final',async()=>{
 const fetchMock=jest.spyOn(globalThis,'fetch');
 try{
  const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);
  await fireEvent.press(screen.getByLabelText("الميكروفون"));
  await waitFor(()=>expect(screen.getByText(/سامعك/)).toBeTruthy());
  const handler=[...(useSpeechRecognitionEvent as jest.Mock).mock.calls].reverse().find(([name])=>name==='result')![1];
  const phrase={results:[{transcript:'شو المطلوب مني اليوم'}]};
  jest.mocked(Speech.speak).mockClear();
  await act(async()=>handler({...phrase,isFinal:false}));
  expect(Speech.speak).not.toHaveBeenCalled();
  await act(async()=>handler({...phrase,isFinal:true}));
  await waitFor(()=>expect(Speech.speak).toHaveBeenCalledWith('ما عندك مهام مجدولة اليوم.',expect.objectContaining({language:'ar-JO'})),{timeout:6000});
  expect(fetchMock).not.toHaveBeenCalled();
 }finally{fetchMock.mockRestore();}
});

it('answers a casual greeting without textbook retrieval',async()=>{
 const fetchMock=jest.spyOn(globalThis,'fetch');
 try{
   const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);
   await fireEvent.press(screen.getByLabelText("الميكروفون"));
   await waitFor(()=>expect(screen.getByText(/سامعك/)).toBeTruthy());
   const result=[...(useSpeechRecognitionEvent as jest.Mock).mock.calls].reverse().find(([name])=>name==='result')![1];
   await act(async()=>result({results:[{transcript:'هاي كيفك؟'}],isFinal:true}));
   expect(await screen.findByText(/الحمد لله أنا بخير/,{},{timeout:6000})).toBeTruthy();
   expect(Speech.speak).toHaveBeenCalledWith('الحمد لله أنا بخير، شكرًا لسؤالك. وإنت كيفك؟',expect.objectContaining({language:'ar-JO'}));
   expect(fetchMock).not.toHaveBeenCalled();
 }finally{fetchMock.mockRestore();}
});

it('resumes listening after speaking and stops on explicit tap',async()=>{
 const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);
 const mic=screen.getByLabelText('الميكروفون');
 jest.mocked(Mic.start).mockClear();jest.mocked(Speech.speak).mockClear();
 await fireEvent.press(mic);
 await waitFor(()=>expect(screen.getByText(/سامعك/)).toBeTruthy());
 const result=[...(useSpeechRecognitionEvent as jest.Mock).mock.calls].reverse().find(([name])=>name==='result')![1];
 await act(async()=>result({results:[{transcript:'مرحبا'}],isFinal:true}));
 await waitFor(()=>expect(Speech.speak).toHaveBeenCalledTimes(1),{timeout:6000});
 expect(Mic.start).toHaveBeenCalledTimes(1);
 await act(async()=>{jest.mocked(Speech.speak).mock.calls[0][1]?.onDone?.()});
 await waitFor(()=>expect(Mic.start).toHaveBeenCalledTimes(2),{timeout:2500});
 await fireEvent.press(screen.getByLabelText("الميكروفون"));
 expect(screen.queryByText(/سامعك/)).toBeNull();
 await act(async()=>result({results:[{transcript:'مرحبا'}],isFinal:true}));
 expect(Speech.speak).toHaveBeenCalledTimes(1);
});
it('retries the same history exam once without duplicating the student message',async()=>{
 let broken=true,ordinal=0;
 const mock=jest.spyOn(globalThis,'fetch').mockImplementation(async(_url,init)=>{
  const body=JSON.parse(String(init?.body));
  if(broken)return {ok:false,status:503,json:async()=>({error:'unavailable'})} as Response;
  const questions=Array.from({length:body.examCount},()=>({prompt:'تحليل أثر الإصلاح '+(++ordinal),options:['واحد','اثنان','ثلاثة','أربعة'],answerIndex:2,explanation:'تحليل'}));
  return {ok:true,json:async()=>({basis:'topic',answer:JSON.stringify({questions})})} as Response;
 });
 try{
  const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);
  await fireEvent.press(screen.getByText('امتحان طويل'));
  await fireEvent.changeText(screen.getByLabelText('اسم الدرس'),'الثورة الصناعية');
  await fireEvent.press(screen.getByText('أنشئ امتحان الدرس'));
  const retry=await screen.findByText('إعادة المحاولة',{}, {timeout:8000});
  broken=false;
  await fireEvent.press(retry);
  await screen.findByText('ابدأ الامتحان',{}, {timeout:10000});
  expect(ordinal).toBe(15);
  expect(screen.getAllByText(/أنشئ امتحانًا تفاعليًا من 15/)).toHaveLength(1);
  expect(screen.getByText(/دون مرجع من المكتبة/)).toBeTruthy();
 }finally{mock.mockRestore();}
},30000);

it('keeps a partial exam private, then retries only the missing questions with at most two requests in flight',async()=>{
 let good=false,ordinal=0,active=0,peak=0;
 const mock=jest.spyOn(globalThis,'fetch').mockImplementation(async(_url,init)=>{
   const body=JSON.parse(String(init?.body));
   peak=Math.max(peak,++active);
   await new Promise(resolve=>setTimeout(resolve,5));
   active--;
   const questions=Array.from({length:body.examCount},()=>({
     prompt:'اختبار رقم '+(good||ordinal<6?++ordinal:1),options:['أ','ب','ج','د'],answerIndex:0,
   }));
   return {ok:true,json:async()=>({answer:JSON.stringify({questions})})} as Response;
 });
 try {
   const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);
   expect(screen.queryByTestId('teacher-composer')).toBeNull();
   await fireEvent.press(screen.getByText('امتحان طويل'));
   await fireEvent.changeText(screen.getByLabelText('اسم الدرس'),'الكسور');
   await fireEvent.press(screen.getByText('أنشئ امتحان الدرس'));
   const retry=await screen.findByText('إعادة المحاولة',{}, {timeout:8000});
   expect(screen.getByText(/6 من 15/)).toBeTruthy();
   expect(screen.queryByText('ابدأ الامتحان')).toBeNull();
   expect(peak).toBe(2);
   good=true;
   mock.mockClear();
   await fireEvent.press(retry);
   await screen.findByText('ابدأ الامتحان');
   expect(mock).toHaveBeenCalledTimes(3);
   expect(ordinal).toBe(15);
   await fireEvent.press(screen.getByLabelText('Back'));
   expect(screen.getByText('شو حابّ ندرس اليوم؟')).toBeTruthy();
   expect(screen.queryByTestId('teacher-composer')).toBeNull();
 } finally {mock.mockRestore();}
});

it('starts a 15-minute clock only on start and grades saved answers on reopening after expiry',async()=>{
 const key='rafeeq.chat.test-student';
 const quiz=Array.from({length:15},(_,i)=>({prompt:'مسألة '+i,options:['واحد','اثنان','ثلاثة','أربعة'],correct:0,explanation:'شرح الحل'}));
 const saved=async()=>JSON.parse((await AsyncStorage.getItem(key))!)[1];
 await AsyncStorage.setItem(key,JSON.stringify([
   {role:'student',id:'old',content:'سجل قديم'},
   {role:'assistant',id:'exam40',tool:'long',topic:'الفيزياء',content:'امتحان',quiz,target:15},
 ]));
 const first=await render(<LocaleProvider><Teacher/></LocaleProvider>);
 await fireEvent.press(first.getByText('امتحاناتي السابقة'));
 expect(first.queryByTestId('teacher-composer')).toBeNull();
 expect((await saved()).deadline).toBeUndefined();
 const start=Date.now();
 await fireEvent.press(await first.findByText('ابدأ الامتحان'));
 await fireEvent.press(first.getByText(/○ واحد/));
 const exam=await saved();
 expect(exam.deadline).toBeGreaterThanOrEqual(start+900000);
 expect(exam.deadline).toBeLessThanOrEqual(Date.now()+900000);
 expect(exam.draft).toEqual({'0':0});
 await first.unmount();
 await AsyncStorage.setItem(key,JSON.stringify([{role:'student',id:'old',content:'سجل قديم'},{...exam,deadline:Date.now()-1}]));
 const second=await render(<LocaleProvider><Teacher/></LocaleProvider>);
 await fireEvent.press(second.getByText('امتحاناتي السابقة'));
 await second.findByText('انتهى الوقت');
 expect((await saved()).submitted).toEqual({'0':0});
 await fireEvent.press(second.getByText('مراجعة أخطائي'));
 expect(second.getByText('مسألة 1')).toBeTruthy();
 expect(second.getByText(/شرح الحل/)).toBeTruthy();
});

it('keeps a lesson result separate from existing chat history',async()=>{
 await AsyncStorage.setItem('rafeeq.chat.test-student',JSON.stringify([{role:'student',id:'existing',content:'سجل قديم'}]));
 const mock=jest.spyOn(globalThis,'fetch').mockResolvedValue({ok:true,json:async()=>({answer:'نتيجة الشرح'})} as Response);
 try{
   const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);
   await fireEvent.press(screen.getByText('شرح الدرس'));
   await fireEvent.changeText(screen.getByLabelText('اسم الدرس'),'الكسور');
   await fireEvent.press(screen.getAllByText('شرح الدرس').at(-1)!);
   await screen.findByText('نتيجة الشرح');
   expect(screen.queryByTestId('teacher-composer')).toBeNull();
   expect(screen.queryByText('سجل قديم')).toBeNull();
   await fireEvent.press(screen.getByLabelText('Back'));
   await fireEvent.press(screen.getByText('محادثة مع معلمك'));
   expect(screen.getByText('سجل قديم')).toBeTruthy();
   expect(screen.queryByText('نتيجة الشرح')).toBeNull();
 }finally{mock.mockRestore();}
});

it('reopens an earlier saved summary and withholds rewards for an untouched expired exam',async()=>{
 const key='rafeeq.chat.test-student';
 const quiz=[{prompt:'مسألة',options:['واحد','اثنان','ثلاثة','أربعة'],correct:0,explanation:'شرح الحل'}];
 const records=['الدرس الأول','الدرس الثاني'].flatMap(topic=>[
    {role:'student',id:topic+'-q',tool:'summary',topic,content:'طلب تلخيص'},
    {role:'assistant',id:topic,tool:'summary',topic,content:'ملخص '+topic},
 ]);
 await AsyncStorage.setItem(key,JSON.stringify([...records,{role:'assistant',id:'untouched',quiz,content:'امتحان',deadline:Date.now()-100}]));
 const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);
 await fireEvent.press(screen.getByText('تلخيص الدرس'));
 await fireEvent.press(await screen.findByText('الدرس الأول'));
 expect(screen.getByText('ملخص الدرس الأول')).toBeTruthy();
 expect(screen.queryByText('ملخص الدرس الثاني')).toBeNull();
 await waitFor(async()=>expect(JSON.parse((await AsyncStorage.getItem(key))!).at(-1).expired).toBe(true));
 expect(await AsyncStorage.getItem('rewards.v1.test-student:exam:untouched')).toBeFalsy();
});

it('keeps the old exam in the archive, separates exercise messages and answers the reported greeting without network',async()=>{
 const fetchMock=jest.spyOn(globalThis,'fetch').mockRejectedValue(Error('offline'));
 try{
  await AsyncStorage.setItem('rafeeq.chat.test-student',JSON.stringify([
   {role:'student',content:'أنشئ امتحاناً من 15 سؤالاً',id:'past-q'},
   {role:'assistant',content:'اختبار قديم',id:'past-a',quiz:[{prompt:'سؤال قديم',options:['a','b','c','d'],answerIndex:0}]},
   {role:'assistant',content:'من محادثة أخرى',id:'chat-1'}
  ]));
  const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);
  await fireEvent.press(await screen.findByText('حلّ سؤال'));
  expect(screen.queryByText('من محادثة أخرى')).toBeNull();
  expect(screen.queryByText('ابدأ الامتحان')).toBeNull();
  await fireEvent.changeText(screen.getByLabelText('معلمك'),'معلم كيفك');
  await fireEvent.press(screen.getByLabelText('إرسال السؤال'));
  expect(await screen.findByText(/الحمد لله أنا بخير/)).toBeTruthy();
  expect(fetchMock).not.toHaveBeenCalled();
 }finally{fetchMock.mockRestore()}
});
