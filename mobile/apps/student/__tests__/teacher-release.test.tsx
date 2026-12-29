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

it('assembles a complete long exam from two distinct bounded replies',async()=>{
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
  await waitFor(()=>expect(fetchMock).toHaveBeenCalledTimes(3),{timeout:10000});
  expect(await screen.findByText('ابدأ الامتحان',{}, {timeout:10000})).toBeTruthy();
  expect(ordinal).toBe(15);
  expect(requestedCounts).toEqual([3,8,4]);
  expect(fetchMock).toHaveBeenCalledTimes(3);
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
 try{const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);await fireEvent.press(screen.getByText('امتحان طويل'));expect(fetchMock).not.toHaveBeenCalled();await fireEvent.changeText(screen.getByLabelText('اسم الدرس'),'قوانين الحركة');await fireEvent.press(screen.getByText('أنشئ امتحان الدرس'));await waitFor(()=>expect(ordinal).toBe(15),{timeout:10000});await waitFor(()=>expect(screen.getByText('ابدأ الامتحان')).toBeTruthy());expect(calls).toBe(4);expect(screen.queryByText(/لم يكتمل الامتحان/)).toBeNull();}finally{fetchMock.mockRestore();}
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
  await waitFor(()=>expect(Speech.speak).toHaveBeenCalledWith('ما عندك مهام مجدولة اليوم.',expect.objectContaining({language:'ar-JO'})));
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
   expect(await screen.findByText(/الحمد لله أنا بخير/)).toBeTruthy();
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
 await waitFor(()=>expect(Speech.speak).toHaveBeenCalledTimes(1));
 expect(Mic.start).toHaveBeenCalledTimes(1);
 await act(async()=>{jest.mocked(Speech.speak).mock.calls[0][1]?.onDone?.()});
 await waitFor(()=>expect(Mic.start).toHaveBeenCalledTimes(2),{timeout:2500});
 await fireEvent.press(mic);
 expect(screen.queryByText(/سامعك/)).toBeNull();
 await act(async()=>result({results:[{transcript:'مرحبا'}],isFinal:true}));
 expect(Speech.speak).toHaveBeenCalledTimes(1);
});
