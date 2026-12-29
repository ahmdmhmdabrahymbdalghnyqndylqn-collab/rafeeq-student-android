import {asksAboutToday,dailySummary} from '../../lib/today';
import {loadStudyTasks} from '../../lib/study-plan';
import {Text, TextInput} from '../../components/Typography';
import {trackUsage} from '../../lib/usage';
import {useAppearance,nightStyles} from '../../lib/appearance';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../lib/auth';
import { useAvatar } from '../../lib/avatar';
import { router,useFocusEffect,useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import {
  ExpoSpeechRecognitionModule as Mic,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {ActivityIndicator, BackHandler, Image, Keyboard, Platform, useWindowDimensions, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, View} from 'react-native';
import { GlassPressable, GlassPanel, GlassSheen, Material, pearlGlass, sapphire, AppSurface, palette } from '../../components/AppSurface';
import {InteractiveExam} from '../../components/InteractiveExam';
import {parseQuiz,isQuizRequest,freshQuizQuestions,type QuizQuestion} from '../../lib/interactive-exam';
import { artwork,TitleBar } from '../../components/Premium';
import { fetchLibraryCatalog } from '../../lib/library';
import { useLocale } from '../../lib/locale';
import { displayExamLines,teacherPrompt } from '../../lib/exam-colors';
import { keyboardInset } from '../../lib/keyboard-inset';
import { requestedExamCount, examBatchPrompt, examPairs, uniquePairs, formatExam, type ExamPair } from '../../lib/long-exam';

const TEACHER_API_URL =
  process.env.EXPO_PUBLIC_TEACHER_API_URL ??
  'https://rafeeq-private-teacher.ahmdmhmdabrahymbdalghnyqndylqn.workers.dev';
const REQUEST_TIMEOUT_MS = 90_000;
const QUIZ_BATCH_SIZE = 8;
const QUIZ_BATCH_TIMEOUT_MS = 60_000;

type Source = { title: string; subject: string; page: number };
type ChatMessage = {
  id: string;
  role: 'student' | 'assistant';
  content: string;
  sources?: Source[];
  quiz?:QuizQuestion[];
  submitted?:Record<number,number>;
};
type ApiMessage = { role: 'user' | 'assistant'; content: string };
type TeacherAttachment = { uri: string; name: string; mimeType?: string | null; size?: number | null; file?: Blob };

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>'"]/gu,
    (character) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[character] ??
      character,
  );
}

function makeId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function instantReply(question: string, locale: 'ar' | 'en'): string | null {
  const normalized = question
    .replace(/[\u064B-\u065F\u0640]/gu, '')
    .replace(/[أإآ]/gu, 'ا')
    .replace(/[؟?!.,،]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim()
    .toLocaleLowerCase();
  if (/^(مرحبا|اهلا|اهلين|هلا|السلام عليكم|هاي|hello|hi)$/u.test(normalized))
    return locale === 'ar' ? normalized==='السلام عليكم'?'وعليكم السلام، أهلًا فيك!':'أهلًا فيك! كيفك اليوم؟' : 'Hi! How are you today?';
  if (/^(شكرا|شكرا الك|يسلمو|تسلم|thanks|thank you)$/u.test(normalized))
    return locale === 'ar' ? 'العفو، بأي وقت!' : "You're welcome!";
  if (
    !/^(?:(?:هاي|هلا|مرحبا|اهلا|اهلين|السلام عليكم) )?(هاي|هلا|مرحبا|اهلا|اهلين|السلام عليكم|كيف حالك|كيفك|شو اخبارك|شو الأخبار|عامل ايه|عامل إيه|اخبارك|أخبارك|hello|hi|how are you)$/u.test(
      normalized,
    )
  )
    return null;
  return locale === 'ar'
    ? 'الحمد لله أنا بخير، شكرًا لسؤالك. وإنت كيفك؟'
    : 'I am doing well, thank you. How are you?';
}

function friendlyConnectionError(error: unknown, locale: 'ar' | 'en'): string {
  if (error instanceof Error && error.name === 'AbortError')
    return locale === 'ar'
      ? 'استغرق الرد وقتًا أطول من المعتاد. حاول مجددًا.'
      : 'The reply took longer than usual. Please try again.';
  const message = error instanceof Error ? error.message : '';
  if (
    /unknownhost|unable to resolve host|network request failed|failed to fetch|network/i.test(
      message,
    )
  )
    return locale === 'ar'
      ? 'تعذر الاتصال بالمعلم الخاص الآن. تأكد من اتصال الإنترنت ثم أعد المحاولة.'
      : 'The private teacher could not be reached. Check your connection and try again.';
  return locale === 'ar'
    ? 'تعذر تجهيز إجابة المعلم الآن. أعد المحاولة بعد قليل.'
    : 'The teacher could not prepare an answer right now. Please try again shortly.';
}

class TeacherBoundary extends Component<{children:ReactNode;locale:'ar'|'en'},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){if(!this.state.failed)return this.props.children;const ar=this.props.locale==='ar';return <AppSurface><View style={{flex:1,padding:20,justifyContent:'center',gap:12}}><GlassPanel style={{padding:18,borderRadius:18,gap:12}}><Text style={{color:palette.ink,fontWeight:'800',fontSize:18}}>{ar?'تعذر عرض المعلم الخاص':'Teacher display unavailable'}</Text><Text style={{color:palette.muted}}>{ar?'يمكنك الرجوع إلى رئيسية رفيق وإعادة فتح المعلم.':'Return to Rafeeq home and reopen the teacher.'}</Text><Pressable accessibilityRole="button" onPress={()=>{this.setState({failed:false});router.navigate('/(tabs)');}} style={{...sapphire,borderRadius:15,padding:14}}><Text style={{color:'white',textAlign:'center',fontWeight:'800'}}>{ar?'العودة للرئيسية':'Return home'}</Text></Pressable></GlassPanel></View></AppSurface>;}
}
export default function TeacherScreen(){const {locale}=useLocale();return <TeacherBoundary locale={locale}><TeacherContent/></TeacherBoundary>;}
function TeacherContent() {
  const {dark}=useAppearance();const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;
  const { direction, locale, t } = useLocale();
  const [subject, setSubject] = useState('');
  const [unit, setUnit] = useState('');
  const [pendingExam,setPendingExam]=useState<{question:string;groups:number}|null>(null);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [attachment, setAttachment] = useState<TeacherAttachment | null>(null);
  async function pickAttachment() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/jpeg', 'image/png', 'application/pdf'], copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const file = result.assets[0];
      if ((file.size ?? 0) > 8 * 1024 * 1024) {
        setError(locale === 'ar' ? 'اختر ملفًا بحجم ٨ ميغابايت أو أقل.' : 'Choose a file up to 8 MB.');
        return;
      }
      setError('');
      setAttachment({uri:file.uri,name:file.name,mimeType:file.mimeType,size:file.size,file:file.file??undefined});
    } catch {
      setError(locale === 'ar' ? 'تعذر فتح الملف. حاول اختياره مجددًا.' : 'Could not open the file. Select it again.');
    }
  }
  async function captureQuestion() {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        setError(locale === 'ar' ? 'اسمح لرفيق باستخدام الكاميرا لالتقاط السؤال.' : 'Allow Rafeeq to use the camera to capture a question.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({mediaTypes:['images'],quality:0.85,allowsEditing:false});
      const photo = result.assets?.[0];
      if (result.canceled || !photo) return;
      if ((photo.fileSize ?? 0) > 8 * 1024 * 1024) {
        setError(locale === 'ar' ? 'الصورة كبيرة. التقط صورة بحجم ٨ ميغابايت أو أقل.' : 'The photo is too large. Capture an image up to 8 MB.');
        return;
      }
      setError('');
      setAttachment({uri:photo.uri,name:photo.fileName??'question.jpg',mimeType:photo.mimeType??'image/jpeg',size:photo.fileSize,file:photo.file??undefined});
    } catch {
      setError(locale === 'ar' ? 'تعذر فتح الكاميرا. حاول مرة أخرى.' : 'Could not open the camera. Please try again.');
    }
  }
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [error, setError] = useState('');
  const { session } = useAuth();
  const studentAvatar=useAvatar();
  const historyKey = session ? 'rafeeq.chat.' + session.user.id : '';
  const [loaded, setLoaded] = useState('');
  const languageRef=useRef(locale);
  useEffect(()=>{languageRef.current=locale;},[locale]);
  useEffect(() => {
    let active = true;
    if (historyKey)
      void AsyncStorage.getItem(historyKey)
        .then((raw) => {
          if (active) {
            const parsed:unknown=raw?JSON.parse(raw):[];
            if(!Array.isArray(parsed))throw Error('Invalid history');
            setMessages(parsed.filter((m):m is ChatMessage=>!!m&&typeof m.id==='string'&&['student','assistant'].includes(m.role)&&typeof m.content==='string').map(m=>({...m,sources:Array.isArray(m.sources)?m.sources.filter(source=>source&&typeof source.title==='string'&&typeof source.page==='number'):undefined})));
            setLoaded(historyKey);
          }
        })
        .catch(() => {
          if (active) setError(languageRef.current==='ar'?'تعذر فتح سجل المحادثة':'Could not open chat history');
        });
    return () => {
      active = false;
    };
  }, [historyKey]);
  useEffect(() => {
    if (historyKey && loaded === historyKey)
      void AsyncStorage.setItem(historyKey, JSON.stringify(messages)).catch(() =>
        setError(languageRef.current==='ar'?'تعذر حفظ المحادثة':'Could not save chat history'),
      );
  }, [historyKey, loaded, messages]);
  const [buildingExam,setBuildingExam]=useState<string|null>(null);
  const [thinking, setThinking] = useState(false);
  const sendingRef=useRef(false);
  const [examProgress, setExamProgress] = useState('');
  const [toolsOpen,setToolsOpen]=useState(false);

  const threadRef = useRef<ScrollViewInstance>(null);
  const textAlign = direction === 'rtl' ? 'right' : 'left';

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchLibraryCatalog()
        .then((books) => {
          setSubjects(
            [...new Set(books.map((book) => book.subject))].sort((first, second) =>
              first.localeCompare(second, 'ar'),
            ),
          );
        })
        .catch(() => {
          // A question can still be sent without a selected subject.
        });
    }, 0);
    return () => clearTimeout(timer);
  }, []);

  const [options, setOptions] = useState(false);
  const [keyboardOpen, setKeyboardOpen] = useState(false);
  const [keyboardOverlap,setKeyboardOverlap]=useState(0);
  const rootRef=useRef<ComponentRef<typeof View>>(null);
  const keyboardY=useRef<number|null>(null);
  const {height:windowHeight}=useWindowDimensions();
  const measureKeyboard=useCallback(()=>{
    const top=keyboardY.current;
    if(top===null){setKeyboardOverlap(0);return;}
    rootRef.current?.measureInWindow((_x,y,_width,height)=>{
      if(keyboardY.current!==top)return;
      setKeyboardOverlap(keyboardInset(y,height,top));
    });
  },[]);
  useEffect(()=>{const show=Keyboard.addListener(Platform.OS==='ios'?'keyboardWillShow':'keyboardDidShow',event=>{
    keyboardY.current=event.endCoordinates.screenY;setKeyboardOpen(true);requestAnimationFrame(()=>{measureKeyboard();threadRef.current?.scrollToEnd({animated:false});});
  });const hide=Keyboard.addListener(Platform.OS==='ios'?'keyboardWillHide':'keyboardDidHide',()=>{keyboardY.current=null;setKeyboardOpen(false);setKeyboardOverlap(0);});
  return()=>{show.remove();hide.remove();};},[measureKeyboard]);
  useEffect(()=>{const id=requestAnimationFrame(measureKeyboard);return()=>cancelAnimationFrame(id);},[windowHeight,measureKeyboard]);
  const [listening, setListening] = useState(false);
  const prefix = useRef('');
  const microphone=useCallback(async()=>{
    if (listening) {
      Mic.stop();
      return;
    }
    try {
      void Speech.stop();
      if(!(await Mic.requestPermissionsAsync()).granted){
        setError(locale==='ar'?'فعّل إذن الميكروفون لرفيق في إعدادات الهاتف.':'Allow microphone access in app settings.');
        return;
      }
      if(!Mic.isRecognitionAvailable()){
        setError(locale==='ar'?'فعّل خدمة التعرّف على الكلام في إعدادات الهاتف، أو استخدم ميكروفون لوحة المفاتيح.':'Enable a speech recognition service or use keyboard dictation.');
        return;
      }
      setError('');
      prefix.current = input;
      Mic.start({
        lang: locale === 'ar' ? 'ar-JO' : 'en-US',
        interimResults: true,
        continuous: false,
      });
    } catch {
      setError(
        locale === 'ar' ? 'الميكروفون غير متاح. تحقق من إذن الصوت.' : 'Microphone unavailable.',
      );
    }
  } ,[listening,locale,input]);
  const {voice}=useLocalSearchParams<{voice?:string}>();
  const lastVoice=useRef('');
  useFocusEffect(useCallback(()=>{
    if(voice && historyKey && historyKey===loaded && lastVoice.current!==voice){
      lastVoice.current=voice;
      void microphone();
    }
    return ()=>{void Speech.stop();};
  },[voice,historyKey,loaded,microphone]));
  useSpeechRecognitionEvent('start', () => setListening(true));
  useSpeechRecognitionEvent('end', () => setListening(false));
  useSpeechRecognitionEvent('error', (event) => {
    setListening(false);
    if (event.error !== 'aborted')
      setError(
        locale === 'ar'
          ? 'تعذر سماع الصوت. تحقق من إذن الميكروفون وخدمة التعرف على الكلام.'
          : 'Voice input unavailable. Check microphone permissions.',
      );
  });
  useFocusEffect(
    useCallback(
      () => {const back=BackHandler.addEventListener('hardwareBackPress',()=>{if(Keyboard.isVisible()){Keyboard.dismiss();return true;}router.navigate('/(tabs)');return true;});return()=>{back.remove();try{Mic.abort();}catch{/* native recognition may already be stopped */}void Speech.stop().catch(()=>undefined);};},
      [],
    ),
  );
  const history = useMemo<ApiMessage[]>(
    () =>
      messages
        .slice(-4)
        .map((message) => ({
          role: message.role === 'student' ? 'user' : 'assistant',
          content: message.content,
        })),
    [messages],
  );

  const send = useCallback(
    async (preset?: string, groups = 1, lessonConfirmed=false,spoken=false) => {
      const file = preset === undefined ? attachment : null;
      const question = (preset ?? input).trim() || (file ? (locale === 'ar' ? 'حل السؤال في المرفق خطوة بخطوة.' : 'Solve the attached question step by step.') : '');
      if (!historyKey || loaded !== historyKey || !question || thinking || sendingRef.current) return;
      if(!file&&isQuizRequest(question)&&!lessonConfirmed){
        setPendingExam({question,groups});
        setOptions(true);
        Keyboard.dismiss();
        return;
      }
      setToolsOpen(false);
      sendingRef.current=true;

      void trackUsage('teacher_request');
      const studentMessage: ChatMessage = { id: makeId(), role: 'student', content: file ? question + '\n' + file.name : question };
      setMessages((current) => [...current, studentMessage]);
      setInput('');
      setError('');
      const speak=(value:string)=>{
        if(spoken)Speech.speak(value,{language:locale==='ar'?'ar-JO':'en-US'});
      };
      const localAnswer = !file && (asksAboutToday(question)
        ? await loadStudyTasks().then(tasks=>dailySummary(tasks,locale==='ar')).catch(()=>locale==='ar'?'تعذر تحميل الجدول.':'Schedule unavailable.')
        : instantReply(question, locale));
      if (localAnswer) {
        speak(localAnswer);
        setMessages((current) => [
          ...current,
          { id: makeId(), role: 'assistant', content: localAnswer },
        ]);
        sendingRef.current=false;
        requestAnimationFrame(() => threadRef.current?.scrollToEnd({ animated: true }));
        return;
      }
      setThinking(true);
      Keyboard.dismiss();
      requestAnimationFrame(() => threadRef.current?.scrollToEnd({ animated: true }));

      const interactive=!file && isQuizRequest(question);
      const count = file ? 0 : requestedExamCount(question, groups > 1 ? groups * 3 : interactive?3:0);
      const quizQuestions:QuizQuestion[]=[];const pastQuestions=messages.flatMap(m=>m.quiz??[]).slice(-100);
      const longExam = count > 5;
      const pairs: ExamPair[] = [];
      const collectedSources: Source[] = [];
      const examId = makeId();
      if(interactive)setBuildingExam(examId);
      const attempts = interactive?Math.ceil(count/QUIZ_BATCH_SIZE)+(longExam?4:2):longExam ? Math.min(30, Math.ceil(count / 3) + 4) : 1;
      let lastBatchError:unknown=null;
      // Bound the complete request, not just each individual fetch.
      const examDeadline=Date.now()+(interactive?Math.min(300_000,Math.max(90_000,Math.ceil(count/QUIZ_BATCH_SIZE)*75_000+60_000)):longExam?240_000:REQUEST_TIMEOUT_MS);
      try {
        for (let group = 0; group < attempts && (interactive?quizQuestions.length<count:!longExam || pairs.length < count); group++) {
          const remaining=examDeadline-Date.now();
          if(remaining<=0)throw Object.assign(new Error('Exam request timed out'),{name:'AbortError'});
          const controller = new AbortController();
          const timeout = setTimeout(() => controller.abort(), Math.min(remaining,interactive?QUIZ_BATCH_TIMEOUT_MS:REQUEST_TIMEOUT_MS));
          try {
            const wanted = Math.min(interactive?(group===0&&count>QUIZ_BATCH_SIZE?3:QUIZ_BATCH_SIZE):3, count - (interactive?quizQuestions.length:pairs.length));
            const rawPrompt=interactive?(locale==='ar'?'طلب الطالب: ':'Student request: ')+question.slice(0,450)+(locale==='ar'?'\nأنشئ '+wanted+' أسئلة جديدة متنوعة، أربعة خيارات لكل سؤال وإجابة بحرف صحيح، وشرح بجملة واحدة.':'\nGenerate '+wanted+' distinct questions, four choices each, correct answer letter and one-sentence explanation.'):longExam?examBatchPrompt(question,wanted,pairs.length+1,pairs,locale):question;
            const skillFocus=['فهم المفاهيم','التطبيق على موقف جديد','المقارنة والاستنتاج'];
            const lessonInstruction=locale==='ar'?'اختبر الطالب حصراً في هذا الدرس: ':'Test only this lesson: ';
            const prompt=teacherPrompt(interactive?lessonInstruction+unit.trim()+'\n'+rawPrompt+'\n'+(locale==='ar'?skillFocus[group%3]:['Concepts','Application','Comparison and inference'][group%3]):rawPrompt,locale,longExam||count>0||/امتحان|اختبار|أسئلة|اسئلة|exam|quiz|questions/i.test(question));
            if(interactive||longExam) setExamProgress((interactive?quizQuestions.length:pairs.length) + ' / ' + count);
            let form: FormData | undefined;
            if (file) {
              form = new FormData();
              if (Platform.OS === 'web' && file.file) form.append('file', file.file, file.name);
              else form.append('file', { uri: file.uri, name: file.name, type: file.mimeType || 'application/octet-stream' } as unknown as Blob);
              form.append('message', question);
              form.append('locale', locale);
              form.append('subject', subject);
              form.append('unit', unit.trim());
            }
            const response = await fetch(`${TEACHER_API_URL}/${file ? 'chat-attachment' : 'chat'}`, {
              method: 'POST',
              headers: {
                ...(form ? {} : {'content-type': 'application/json'}),
                Authorization: 'Bearer ' + (session?.access_token ?? ''),
              },
              body: form ?? JSON.stringify({ message: prompt, subject, unit: unit.trim(), history: interactive?[]:history, locale, ...(interactive?{examCount:wanted,quizFormat:'json',examNonce:examId+'-'+group,avoidQuestions:[...pastQuestions,...quizQuestions].slice(-40).map(q=>q.prompt)}:{}) }),
              signal: controller.signal,
            });
            const body: unknown = await response.json().catch(() => ({}));
            const answer =
              body &&
              typeof body === 'object' &&
              typeof (body as { answer?: unknown }).answer === 'string'
                ? (body as { answer: string }).answer.trim()
                : '';
            const apiError =
              body &&
              typeof body === 'object' &&
              typeof (body as { error?: unknown }).error === 'string'
                ? (body as { error: string }).error
                : '';
            if (!response.ok || !answer)
              throw Object.assign(new Error(apiError || 'Teacher response is unavailable.'),{status:response.status});
            if (file) setAttachment(null);
            const rawSources =
              body &&
              typeof body === 'object' &&
              Array.isArray((body as { sources?: unknown }).sources)
                ? (body as { sources: unknown[] }).sources
                : [];
            const sources: Source[] = rawSources.flatMap((value) =>
              value &&
              typeof value === 'object' &&
              typeof (value as Source).title === 'string' &&
              typeof (value as Source).subject === 'string' &&
              typeof (value as Source).page === 'number'
                ? [
                    {
                      title: (value as Source).title,
                      subject: (value as Source).subject,
                      page: (value as Source).page,
                    },
                  ]
                : [],
            );
            if(interactive){const fresh=freshQuizQuestions([...pastQuestions,...quizQuestions],parseQuiz(answer),wanted);quizQuestions.push(...fresh);
              if(fresh.length){
                const item:ChatMessage={id:examId,role:'assistant',quiz:[...quizQuestions],content:locale==='ar'?'امتحان تفاعلي':'Interactive exam'};
                setMessages(current=>current.some(m=>m.id===examId)?current.map(m=>m.id===examId?{...m,...item}:m):[...current,item]);
              }
              setExamProgress(quizQuestions.length+' / '+count);} else if(longExam) {
              const fresh=uniquePairs(pairs, examPairs(answer)).slice(0,wanted);
              pairs.push(...fresh);
              collectedSources.push(...sources);
              if(pairs.length) {
                const item:ChatMessage={id:examId,role:'assistant',content:formatExam(pairs,locale),sources:[...new Map(collectedSources.map(source=>[source.title+':'+source.page,source])).values()]};
                setMessages(current=>current.some(m=>m.id===examId)?current.map(m=>m.id===examId?item:m):[...current,item]);
              }
              setExamProgress(pairs.length+' / '+count);
              if (!fresh.length && group >= Math.ceil(count/3)+1) break;
            } else {
              speak(answer);
              setMessages((current) => [...current,{ id: makeId(), role: 'assistant', content: answer, sources }]);
            }
          } catch(batchError) {
            const status=(batchError as {status?:number}|null)?.status;
            if(!interactive||(status!==undefined&&status>=400&&status<500&&status!==408))throw batchError;
            lastBatchError=batchError;
            // Retain previous batches and try the remaining questions with a fresh nonce.
          } finally {
            clearTimeout(timeout);
          }
        }
        if(interactive&&quizQuestions.length!==count)throw lastBatchError??Error('Incomplete validated quiz');
        if(!interactive&&longExam && pairs.length<count) setError(locale==='ar'?'اكتمل '+pairs.length+' من '+count+' سؤالًا فقط. اطلب متابعة الأسئلة المتبقية.':'Only '+pairs.length+' of '+count+' questions were completed. Ask to continue.');
      } catch (requestError) {
        if (file) {
          setInput(question);
          setMessages(current => current.filter(item => item.id !== studentMessage.id));
          setError(locale === 'ar' ? 'تعذر حل المرفق. جرّب صورة واضحة أو ملف PDF نصيًا قصيرًا ثم أعد الإرسال.' : 'Could not read the attachment. Try a clear image or short text PDF and resend.');
          return;
        }
        void trackUsage('teacher_error');
        // Preserve validated questions on a timeout, explicitly marked incomplete.

        setError((interactive&&quizQuestions.length<count?(locale==='ar'?'لم يكتمل الامتحان ('+quizQuestions.length+' من '+count+'). أعد المحاولة. ':'Exam incomplete ('+quizQuestions.length+' of '+count+'). Please retry. '):'')+(longExam && pairs.length ? (locale==='ar'?'اكتمل '+pairs.length+' من '+count+' سؤالًا. ':'Completed '+pairs.length+' of '+count+'. ') : '')+friendlyConnectionError(requestError, locale));
      } finally {
        sendingRef.current=false;
        setBuildingExam(null);
        setExamProgress('');
        setThinking(false);
        requestAnimationFrame(() => threadRef.current?.scrollToEnd({ animated: true }));
      }
    },
    [attachment, historyKey, loaded, history, messages, input, locale, subject, thinking, unit, session],
  );

  useSpeechRecognitionEvent('result', (event) => {
    const phrase = event.results[0]?.transcript;
    if (phrase && event.isFinal && !attachment) {
      void send((prefix.current+' '+phrase).trim().slice(0,1100),1,false,true);
      return;
    }
    if (phrase) setInput((prefix.current + ' ' + phrase).trim().slice(0, 1100));
  });
  const exportAnswer = useCallback(async () => {
    const answer = [...messages].reverse().find((message) => message.role === 'assistant'&&(!message.quiz||message.submitted));
    if (!answer) return;
    const available = await Sharing.isAvailableAsync();
    if (!available) {
      setError(
        locale === 'ar'
          ? 'لا يدعم هذا الجهاز مشاركة ملف PDF.'
          : 'This device cannot share PDF files.',
      );
      return;
    }
    const sourceLines =
      answer.sources
        ?.map(
          (source) =>
            `• ${escapeHtml(source.title)}, ${locale === 'ar' ? 'صفحة' : 'page'} ${source.page}`,
        )
        .join('<br/>') ?? '';
    const html = `<!doctype html><html dir="${direction}" lang="${locale}"><meta charset="utf-8"/><style>body{font-family:Arial,sans-serif;color:#112E51;line-height:1.8;padding:28px}h1{color:#355F8D;font-size:24px}article{white-space:pre-wrap;font-size:16px}.sources{border-top:1px solid #B4DDFF;margin-top:24px;padding-top:14px;color:#355F8D}</style><h1>Rafeeq, ${locale === 'ar' ? 'المعلم الخاص' : 'Private Teacher'}</h1><article>${escapeHtml(answer.content)}</article>${sourceLines ? `<section class="sources"><strong>${locale === 'ar' ? 'المراجع من المكتبة' : 'Library references'}</strong><br/>${sourceLines}</section>` : ''}</html>`;
    try {
      const file = await Print.printToFileAsync({ html, base64: false });
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/pdf',
        dialogTitle:
          locale === 'ar' ? 'حفظ أو مشاركة إجابة المعلم' : 'Save or share teacher answer',
        UTI: 'com.adobe.pdf',
      });
    } catch {
      setError(
        locale === 'ar'
          ? 'تعذر إنشاء ملف PDF. حاول مرة أخرى.'
          : 'We could not create the PDF. Please try again.',
      );
    }
  }, [direction, locale, messages]);

  return (
    <AppSurface>
      <View ref={rootRef} collapsable={false} onLayout={measureKeyboard} style={styles.flex}>
        <View style={[styles.page,{paddingBottom:keyboardOverlap+8}]}>
          <TitleBar title={t('teacher')} onBack={()=>{Keyboard.dismiss();router.navigate('/(tabs)');}} />
          {!keyboardOpen&&!messages.length&&!pendingExam&&<View style={styles.teacherHero}><View style={{flexDirection:'row',alignItems:'center',gap:12}}>
  <Text style={{fontSize:30,color:dark?'#98E4FF':'#1855A4'}}>π</Text>
  <Image source={artwork.teacher} style={[styles.heroRobot,{height:Math.max(58,Math.min(148,windowHeight*.17,(windowHeight-600)*.48))}]}/>
  <Text style={{fontSize:30,color:dark?'#98E4FF':'#1855A4'}}>√</Text>
</View><Text style={styles.heroCaption}>{locale==='ar'?'كيف أساعدك اليوم؟':'How can I help today?'}</Text></View>}
          {!keyboardOpen&&<View style={styles.subjectToolbar}><Pressable accessibilityRole="button" onPress={()=>setOptions(!options)} style={styles.subjectButton}><Material radius={19}/><Text numberOfLines={1} style={styles.subjectToolbarText}>{subject||(locale==='ar'?'اختر المادة ▾':'Choose subject ▾')}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="PDF" disabled={!messages.some(m=>m.role==='assistant'&&(!m.quiz||m.submitted))} onPress={()=>void exportAnswer()} style={[styles.subjectButton,{flex:0,minWidth:56},!messages.some(m=>m.role==='assistant')&&styles.disabled]}><Material radius={19}/><Text style={styles.subjectToolbarText}>PDF</Text></Pressable></View>}
          {options && (
            <GlassPanel style={styles.context}>
              <Text style={[styles.contextLabel, { textAlign }]}>
                {locale === 'ar' ? 'المادة' : 'Subject'}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ direction: direction === 'rtl' ? 'rtl' : 'ltr' }}
                contentContainerStyle={styles.subjects}
              >
                <SubjectChip
                  label={locale === 'ar' ? 'أي مادة' : 'Any subject'}
                  active={!subject}
                  onPress={() => {if(subject)setUnit('');setSubject('');}}
                />
                {subjects.map((name) => (
                  <SubjectChip
                    key={name}
                    label={name}
                    active={subject === name}
                    onPress={() => {if(subject!==name)setUnit('');setSubject(name);}}
                  />
                ))}
              </ScrollView>
              <TextInput
                maxLength={120}
                accessibilityLabel={locale === 'ar' ? 'اسم الدرس' : 'Lesson title'}
                value={unit}
                onChangeText={setUnit}
                placeholder={
                  locale === 'ar' ? 'اسم الدرس، مثل قوانين الحركة' : 'Lesson title, e.g. Laws of motion'
                }
                placeholderTextColor={dark?'#B4DDFF':palette.muted}
                style={[styles.unit, { textAlign }]}
              />
              {pendingExam&&<Text style={{color:dark?'white':palette.ink}}>{locale==='ar'?'حدّد الدرس الذي تريد أن تختبر نفسك فيه.':'Choose the lesson for your exam.'}</Text>}
              <Pressable accessibilityRole="button" disabled={!!pendingExam&&!unit.trim()} onPress={()=>{
                setOptions(false);
                if(pendingExam&&unit.trim()){
                  setPendingExam(null);
                  void send(pendingExam.question,pendingExam.groups,true);
                }
              }} style={[styles.subjectConfirm,pendingExam&&!unit.trim()?styles.disabled:null]}><Material dark radius={18}/><Text style={{color:'white',fontWeight:'800'}}>{pendingExam?(locale==='ar'?'أنشئ امتحان الدرس':'Generate lesson exam'):'OK'}</Text></Pressable>
              {pendingExam&&<Pressable accessibilityRole="button" onPress={()=>{setPendingExam(null);setOptions(false);}}><Text style={{color:dark?'white':palette.ink}}>{locale==='ar'?'إلغاء':'Cancel'}</Text></Pressable>}
            </GlassPanel>
          )}
          <View style={styles.chat}>
            <ScrollView
              style={styles.threadScroll}
              ref={threadRef}
              contentContainerStyle={styles.thread}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
            >
            {!keyboardOpen&&!thinking&&!pendingExam&&(!messages.length||toolsOpen) && <View style={styles.quick}>{([{ar:'حل سؤال',en:'Solve a question',promptAr:'ساعدني على حل سؤال خطوة بخطوة. اطلب مني السؤال إن لم أرسله.',promptEn:'Help me solve a question step by step. Ask for the question if needed.'},{ar:'تلخيص',en:'Summarize',promptAr:'لخص الدرس المحدد في نقاط واضحة. اطلب اسم الدرس إن لم أحدده.',promptEn:'Summarize the selected lesson in clear points. Ask for the lesson if unspecified.'},{ar:'مراجعة',en:'Review',promptAr:'راجع معي أهم أفكار الدرس المحدد، ثم اسألني سؤال مراجعة.',promptEn:'Review the selected lesson with me, then ask a review question.'}]).map((item,index)=><QuickButton iconIndex={[1,2,3][index]} key={item.en} label={locale==='ar'?item.ar:item.en} onPress={()=>void send(locale==='ar'?item.promptAr:item.promptEn)}/>)}
              <QuickButton iconIndex={0}
                label={locale === 'ar' ? 'اشرح الدرس' : 'Explain a lesson'}
                onPress={() =>
                  void send(
                    locale === 'ar'
                      ? 'اشرح لي الدرس ببساطة مع مثال.'
                      : 'Explain this lesson simply with an example.',
                  )
                }
              />
              <QuickButton iconIndex={4}
                label={locale === 'ar' ? 'امتحان قصير' : 'Create a quiz'}
                onPress={() =>
                  void send(
                    locale === 'ar'
                      ? 'أنشئ امتحانًا قصيرًا من 3 أسئلة اختيار من متعدد.'
                      : 'Create a 3-question multiple-choice quiz.',
                  )
                }
              />
              <QuickButton iconIndex={5}
                label={locale === 'ar' ? 'امتحان طويل' : 'Long exam'}
                onPress={() =>
                  void send(
                    locale === 'ar'
                      ? 'أنشئ امتحانًا تفاعليًا من 15 سؤالًا متعدد الخيارات.'
                      : 'Create a 15-question multiple-choice exam.',
                    5,
                  )
                }
              />
            </View>}
              {messages.map((message) => message.quiz?<InteractiveExam key={message.id} generating={buildingExam===message.id} questions={message.quiz} submitted={message.submitted} locale={locale} onSubmit={(submitted,report)=>setMessages(current=>current.map(m=>m.id===message.id?{...m,submitted,content:report}:m))}/>: (
                <MessageBubble
                  key={message.id}
                  message={message}
                  studentAvatar={studentAvatar}
                  direction={direction}
                  locale={locale}
                />
              ))}
              {thinking && (
                <View style={styles.thinking}>
                  <Image
                    source={artwork.teacher}
                    style={styles.thinkingIcon}
                  />
                  <ActivityIndicator color={palette.blue} />
                  <Text style={[styles.thinkingText, { textAlign }]}>
                    {examProgress
                      ? (locale==='ar'?'أسئلة جاهزة: ':'Questions ready: ')+examProgress.replace(' / ',locale==='ar'?' من ':' of ')
                      : locale==='ar'?'المعلّم يكتب…':'Your teacher is writing…'}
                  </Text>
                </View>
              )}
              {error ? (
                <Text accessibilityRole="alert" style={[styles.error, { textAlign }]}>
                  {error}
                </Text>
              ) : null}
            </ScrollView>
            {!keyboardOpen&&!!messages.length&&!thinking&&!pendingExam&&<Pressable accessibilityRole="button" accessibilityState={{expanded:toolsOpen}} onPress={()=>setToolsOpen(open=>!open)} style={styles.toolToggle}><Text style={styles.quickText}>{locale==='ar'?(toolsOpen?'إخفاء أدوات الدراسة':'أدوات الدراسة'):(toolsOpen?'Hide study tools':'Study tools')}</Text></Pressable>}

          </View>
            {attachment && <Pressable disabled={thinking} accessibilityRole="button" onPress={() => setAttachment(null)} style={{padding:8}}>
              {attachment.mimeType?.startsWith('image/') && <Image source={{uri:attachment.uri}} style={{width:44,height:44,borderRadius:10}}/>}<Text numberOfLines={1} style={{color:dark?'#BCE9FF':palette.ink}}>{attachment.name} · {locale==='ar'?'إزالة':'Remove'}</Text>
            </Pressable>}
            <View style={styles.composer} testID="teacher-composer-bar"><Material radius={26}/>
              <Pressable disabled={thinking} accessibilityRole="button" accessibilityLabel={locale==='ar'?'اختيار صورة أو PDF':'Choose image or PDF'} onPress={() => void pickAttachment()} style={styles.micButton}>
                <Image source={artwork.pdf} tintColor={dark?'#FFFFFF':'#092C57'} style={{width:24,height:24,resizeMode:'contain'}}/>
              </Pressable>
              <Pressable disabled={thinking} accessibilityRole="button" accessibilityLabel={locale==='ar'?'تصوير سؤال بالكاميرا':'Capture a question with the camera'} onPress={() => void captureQuestion()} style={styles.micButton}>
                <Image source={artwork.camera} tintColor={dark?'#FFFFFF':'#092C57'} style={{width:24,height:24,resizeMode:'contain'}}/>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={locale==='ar'?'الميكروفون':'Microphone'}
                onPress={() => void microphone()}
                style={styles.micButton}
              ><Material radius={22}/>
                {listening?<Text style={styles.micText}>■</Text>:<Image source={require('../../assets/crystal/mic.png')} style={{tintColor:dark?'white':'#082859',width:23,height:23,resizeMode:'contain'}}/>}
              </Pressable>
              <TextInput
                accessibilityLabel={t('teacher')}
                value={input}
                onChangeText={setInput}
                onFocus={() => {setOptions(false);requestAnimationFrame(() => threadRef.current?.scrollToEnd({ animated: true }));}}
                placeholder={locale==='ar'?'اكتب سؤالك هنا ...':'Type your question here ...'}
                placeholderTextColor={dark?'#B4DDFF':palette.muted}
                editable={!thinking}
                style={[styles.input, { textAlign }]}
                testID="teacher-composer"
                multiline
                maxLength={1100}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={locale === 'ar' ? 'إرسال السؤال' : 'Send question'}
                disabled={(!input.trim() && !attachment) || thinking}
                onPress={() => void send()}
                style={[styles.send, ((!input.trim() && !attachment) || thinking) && styles.disabled]}
              >
                {thinking ? (
                  <ActivityIndicator color={palette.white} />
                ) : (
                  <><Material dark radius={22}/><Text style={styles.sendText}>➜</Text></>
                )}
              </Pressable>
            </View>
        </View>
      </View>
    </AppSurface>
  );
}

function SubjectChip({
  active,
  label,
  onPress,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
}) {
 const {dark}=useAppearance();const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.subjectChip, active && styles.subjectChipActive]}
    >
      <Text style={[styles.subjectText, active && styles.subjectTextActive]}>{label}</Text>
    </Pressable>
  );
}
const toolArt=[require('../../assets/crystal/tool0.webp'),require('../../assets/crystal/tool1.webp'),require('../../assets/crystal/tool2.webp'),require('../../assets/crystal/tool3.webp'),require('../../assets/crystal/tool4.webp'),require('../../assets/crystal/tool5.webp')];
function QuickButton({ iconIndex,label, onPress }: { iconIndex:number;label: string; onPress: () => void }) {
 const {dark}=useAppearance();const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;

  const {height}=useWindowDimensions();
  return <GlassPressable accessibilityRole="button" onPress={onPress} style={styles.quickButton}>
      <Image source={toolArt[iconIndex]} style={{width:100,height:Math.max(34,Math.min(66,height*.073,(height-540)*.17)),resizeMode:'contain'}}/>
      <Text style={styles.quickText}>{label}</Text>
    </GlassPressable>;
}
function MessageBubble({direction,locale,message,studentAvatar}:{direction:'rtl'|'ltr';locale:'ar'|'en';message:ChatMessage;studentAvatar?:string}){
 const {dark}=useAppearance();const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;

 const student=message.role==='student';const align=direction==='rtl'?'right':'left';
 if(student)return <View style={[styles.studentMessage,{direction:'ltr'},direction==='ltr'&&styles.studentMessageReverse]}><View style={styles.studentBubble}><GlassSheen dark={dark} radius={19}/><Text style={[styles.messageText,styles.studentText,{textAlign:align}]}>{message.content}</Text></View>{studentAvatar?<Image source={{uri:studentAvatar}} style={styles.avatar}/>:<View style={[styles.avatar,styles.avatarPlaceholder]}><Text style={{color:'white',fontWeight:'900',fontSize:11}}>{locale==='ar'?'أنت':'You'}</Text></View>}</View>;
 return <View style={styles.assistantMessage}><Image source={artwork.teacher} style={styles.avatar}/><View style={styles.assistantBubble}><Material radius={20}/><View style={styles.examLines}>{displayExamLines(message.content).map((line,i)=>line.text?<View key={i} style={line.kind==='answer'?styles.answerLine:line.kind==='option'?[styles.choiceLine,line.correct&&styles.correctChoice]:line.kind==='question'?styles.questionLine:line.kind==='explanation'?styles.explanationLine:undefined}>{line.kind==='option'&&!line.correct&&<Material radius={20}/>}<View style={[styles.lineContent,{direction:'ltr',flexDirection:direction==='rtl'?'row-reverse':'row'}]}>{line.letter?<View style={[styles.optionLetter,line.correct&&styles.correctLetter]}><Text style={styles.letterInk}>{line.letter}</Text></View>:line.kind==='question'?<Text style={styles.questionSymbol}>?</Text>:line.kind==='answer'?<Image source={artwork.competition} style={styles.answerTrophy}/>:null}<Text style={[styles.messageText,styles.lineText,{textAlign:align},line.kind==='question'?styles.questionInk:line.kind==='option'?(line.correct?styles.correctInk:styles.choiceInk):line.kind==='answer'?styles.answerInk:line.kind==='explanation'?styles.explanationInk:null]}>{line.text}</Text>{line.correct&&<Text accessibilityLabel={locale==='ar'?'الخيار الصحيح':'Correct choice'} style={styles.correctTick}>✓</Text>}</View></View>:<View key={i} style={{height:7}}/>)}</View>
 <Pressable accessibilityRole="button" onPress={()=>{void Speech.stop().then(()=>Speech.speak(message.content,{language:locale==='ar'?'ar':'en'}));}}><Text style={styles.source}>{locale==='ar'?'استمع للإجابة':'Listen to answer'}</Text></Pressable>
 {message.sources?.length?<View style={styles.sources}><Text style={[styles.sourceHeading,{textAlign:align}]}>{locale==='ar'?'من المكتبة':'From the library'}</Text>{message.sources.slice(0,3).map(source=><Text key={source.title+'-'+source.page} style={[styles.source,{textAlign:align}]}>{source.title}, {locale==='ar'?'ص':'p.'} {source.page}</Text>)}</View>:null}</View></View>;
}

const baseAppearanceStyles = StyleSheet.create({
  flex: { flex: 1,minHeight:0 },
  examLines:{gap:7},lineContent:{alignItems:'center',gap:7},lineText:{flex:1,minWidth:0},questionLine:{paddingVertical:6},choiceLine:{...pearlGlass,borderRadius:20,paddingHorizontal:8,paddingVertical:6},correctChoice:{backgroundColor:'#CBEFD2',borderColor:'#72BD74',borderWidth:1.5},optionLetter:{width:27,height:27,borderRadius:14,backgroundColor:'#383E48',borderWidth:1,borderColor:'#355F8D',alignItems:'center',justifyContent:'center'},correctLetter:{backgroundColor:'#178744',borderColor:'#9AE9A3'},letterInk:{color:'white',fontWeight:'900'},correctTick:{color:'#13703C',fontSize:19,fontWeight:'900'},questionSymbol:{color:'white',backgroundColor:'#355F8D',borderRadius:9,width:25,textAlign:'center',fontSize:19,fontWeight:'900'},answerLine:{backgroundColor:'#EAF6FF',borderRadius:19,paddingHorizontal:9,paddingVertical:8,borderWidth:1.5,borderColor:'#355F8D'},answerTrophy:{width:25,height:25,borderRadius:6,resizeMode:'contain'},explanationLine:{...pearlGlass,borderRadius:15,padding:8},questionInk:{color:'#171A20',fontWeight:'900'},choiceInk:{color:'#383E48',fontWeight:'600'},correctInk:{color:'#12562C',fontWeight:'800'},answerInk:{color:'#17603D',fontWeight:'900'},explanationInk:{color:'#383E48',fontWeight:'700'},subjectToolbar:{flexDirection:'row',gap:7},subjectButton:{flex:1,...pearlGlass,borderRadius:19,paddingVertical:7,paddingHorizontal:12,alignItems:'center'},subjectToolbarText:{color:palette.navy,fontWeight:'800',fontSize:12},subjectConfirm:{...sapphire,borderRadius:18,padding:8,alignItems:'center'},micButton:{...pearlGlass,width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center'},micText:{fontSize:21,color:palette.navy},avatarPlaceholder:{backgroundColor:palette.blue,alignItems:'center',justifyContent:'center'},
  teacherHero:{alignItems:'center',gap:4,flexShrink:0},heroRobot:{width:160,height:114,resizeMode:'contain'},heroCaption:{color:palette.ink,fontWeight:'700',fontSize:20,textAlign:'center'},
  page: { flex: 1, minHeight: 0, padding: 8, gap: 6 },
  head: { flexDirection:'row',gap:8,alignItems:'center',flexShrink:0,padding:8,borderRadius:20,...sapphire },
  headButton:{minWidth:44,minHeight:42,borderRadius:15,paddingHorizontal:8,backgroundColor:'#FFFFFF24',alignItems:'center',justifyContent:'center'},headButtonText:{color:palette.white,fontWeight:'800',fontSize:13},
  icon: { width: 44, height: 44,borderRadius:22 },
  headCopy: { flex: 1,minWidth:0 },
  title: { color: palette.white, fontSize: 19, fontWeight: '800' },
  hint: { color: '#B4DDFF', marginTop: 3, fontSize: 13, lineHeight: 18 },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 99,
    ...pearlGlass,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  statusDot: { color: '#355F8D', fontSize: 10 },
  statusText: { color: '#355F8D', fontWeight: '700', fontSize: 12 },
  context: { borderWidth: 1, borderColor: palette.border, borderRadius: 18, padding: 12, gap: 9 },
  contextLabel: { color: palette.ink, fontWeight: '800' },
  subjects: { gap: 7 },
  subjectChip: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  subjectChipActive: { ...sapphire, borderColor: palette.blue },
  subjectText: { color: palette.ink, fontSize: 12, fontWeight: '700' },
  subjectTextActive: { color: palette.white },
  unit: {
    minHeight: 42,
    borderRadius: 12,
    ...pearlGlass,
    color: palette.ink,
    paddingHorizontal: 12,
  },
  chat:{flex:1,minHeight:0},
  chatTop:{flexDirection:'row',gap:8,justifyContent:'space-between',alignItems:'center',padding:6},
  chatTitle: { color: palette.ink, fontWeight: '800', fontSize: 17 },
  chatHint: { color: palette.muted, marginTop: 3, maxWidth: 260, fontSize: 12, lineHeight: 17 },
  pdf: {
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderWidth: 1,
    borderColor: palette.border,
  },
  pdfText: { color: palette.blue, fontWeight: '800', fontSize: 12 },
  threadScroll: { flex: 1, minHeight: 0 },
  thread: { paddingHorizontal: 8, paddingVertical:12, gap: 14 },
  assistantMessage: { flexDirection:'row',direction:'ltr',gap:4,alignItems:'flex-start',width:'100%',paddingVertical:1 },
  studentMessage: { flexDirection:'row',alignItems:'center',gap:6,alignSelf: 'flex-end', maxWidth: '92%' },
  studentMessageReverse: { flexDirection: 'row-reverse' },
  avatar: { width:35,height:35,resizeMode:'contain',borderRadius:18 },
  assistantBubble: {
    flex: 1,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius:20,
    padding:13,
    overflow:'hidden',
    ...pearlGlass,
  },
  studentBubble: {
    borderRadius:19,
    maxWidth:'84%',
    paddingHorizontal:14,
    paddingVertical:10,
    ...pearlGlass,
    backgroundColor:'#EAF6FF',
  },
  messageName: { color: palette.blue, fontSize: 12, fontWeight: '800', marginBottom: 4 },
  studentName: { color: '#B4DDFF' },
  messageText: { color: palette.ink, fontSize: 15,lineHeight:24 },
  studentText: { color: palette.ink },
  sources: {
    marginTop: 10,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: palette.border,
    gap: 3,
  },
  sourceHeading: { color: palette.muted, fontSize: 11, fontWeight: '800' },
  source: { color: palette.blue, fontSize: 11, lineHeight: 16 },
  thinking: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    borderRadius: 14,
    padding: 11,
    backgroundColor: palette.ice,
  },
  thinkingIcon: { width: 25, height: 25, borderRadius: 8 },
  thinkingText: { flex: 1, color: palette.ink, fontSize: 13, lineHeight: 18 },
  error: {
    color: '#A34242',
    backgroundColor: '#EAF6FF',
    borderRadius: 12,
    padding: 10,
    lineHeight: 20,
  },
  toolToggle:{alignSelf:'center',paddingHorizontal:15,minHeight:40,justifyContent:'center',borderBottomWidth:1,borderBottomColor:'#355F8D'},
  quick: { flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:8 },
  quickButton: {width:'48.8%',borderRadius:22,paddingVertical:6,alignItems:'center',gap:2},
  quickText: {color:palette.navy,fontSize:15,fontWeight:'800'},
  composer: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-end',
    ...pearlGlass,
    borderRadius:26,
    padding: 7,
    flexShrink: 0,
    backgroundColor: '#FFFFFF',
  },
  input: {
    flex: 1,
    minHeight: 43,
    maxHeight: 84,
    color: palette.ink,
    paddingHorizontal: 10,
    paddingVertical: 9,
    ...pearlGlass,
    borderRadius: 22,
    fontSize: 14,
  },
  send: {
    width: 44,
    height: 44,
    borderRadius: 22,
    ...sapphire,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendText: { color: '#FFFFFF', fontWeight: '900', fontSize: 24 },
  disabled: { opacity: 0.45 },
});

// Triggers device and browser QA for the attachment-enabled teacher screen.
