import {reportFailure} from '../../lib/error-monitor';
import {takeQuestion} from "../../lib/chat-transfer";
import {PearlBot} from '../../components/PearlBot';
import {StudyLab,labTitles,type Lab} from '../../components/StudyLab';
import {rotateChoices} from '../../lib/study-lab';
import { awardExam } from '../../lib/rewards';
import { quizFocus, runQuizBatches } from '../../lib/quiz-batches';
import {resumeStudy,TEACHER_API_URL,accountReply,isFollowUp,rememberStudy} from '../../lib/assistant';
import {examDeadline} from '../../lib/exam-timing';
import {AppState,Linking} from 'react-native';
import {Text, TextInput} from '../../components/Typography';
import {trackUsage} from '../../lib/usage';
import {useAppearance,nightStyles} from '../../lib/appearance';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useAuth } from '../../lib/auth';
import { useAvatar } from '../../lib/avatar';
import { router,useFocusEffect,useLocalSearchParams } from 'expo-router';
import * as Speech from 'expo-speech';
import {useVoiceSession} from '../../lib/voice-session';
import {visionFrames} from '../../lib/vision';
import * as DocumentPicker from 'expo-document-picker';
import * as ImagePicker from 'expo-image-picker';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { Component, useCallback, useEffect, useMemo, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import {ActivityIndicator, BackHandler, Image, Keyboard, Platform, useWindowDimensions, Pressable, ScrollView, type ScrollViewInstance, StyleSheet, View} from 'react-native';
import { GlassPressable, GlassPanel, GlassSheen, Material, pearlGlass, sapphire, AppSurface, palette } from '../../components/AppSurface';
import {InteractiveExam} from '../../components/InteractiveExam';
import {quizReport,parseQuiz,isQuizRequest,freshQuizQuestions,type QuizQuestion} from '../../lib/interactive-exam';
import { artwork,TitleBar } from '../../components/Premium';
import { fetchLibraryCatalog } from '../../lib/library';
import { useLocale } from '../../lib/locale';
import { displayExamLines,teacherPrompt } from '../../lib/exam-colors';
import { keyboardInset } from '../../lib/keyboard-inset';
import { requestedExamCount, examBatchPrompt, examPairs, uniquePairs, formatExam, type ExamPair } from '../../lib/long-exam';

async function within<T>(job:Promise<T>,ms:number,fallback:T){
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{return await Promise.race([job,new Promise<T>(resolve=>{timer=setTimeout(()=>resolve(fallback),ms)})])}
  finally{clearTimeout(timer)}
}
const REQUEST_TIMEOUT_MS = 90_000;
const QUIZ_BATCH_SIZE = 3;
const QUIZ_BATCH_TIMEOUT_MS = 60_000;

const bot = require('../../assets/pearl/bot.png');
const tutorIcons={
  archive:require('../../assets/tutor/archive.png'),
  board:require('../../assets/tutor/board.png'),
  camera:require('../../assets/tutor/camera.png'),
  daily:require('../../assets/tutor/daily.png'),
  exercise:require('../../assets/tutor/exercise.png'),
  genius:require('../../assets/tutor/genius.png'),
  lesson:require('../../assets/tutor/lesson.png'),
  long:require('../../assets/tutor/long.png'),
  mistakes:require('../../assets/tutor/mistakes.png'),
  oral:require('../../assets/tutor/oral.png'),
  report:require('../../assets/tutor/report.png'),
  rescue:require('../../assets/tutor/rescue.png'),
  review:require('../../assets/tutor/review.png'),
  saved:require('../../assets/tutor/saved.png'),
  short:require('../../assets/tutor/short.png'),
  spaced:require('../../assets/tutor/spaced.png'),
  speed:require('../../assets/tutor/speed.png'),
  summary:require('../../assets/tutor/summary.png'),
};
const studyTools = {
  lesson: {fr:'Explication',ar:'شرح الدرس',en:'Explain a lesson',icon:tutorIcons.lesson},
  exercise: {fr:'Résoudre',ar:'حلّ سؤال',en:'Solve a question',icon:tutorIcons.exercise},
  short: {fr:'Quiz court',ar:'امتحان قصير',en:'Short quiz',icon:tutorIcons.short},
  genius: {fr:'Olympiades',ar:'وضع العباقرة',en:'Olympiad mode',icon:tutorIcons.genius},
  long: {fr:'Examen long',ar:'امتحان طويل',en:'Long exam',icon:tutorIcons.long},
  summary: {fr:'Résumé',ar:'تلخيص الدرس',en:'Summarize',icon:tutorIcons.summary},
  review: {fr:'Révision',ar:'مراجعة',en:'Review',icon:tutorIcons.review},
  archive: {fr:'Mes examens',ar:'امتحاناتي السابقة',en:'Exam archive',icon:tutorIcons.archive},
  chat: {fr:'Mon professeur',ar:'محادثة مع معلمك',en:'Chat with your tutor',icon:bot},
};
type StudyTool=keyof typeof studyTools;
type StudyPage='hub' | StudyTool;
const lessonPrompts={
  lesson:{ar:'اشرح لي الدرس ببساطة مع مثال.',en:'Explain this lesson simply with an example.'},
  summary:{ar:'لخص الدرس في نقاط واضحة.',en:'Summarize this lesson in clear points.'},
  review:{ar:'راجع معي أهم أفكار الدرس، ثم اسألني سؤال مراجعة.',en:'Review the main ideas with me, then ask a review question.'},
};
const examPrompts={
  short:{ar:'أنشئ امتحانًا قصيرًا من 3 أسئلة اختيار من متعدد.',en:'Create a 3-question multiple-choice quiz.'},
  genius:{ar:'أنشئ امتحان أولمبياد من 3 أسئلة. اربط مفهومين واستنتج عكسيًا وغيّر الفرضيات. استبعد أقرب مشتت بالتعليل.',en:'Create a 3-question Olympiad quiz. Combine two concepts and reverse reasoning under changed assumptions. Explain why the closest alternative fails.'},
  long:{ar:'أنشئ امتحانًا تفاعليًا من 15 سؤالًا صعبًا متعدد الخيارات.',en:'Create a challenging 15-question multiple-choice exam.'},
};

type Source = { title: string; subject: string; page: number };
type ChatMessage = {
  id: string;
  role: 'student' | 'assistant';
  content: string;
  sourcesVerified?:boolean;
  sources?: Source[];
  general?:boolean;
  quiz?:QuizQuestion[];
  target?:number;
  tool?:StudyPage;
  topic?:string;
  deadline?:number;
  gradedAt?:number;
  preparedMs?:number;
  expired?:boolean;
  draft?:Record<number,number>;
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

function friendlyConnectionError(error: unknown, locale: 'ar' | 'en'): string {
  if (error instanceof Error && error.name === 'AbortError')
    return locale === 'ar'
      ? 'استغرق الرد وقتًا أطول من المعتاد. حاول مجددًا.'
      : 'The reply took longer than usual. Please try again.';
  const status=(error as {status?:number})?.status;
  const ar=locale==='ar';
  if(status===401)return ar?'انتهت الجلسة. سجّل الدخول مجددًا.':'Sign in again to refresh your session.';
  if(status===429)return ar?'بلغت حد الطلبات المؤقت. احتفظنا بأسئلتك، حاول لاحقًا.':'Request limit reached. Please retry later.';
  if(status===422)return ar?'لم أجد نصًا مطابقًا. حدّد المادة واسم الدرس بدقة أو أرفق الصفحة.':'No matching source. Specify the subject and lesson or attach the page.';
  if(status===502)return ar?'تعذّر التحقق من خيارات الأسئلة. أعد المحاولة.':'Could not validate the questions. Retry.';
  if(status===503 && (error as {cause?:string})?.cause==='capacity')return ar?'نفدت حصة التوليد مؤقتًا. جرّب تحديد المادة واسم الدرس للبحث في الكتب. لا تحتاج إلى مفتاح.':'Generation quota reached. Try selecting a subject and topic to search the books.';
  if(status===503)return ar?'خدمة معلمك مشغولة مؤقتًا. حاول بعد قليل.':'Your tutor is temporarily unavailable.';
  const message = error instanceof Error ? error.message : '';
  if (
    /unknownhost|unable to resolve host|network request failed|failed to fetch|network/i.test(
      message,
    )
  )
    return locale === 'ar'
      ? 'تعذر الاتصال بمعلمك الآن. تأكد من اتصال الإنترنت ثم أعد المحاولة.'
      : 'Your tutor could not be reached. Check your connection and try again.';
  return locale === 'ar'
    ? 'تعذر تجهيز إجابة المعلم الآن. أعد المحاولة بعد قليل.'
    : 'The teacher could not prepare an answer right now. Please try again shortly.';
}

class TeacherBoundary extends Component<{children:ReactNode;locale:'ar'|'en'},{failed:boolean}>{
 state={failed:false};
 static getDerivedStateFromError(){return {failed:true};}
 render(){if(!this.state.failed)return this.props.children;const ar=this.props.locale==='ar';return <AppSurface><View style={{flex:1,padding:20,justifyContent:'center',gap:12}}><GlassPanel style={{padding:18,borderRadius:18,gap:12}}><Text style={{color:palette.ink,fontWeight:'800',fontSize:18}}>{ar?'تعذر عرض معلمك':'Teacher display unavailable'}</Text><Text style={{color:palette.muted}}>{ar?'يمكنك الرجوع إلى رئيسية رفيق وإعادة فتح المعلم.':'Return to Rafeeq home and reopen the teacher.'}</Text><Pressable accessibilityRole="button" onPress={()=>{this.setState({failed:false});router.navigate('/(tabs)');}} style={{...sapphire,borderRadius:15,padding:14}}><Text style={{color:'white',textAlign:'center',fontWeight:'800'}}>{ar?'العودة للرئيسية':'Return home'}</Text></Pressable></GlassPanel></View></AppSurface>;}
}
export default function TeacherScreen(){const {locale}=useLocale();const {session}=useAuth();return <TeacherBoundary locale={locale}><TeacherContent key={session?.user.id}/></TeacherBoundary>;}
function TeacherContent() {
  const {dark}=useAppearance();const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;
  const { direction, locale, t, french } = useLocale();
  const [lowData,setLowData]=useState(false);
  const [lab,setLab]=useState<Lab|null>(null);
  const [query,setQuery]=useState('');
  const params=useLocalSearchParams<{tool?:string;q?:string;nonce?:string}>();
  const routed=useRef('');
  const ar = locale==='ar';
  const ui=french?'fr':locale;
  const [page,setPage]=useState<StudyPage>('hub');
  const [subject, setSubject] = useState('');
  const [unit, setUnit] = useState('');
  const [level,setLevel]=useState(5);
  const [pendingExam,setPendingExam]=useState<{question:string;groups:number}|null>(null);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [attachment, setAttachment] = useState<TeacherAttachment | null>(null);
  async function pickAttachment() {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['image/*', 'video/mp4','video/quicktime','application/pdf'], copyToCacheDirectory: true,
      });
      if (result.canceled) return;
      const file = result.assets[0];
      if ((file.size ?? 0) > 8 * 1024 * 1024) {
        setError(locale === 'ar' ? 'اختر صورة أو مقطعًا أو مستندًا حتى ٨ ميغابايت.' : 'Choose a file up to 8 MB.');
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
      const result = await ImagePicker.launchCameraAsync({mediaTypes:['images'],quality:0.65,allowsEditing:false});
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
  const [records, setMessages] = useState<ChatMessage[]>([]);
  const [savedResult,setSavedResult]=useState<string|null>(null);
  const dedicated=page==='short'||page==='long'||page==='genius'||page==='lesson'||page==='summary'||page==='review';
  const messages=useMemo(()=>{
    if(page==='archive')return records.filter(m=>m.quiz).reverse();
    if(!dedicated)return records.filter((m,i)=>{
      if(page==='exercise')return m.tool==='exercise';
      if(m.tool)return false;
      // Older releases stored exams without a tool. Keep them in the archive.
      if(m.quiz|| (m.role==='student'&&records[i+1]?.quiz))return false;
      return m.role!=='student'||!isQuizRequest(m.content)||!!records[i+1]?.tool;
    });
    const active=records.filter(m=>m.tool===page);
    const selected=active.findIndex(m=>m.id===savedResult);
    if(selected>=0)return active.slice(Math.max(0,selected-1),selected+1);
    const last=active[active.length-1];
    return active.slice(last?.role==='assistant'?-2:-1);
  },[records,page,dedicated,savedResult]);
  const [blocked,setBlocked]=useState(false);
  const [error, setError] = useState('');
  const { session } = useAuth();
  const studentAvatar=useAvatar();
  const historyKey = session ? 'rafeeq.chat.' + session.user.id : '';
  useEffect(()=>{
    let active=true;
    if(historyKey)void AsyncStorage.getItem(historyKey+'.low').then(v=>{if(active)setLowData(v==='on');}).catch(()=>{});
    return ()=>{active=false;};
  },[historyKey]);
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
            setMessages(parsed.filter((m):m is ChatMessage=>!!m&&typeof m.id==='string'&&['student','assistant'].includes(m.role)&&typeof m.content==='string').map(m=>({...m,sources:Array.isArray(m.sources)&&m.role==="assistant"&&m.sourcesVerified?m.sources.filter(source=>source&&typeof source.title==='string'&&typeof source.page==='number'):undefined})));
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
      void AsyncStorage.setItem(historyKey, JSON.stringify(records)).catch(() =>
        setError(languageRef.current==='ar'?'تعذر حفظ المحادثة':'Could not save chat history'),
      );
  }, [historyKey, loaded, records]);
  // Keep the deadline alive across tab changes and catch up after suspension or a cold start.
  useEffect(()=>{
    const running=records.filter(m=>m.quiz&&m.deadline&&!m.submitted);
    if(!running.length||!session||loaded!==historyKey)return;
    const check=()=>{
      const now=Date.now();
      const due=new Set(running.filter(m=>m.deadline!<=now).map(m=>m.id));
      if(!due.size)return;
      for(const exam of running){
        if(due.has(exam.id)&&Object.keys(exam.draft??{}).length>0)void awardExam(session.user.id,exam.id);
      }
      setMessages(current=>current.map(m=>{
        if(!due.has(m.id)||m.submitted||!m.quiz)return m;
        const submitted=m.draft??{};
        return {...m,submitted,gradedAt:m.deadline,expired:true,content:quizReport(m.quiz,submitted,ar)};
      }));
    };
    const next=Math.min(...running.map(m=>m.deadline!));
    const timer=setTimeout(check,Math.max(0,next-Date.now())+10);
    const resume=AppState.addEventListener('change',state=>{if(state==='active')check();});
    return ()=>{clearTimeout(timer);resume.remove();};
  },[records,session,loaded,historyKey,ar]);

  function examCard(message:ChatMessage){
    const {quiz,id}=message;
    if(!quiz)return null;
    const previous=records[records.indexOf(message)-1];
    return <View key={id} style={{gap:8}}>
      {message.topic&&<Text style={styles.heroCaption}>{message.topic}</Text>}
      {message.preparedMs!==undefined&&<Text style={styles.hubDetail}>
        {ar?'وقت التجهيز':french?'Préparation':'Preparation'} · {(message.preparedMs/1000).toFixed(1)} s
        {message.gradedAt&&message.deadline?' · '+(ar?'متوسط الإجابة':french?'Moyenne':'Average')+' '+(Math.max(0,message.gradedAt-message.deadline+quiz.length*60000)/1000/quiz.length).toFixed(1)+' s':''}
      </Text>}
      {message.sources?.map((source,i)=><Text key={i} style={styles.hubDetail}>{source.title} · {source.page}</Text>)}
      {message.general&&<Text style={{color:dark?'#FFE6B9':'#533412',textAlign}}>{ar?'يتضمن أسئلة مبنية على موضوع الدرس دون مرجع من المكتبة.':'Includes topic questions without a library reference.'}</Text>}
      <InteractiveExam topic={message.topic} target={message.target??(message.submitted?quiz.length:requestedExamCount(previous?.content??'',quiz.length))}
        generating={buildingExam===id} questions={quiz} submitted={message.submitted} locale={locale}
        deadline={message.deadline} draft={message.draft} expired={message.expired}
        onStart={()=>{
          const deadline=examDeadline(quiz.length);
          setMessages(current=>current.map(m=>m.id===id&&!m.deadline&&!m.submitted?{...m,deadline}:m));
        }}
        onAnswer={(index,answer)=>{
          const now=Date.now();
          setMessages(current=>current.map(m=>m.id===id&&m.deadline&&now<m.deadline&&!m.submitted?
            {...m,draft:{...m.draft,[index]:answer}}:m));
        }}
        onSubmit={(submitted,report)=>{
          if(!message.deadline||Date.now()>=message.deadline)return;
          if(session)void awardExam(session.user.id,id);
          setMessages(current=>current.map(m=>m.id===id&&!m.submitted?{...m,submitted,gradedAt:Date.now(),content:report}:m));
        }}/>
    </View>;
  }
  const [buildingExam,setBuildingExam]=useState<string|null>(null);
  const running=useRef<{cancelled:boolean,controllers:Set<AbortController>,cacheKey:string,studentId:string}|null>(null);
  const [returnExam,setReturnExam]=useState<{id:string,page:StudyPage,topic:string}|null>(null);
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
  const focused=useRef(true);
  const prefix=useRef('');
  const {phase,toggle,cancel,record,speak:voiceReply,start:startVoice}=useVoiceSession({ar:locale==='ar',french,token:session?.access_token,
    partial:q=>setInput((prefix.current+' '+q).trim()),
    final:q=>{const text=(prefix.current+' '+q).trim().slice(0,1100);prefix.current='';void send(text,1,false,true)},
    error:(message,denied)=>{setBlocked(denied);setError(message)}
  });
  const listening=phase!=='idle';
  const microphone=()=>{if(!listening){prefix.current=input;setError('');setBlocked(false);Keyboard.dismiss()}toggle()};
  const resetPage=useCallback(()=>{
    Keyboard.dismiss();
    setLab(null);setQuery('');setPage('hub');
    setPendingExam(null);
    setToolsOpen(false);
    setOptions(false);
    cancel();
    void Speech.stop();
  },[cancel,setLab,setQuery,setPage,setPendingExam,setToolsOpen,setOptions]);
  const back=useCallback(()=>{
    if(page==='hub'&&!lab)router.navigate('/(tabs)');
    else resetPage();
  },[lab,page,resetPage]);
  useFocusEffect(useCallback(()=>{focused.current=true;return ()=>{focused.current=false;resetPage()}},[resetPage]));
  useFocusEffect(
    useCallback(
      () => {if(Platform.OS!=='android')return;const listener=BackHandler.addEventListener('hardwareBackPress',()=>{if(Keyboard.isVisible()){Keyboard.dismiss();return true;}back();return true;});return()=>listener.remove();},
      [back],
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

  const [retryQuiz,setRetryQuiz]=useState<{key:string;question:string;groups:number;items:QuizQuestion[];id:string;general:boolean}|null>(null);
  const send = useCallback(
    async (preset?: string, groups = 1, lessonConfirmed=false,spoken=false) => {
      const file = preset === undefined||spoken ? attachment : null;
      const video=!!file?.mimeType?.startsWith('video/');
      const visual=!!file&&file.mimeType!=='application/pdf'&&!file.name.toLowerCase().endsWith('.pdf')&&Platform.OS!=='web';
      const question = (preset ?? input).trim() || (visual?(locale==='ar'?'صف ما يظهر، وإن كان سؤالًا فحلّه خطوة بخطوة.':'Describe what is visible and solve any exercise shown.'):file ? (locale === 'ar' ? 'حل السؤال في المرفق خطوة بخطوة.' : 'Solve the attached question step by step.') : '');
      if (!historyKey || loaded !== historyKey || !question || thinking || sendingRef.current){if(spoken)cancel();return}
      if(!spoken)cancel();
      if(!file&&isQuizRequest(question)&&!lessonConfirmed){
        if(spoken)cancel();
        setPendingExam({question,groups});
        setOptions(true);
        Keyboard.dismiss();
        return;
      }
      setToolsOpen(false);
      sendingRef.current=true;

      void trackUsage('teacher_request');
      const context={tool:dedicated||page==='exercise'?page:undefined,topic:[subject,unit.trim()].filter(Boolean).join(' · ')};
      const studentMessage: ChatMessage = {...context, id: makeId(), role: 'student', content: file ? question + '\n' + (video?(locale==='ar'?'لقطات من المقطع':'Video frames'):file.name) : question };
      const key=JSON.stringify([historyKey,context.tool,locale,subject,unit.trim(),question,groups,level]);
      const cacheKey=historyKey+'.partial';
      let cached=retryQuiz;
      if(!file&&isQuizRequest(question)&&!cached){
        try{cached=JSON.parse((await AsyncStorage.getItem(cacheKey))||'null');}catch{cached=null;}
      }
      const resume=!file&&cached?.key===key&&Array.isArray(cached.items)&&!records.some(m=>m.id===cached?.id)?cached:null;
      setRetryQuiz(null);
      if(!resume)setMessages((current) => [...current, studentMessage]);
      if(!dedicated)setInput('');
      setError('');
      const speak=(value:string)=>{
        if(spoken&&focused.current)voiceReply(value);
      };
      const previous=messages[messages.length-1];
      const localAnswer = !file && !isQuizRequest(question) && await within(accountReply(question,locale==='ar',session?.user,previous?.role==='assistant'?previous.content:'').catch(()=>null),4000,null);
      if (localAnswer) {
        speak(localAnswer);
        setMessages((current) => [
          ...current,
          { ...context,id: makeId(), role: 'assistant', content: localAnswer },
        ]);
        sendingRef.current=false;
        requestAnimationFrame(() => threadRef.current?.scrollToEnd({ animated: true }));
        return;
      }
      setThinking(true);
      Keyboard.dismiss();
      requestAnimationFrame(() => threadRef.current?.scrollToEnd({ animated: true }));

      const contextual=file||isQuizRequest(question)?question:await within(resumeStudy(question,session?.user.id).catch(()=>question),2500,question);
      const interactive=!file && isQuizRequest(question);
      const count = file ? 0 : requestedExamCount(question, groups > 1 ? groups * 3 : interactive?3:0);
      let general=resume?.general??false;
      const quizQuestions:QuizQuestion[]=[...(resume?.items??[])];const pastQuestions=records.flatMap(m=>m.quiz??[]).slice(-100);
      const longExam = count > 5;
      const pairs: ExamPair[] = [];
      const collectedSources: Source[] = [];
      const examId = resume?.id??makeId();
      const began=Date.now();
      const offset=Math.floor(Math.random()*4);
      const attemptId=makeId();
      const job={cancelled:false,controllers:new Set<AbortController>(),cacheKey,studentId:resume?messages.find(m=>m.role==='student')?.id??'':studentMessage.id};
      if(interactive){
        running.current=job;
        setReturnExam({id:examId,page,topic:context.topic});
        setBuildingExam(examId);
        setExamProgress(quizQuestions.length+' / '+count);
      }
      const attempts = interactive?Math.ceil(count/QUIZ_BATCH_SIZE)+(longExam?4:2):longExam ? Math.min(30, Math.ceil(count / 3) + 4) : 1;
      let lastBatchError:unknown=null;
      // Bound the complete request, not just each individual fetch.
      const examDeadline=Date.now()+(interactive?Math.min(150_000,Math.max(90_000,Math.ceil(count/QUIZ_BATCH_SIZE)*75_000+60_000)):longExam?240_000:REQUEST_TIMEOUT_MS);
      try {
        const loadBatch=async(group:number,wanted:number)=>{
          if(job.cancelled)throw Error("Cancelled");
          const remaining=examDeadline-Date.now();
          if(remaining<=0)throw Object.assign(new Error('Exam request timed out'),{name:'AbortError'});
          const controller = new AbortController();
          if(interactive)job.controllers.add(controller);
          const timeout = setTimeout(() => controller.abort(), Math.min(remaining,interactive?QUIZ_BATCH_TIMEOUT_MS:file?REQUEST_TIMEOUT_MS:40_000));
          try {
            const rawPrompt=interactive?(locale==='ar'?'طلب الطالب: ':'Student request: ')+question.slice(0,450).replace(/[0-9٠-٩]+(?=\s*[- ]?\s*(?:سؤال|أسئلة|اسئلة|questions?))/giu,String(wanted))+(locale==='ar'?'\nأنشئ '+wanted+' أسئلة جديدة متنوعة، أربعة خيارات لكل سؤال وإجابة صحيحة واحدة، وشرح بجملة واحدة.':'\nGenerate '+wanted+' distinct questions, four choices each, one correct answer and one-sentence explanation.'):longExam?examBatchPrompt(question,wanted,pairs.length+1,pairs,locale):contextual;
            const lessonInstruction=locale==='ar'?'اختبر الطالب حصراً في هذا الدرس: ':'Test only this lesson: ';
            const prompt=interactive?lessonInstruction+unit.trim()+'\n'+rawPrompt+'\n'+quizFocus(group,ar,true):teacherPrompt(rawPrompt,locale,longExam||count>0||/امتحان|اختبار|أسئلة|اسئلة|exam|quiz|questions/i.test(question));
            if(interactive||longExam) setExamProgress((interactive?quizQuestions.length:pairs.length) + ' / ' + count);
            let form: FormData | undefined;
            const frames=visual&&file?await visionFrames(file.uri,video):null;
            if (file&&!visual) {
              form = new FormData();
              if (Platform.OS === 'web' && file.file) form.append('file', file.file, file.name);
              else form.append('file', { uri: file.uri, name: file.name, type: file.mimeType || 'application/octet-stream' } as unknown as Blob);
              form.append('message', question);
              form.append('locale', locale);
              form.append('subject', subject);
              form.append('unit', unit.trim());
            }
            const response = await fetch(`${TEACHER_API_URL}/${visual?'vision':file ? 'chat-attachment' : 'chat'}`, {
              method: 'POST',
              headers: {
                ...(form ? {} : {'content-type': 'application/json'}),
                Authorization: 'Bearer ' + (session?.access_token ?? ''),
              },
              body: form ?? JSON.stringify({ frames,spoken,message: (french?'Réponds uniquement en français. ':'')+(visual?question:prompt), subject, unit: unit.trim(), history: !interactive&&contextual===question&&isFollowUp(question)&&!previous?.quiz?history:[], locale, ...(interactive?{examCount:wanted,difficulty:level,allowTopicQuiz:!/(?:كتاب|منهج|المقرر|صفحة|مكتبة|book|page|curriculum)/iu.test(question+' '+unit),quizFormat:'json',examNonce:attemptId+'-'+group,avoidQuestions:[...pastQuestions,...quizQuestions].slice(-40).map(q=>q.prompt)}:{}) }),
              signal: controller.signal,
            });
            const body: unknown = await response.json().catch(() => ({}));
            if(job.cancelled)throw Error("Cancelled");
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
              throw Object.assign(new Error(apiError || 'Teacher response is unavailable.'),{status:response.status,cause:(body as {cause?:string} | null)?.cause});
            if (file) setAttachment(null);
            const rawSources =
              body &&
              typeof body === 'object' &&
              Array.isArray((body as { sources?: unknown }).sources)
                ? (body as { sources: unknown[] }).sources
                : [];
            const sources: Source[] = (file?[]:rawSources).flatMap((value) =>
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
            if(interactive){const fresh=freshQuizQuestions([...pastQuestions,...quizQuestions],parseQuiz(answer),wanted);for(const q of fresh)quizQuestions.push(rotateChoices(q,(offset+quizQuestions.length)%4));
              if(!fresh.length)lastBatchError=Object.assign(Error('Invalid quiz'),{status:502});
              if(fresh.length){
                general=general||!sources.length||(body as {basis?:string}).basis==='topic';
                void AsyncStorage.setItem(cacheKey,JSON.stringify({key,question,groups,items:quizQuestions,id:examId,general})).catch(()=>{});
                if((body as {basis?:string}).basis==='book')collectedSources.push(...sources.filter(s=>s.page>0&&s.title.trim()));
              }
              setExamProgress(quizQuestions.length+' / '+count);} else if(longExam) {
              const fresh=uniquePairs(pairs, examPairs(answer)).slice(0,wanted);
              pairs.push(...fresh);
              collectedSources.push(...sources);
              if(pairs.length) {
                const item:ChatMessage={...context,id:examId,role:'assistant',content:formatExam(pairs,locale),sourcesVerified:true,sources:[...new Map(collectedSources.map(source=>[source.title+':'+source.page,source])).values()]};
                setMessages(current=>current.some(m=>m.id===examId)?current.map(m=>m.id===examId?item:m):[...current,item]);
              }
              setExamProgress(pairs.length+' / '+count);
              if (!fresh.length && group >= Math.ceil(count/3)+1) return false;
            } else {
              if(!file)void rememberStudy(session?.user.id,question,subject);
              speak(answer);
              setMessages((current) => [...current,{ ...context,id: makeId(), role: 'assistant', content: answer, sourcesVerified:true,sources }]);
            }
          } catch(batchError) {
            if(job.cancelled)throw batchError;
            const status=(batchError as {status?:number}|null)?.status;
            if(!interactive||(status===503&&group>=1&&!quizQuestions.length)||(status!==undefined&&status>=400&&status<500&&status!==408))throw batchError;
            lastBatchError=batchError;
            // Retain previous batches and try the remaining questions with a fresh nonce.
          } finally {
            job.controllers.delete(controller);
            clearTimeout(timeout);
          }
        };
        if(interactive){
          await runQuizBatches(count,()=>quizQuestions.length,attempts,async(group,wanted)=>{await loadBatch(group,wanted);},lowData?1:2);
          if(job.cancelled)return;
          if(quizQuestions.length!==count)throw lastBatchError??Error('Incomplete validated quiz');
          void rememberStudy(session?.user.id,question,[subject,unit].filter(Boolean).join(" · "));
          const item:ChatMessage={...context,id:examId,role:'assistant',general,preparedMs:Date.now()-began,sourcesVerified:true,sources:[...new Map(collectedSources.map(s=>[s.title+':'+s.page,s])).values()],target:count,quiz:quizQuestions,content:locale==='ar'?'امتحان تفاعلي':'Interactive exam'};
          void AsyncStorage.removeItem(cacheKey).catch(()=>{});
          setMessages(current=>[...current,item]);
        }else{
          for(let group=0;group<attempts&&(!longExam||pairs.length<count);group++){
            if(await loadBatch(group,Math.min(3,count-pairs.length))===false)break;
          }
        }
        if(!interactive&&longExam && pairs.length<count) setError(locale==='ar'?'اكتمل '+pairs.length+' من '+count+' سؤالًا فقط. اطلب متابعة الأسئلة المتبقية.':'Only '+pairs.length+' of '+count+' questions were completed. Ask to continue.');
      } catch (requestError) {
        if(job.cancelled)return;
        if(spoken)cancel();
        if (file) {
          setInput(question);
          setMessages(current => current.filter(item => item.id !== studentMessage.id));
          const status=(requestError as {status?:number})?.status;
          if(status===413||status===415)setError(locale==='ar'?'جرّب صورة أصغر أو مقطعًا قصيرًا أو ملف PDF حتى ٨ ميغابايت.':'Try a smaller photo, short clip or PDF up to 8 MB.');
          else if(status===401)setError(locale==='ar'?'سجّل الدخول من جديد لإرسال المرفق.':'Sign in again to send an attachment.');
          else if(status===429)setError(locale==='ar'?'اكتمل حد الطلبات المؤقت، حاول لاحقًا.':'Temporary request limit reached.');
          else if(!status&&visual&&requestError instanceof Error&&/video|image conversion/i.test(requestError.message))setError(locale==='ar'?'تعذّرت قراءة الملف. أرسل صورة أو لقطة واضحة من المقطع.':'Unable to read the file. Try a photo or screenshot.');
          else if(status===503||!status)setError(locale==='ar'?'تعذر الاتصال بخدمة تحليل المرفقات. المرفق موجود، أعد الإرسال.':'Attachment service unavailable. Tap send to retry.');
          else setError(locale === 'ar' ? 'تعذر حل المرفق. جرّب صورة واضحة أو ملف PDF نصيًا قصيرًا ثم أعد الإرسال.' : 'Could not read the attachment. Try a clear image or short text PDF and resend.');
          return;
        }
        void trackUsage('teacher_error');
        reportFailure(interactive?'teacher.exam':'teacher.answer');
        if(interactive)setRetryQuiz({key,question,groups,items:[...quizQuestions],id:examId,general});
        if(!interactive&&!pairs.length&&!dedicated){
          setMessages(current=>current.filter(m=>m.id!==studentMessage.id));
          setInput(value=>value||question);
        }

        setError((interactive&&quizQuestions.length<count?(locale==='ar'?'لم يكتمل الامتحان ('+quizQuestions.length+' من '+count+'). أعد المحاولة. ':'Exam incomplete ('+quizQuestions.length+' of '+count+'). Please retry. '):'')+(longExam && pairs.length ? (locale==='ar'?'اكتمل '+pairs.length+' من '+count+' سؤالًا. ':'Completed '+pairs.length+' of '+count+'. ') : '')+friendlyConnectionError(requestError, locale));
      } finally {
        if(running.current===job)running.current=null;
        sendingRef.current=false;
        setBuildingExam(null);
        setExamProgress('');
        setThinking(false);
        requestAnimationFrame(() => threadRef.current?.scrollToEnd({ animated: true }));
      }
    },
    [level,records,page,dedicated,ar,french,lowData,retryQuiz,attachment, historyKey, loaded, history, messages, input, locale, subject, thinking, unit, session,cancel,voiceReply],
  );

  const exportAnswer = useCallback(async () => {
    const answer = [...messages].reverse().find((message) => message.role === 'assistant'&&!message.quiz);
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
    const html = `<!doctype html><html dir="${direction}" lang="${locale}"><meta charset="utf-8"/><style>body{font-family:Arial,sans-serif;color:#45321D;line-height:1.8;padding:28px}h1{color:#7C6346;font-size:24px}article{white-space:pre-wrap;font-size:16px}.sources{border-top:1px solid #F0DBC3;margin-top:24px;padding-top:14px;color:#7C6346}</style><h1>Rafeeq, ${locale === 'ar' ? 'معلمك' : 'Your tutor'}</h1><article>${escapeHtml(answer.content)}</article>${sourceLines ? `<section class="sources"><strong>${locale === 'ar' ? 'المراجع من المكتبة' : 'Library references'}</strong><br/>${sourceLines}</section>` : ''}</html>`;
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

  const [setup,setSetup]=useState(false);
  const choose=useCallback((tool:StudyTool)=>{
    if(running.current)return;
    setReturnExam(null);setError('');setRetryQuiz(null);setInput('');setAttachment(null);setBlocked(false);
    setSavedResult(null);
    setPage(tool);setLab(null);setPendingExam(null);
    const needsLesson=tool!=='archive'&&tool!=='chat'&&tool!=='exercise';
    setSetup(needsLesson);
    setOptions(needsLesson);
    if(tool==='short'||tool==='long'||tool==='genius'){
      setPendingExam({question:examPrompts[tool][locale],groups:tool==='long'?5:1});
    }
    if(!needsLesson&&tool!=='archive')requestAnimationFrame(()=>threadRef.current?.scrollToEnd({animated:false}));
  },[locale,setLab,setPendingExam,setPage,setOptions,setSetup,setError,setSavedResult,setRetryQuiz,setInput,setAttachment,setBlocked]);
  useFocusEffect(useCallback(()=>{
    const {tool,q='',nonce}=params;
    if(!tool||!nonce||routed.current===nonce)return;
    routed.current=nonce;
    if(tool==='daily'){router.push('/daily');return;}
    if(Object.hasOwn(labTitles,tool)){setQuery(q);setLab(tool as Lab);return;}
    const target=tool==='voice'?'chat':tool;
    if(!Object.hasOwn(studyTools,target))return;
    choose(target as StudyTool);
    if(tool==='voice')void startVoice();
    const shared=takeQuestion(session?.user.id??'',nonce);if(shared){setInput(shared.q);setAttachment(shared.photo??null)}else if(target==='chat'||target==='exercise')setInput(q);
    else if(q)setUnit(q.slice(0,120));
  },[params,choose,startVoice,setInput,setUnit,setLab,setQuery,setAttachment,session?.user.id]));
  if(lab)return <StudyLab tool={lab} user={session?.user.id??''} token={session?.access_token??''}
    records={records} query={query} back={back} create={()=>choose('short')}/>;
  const lessonAction=setup&&(page==='lesson'||page==='summary'||page==='review')?page:null;
  const openExam=()=>{
    if(!returnExam)return;
    setPage(returnExam.page);setLab(null);setSetup(false);setOptions(false);
    setPendingExam(null);setSavedResult(returnExam.id);
  };
  const cancelExam=()=>{
    const job=running.current;
    if(!job||job.cancelled)return;
    job.cancelled=true;
    for(const controller of job.controllers)controller.abort();
    void AsyncStorage.removeItem(job.cacheKey).catch(()=>{});
    setMessages(current=>current.filter(m=>m.id!==job.studentId));
    setRetryQuiz(null);setError('');setReturnExam(null);setSavedResult(null);resetPage();
  };
  const cancelButton=buildingExam?<Pressable accessibilityRole="button" accessibilityLabel={ar?'إلغاء تحضير الامتحان':french?'Annuler la préparation':'Cancel exam preparation'} onPress={cancelExam}
    style={{alignItems:'center',justifyContent:'center',width:46,height:46,borderRadius:23,backgroundColor:dark?'#492f28':'#fff5e9',borderWidth:1,borderColor:'#bc9565'}}>
    <Text style={{color:dark?'#ffe6cf':'#763b22',fontSize:26}}>×</Text>
  </Pressable>:null;
  const canConfirm=!(pendingExam||lessonAction)||(!!unit.trim()&&!thinking&&!!loaded&&loaded===historyKey);
  if(page==='hub'){
    const iconHeight=Math.min(60,Math.max(46,windowHeight*.12-54));
    return <AppSurface>
      <View style={[styles.page,{paddingHorizontal:16}]}>
        <TitleBar title={t('teacher')} onBack={back}/>
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={[styles.hub,windowHeight<800&&{gap:6,paddingVertical:2}]}>
          {returnExam&&<View style={{flexDirection:'row',direction,gap:8,alignItems:'center'}}>
            <GlassPressable accessibilityRole="button" style={styles.chatLink} onPress={openExam}>
              {buildingExam&&<ActivityIndicator color={palette.blue}/>}
              <View style={{flex:1}}>
                <Text style={styles.quickText}>{buildingExam?(ar?'متابعة التحضير':french?'Préparation':'View progress')+' · '+examProgress:retryQuiz?(ar?'استكمال الامتحان':french?'Reprendre':'Resume exam'):(ar?'فتح الامتحان':french?'Voir l’examen':'Open exam')}</Text>
                <Text numberOfLines={1} style={styles.hubDetail}>{returnExam.topic}</Text>
              </View>
            </GlassPressable>
            {cancelButton}
          </View>}
          <View style={styles.teacherHero}>
            <PearlBot size={Math.max(86,Math.min(176,windowHeight*.41-225))} mood={thinking?'thinking':'happy'}/>
            <Text style={styles.heroCaption}>{ar?'شو حابّ ندرس اليوم؟':(french?'Que veux-tu étudier ?':'What shall we study today?')}</Text>
          </View>
          <View style={[styles.quick,{direction}]}>
            {(['lesson','exercise','short','long','summary','review'] as const).map(tool=>
              <GlassPressable key={tool} accessibilityRole="button" disabled={thinking} onPress={()=>choose(tool)} style={[styles.hubTile,thinking&&styles.disabled]}>
                <Image source={studyTools[tool].icon} style={{height:iconHeight,width:'78%',resizeMode:'contain',transform:[{scale:1.16}]}}/>
                <Text style={styles.quickText}>{studyTools[tool][ui]}</Text>
                {(tool==='short'||tool==='long')&&<Text style={styles.hubDetail}>
                  {tool==='long'?(ar?'١٥ سؤالًا · متقدّم جدًا':french?'15 questions · Expert':'15 questions · Expert'):(ar?'٣ أسئلة':'3 questions')}
                </Text>}
              </GlassPressable>
            )}
          </View>
          <GlassPressable accessibilityRole="button" style={[styles.chatLink,{flex:0,minHeight:48}]} onPress={()=>choose('archive')}>
            <Image source={tutorIcons.archive} style={{width:48,height:40,resizeMode:'contain'}}/>
            <Text style={styles.quickText}>{studyTools.archive[ui]}</Text>
            <Text style={styles.heroCaption}>{ar?'‹':'›'}</Text>
          </GlassPressable>
          <View style={{flexDirection:'row',gap:10,alignItems:'center',direction}}>
            <GlassPressable accessibilityRole="button" style={styles.chatLink} onPress={()=>choose('chat')}>
              <PearlBot size={46}/>
              <Text style={styles.quickText}>{studyTools.chat[ui]}</Text>
              <Text style={styles.heroCaption}>{ar?'‹':'›'}</Text>
            </GlassPressable>
            <GlassPressable accessibilityRole="button" accessibilityLabel={ar?'الميكروفون':'Microphone'} disabled={thinking}
              style={{width:58,height:58,borderRadius:29,alignItems:'center',justifyContent:'center'}}
              onPress={()=>{choose('chat');microphone();}}>
              <Image source={artwork.mic} style={{width:26,height:26,resizeMode:'contain',tintColor:dark?'white':palette.ink}}/>
            </GlassPressable>
          </View>
          <GlassPressable accessibilityRole="switch" accessibilityState={{checked:lowData}} style={[styles.chatLink,{minHeight:44,flex:0}]} onPress={()=>{
            setLowData(!lowData);
            void AsyncStorage.setItem(historyKey+'.low',lowData?'off':'on').catch(()=>{});
          }}>
            <Text style={styles.quickText}>{lowData?'✓ ':'○ '}{ar?'إنترنت ضعيف · طلب واحد في كل مرة':french?'Connexion lente · une requête':'Slow network · one request at a time'}</Text>
          </GlassPressable>
          <View style={[styles.quick,{direction}]}>
            {(['daily','genius',...Object.keys(labTitles)] as ('daily'|'genius'|Lab)[]).map(item=>
              <GlassPressable key={item} style={styles.hubTile} accessibilityRole="button" onPress={()=>{
                if(item==='daily')router.push('/daily');
                else if(item==='genius')choose(item);
                else{setQuery('');setLab(item);}
              }}>
                <Image source={tutorIcons[item]} style={{width:62,height:51,resizeMode:'contain',transform:[{scale:1.15}]}}/>
                <Text style={[styles.quickText,{textAlign:'center'}]}>{item==='daily'?(ar?'سؤال اليوم':french?'Question du jour':'Daily question'):item==='genius'?(french?'Olympiades':studyTools.genius[ui]):labTitles[item][french?2:ar?0:1]}</Text>
              </GlassPressable>)}
          </View>
        </ScrollView>
      </View>
    </AppSurface>;
  }
  if(page==='archive')return <AppSurface><View style={styles.page}>
    <TitleBar title={studyTools.archive[ui]} onBack={back}/>
    <ScrollView contentContainerStyle={styles.thread}>
      {!messages.length&&<Text style={styles.heroCaption}>{ar?'لا توجد امتحانات سابقة بعد.':(french?'Aucun examen.':'No exams yet.')}</Text>}
      {messages.map(examCard)}
    </ScrollView>
  </View></AppSurface>;

  if(dedicated&&!setup){
    const request=messages.find(m=>m.role==='student');
    const answer=messages.find(m=>m.role==='assistant');
    const exam=page==='short'||page==='long'||page==='genius';
    return <AppSurface><View style={styles.page}>
      <TitleBar title={exam?(ar?'امتحان الدرس':(french?'Examen de la leçon':'Lesson exam')):studyTools[page][ui]} onBack={back}/>
      <ScrollView contentContainerStyle={styles.thread}>
        <View style={styles.teacherHero}>
          <Image source={studyTools[page].icon} style={styles.heroRobot}/>
          {(!answer?.quiz)&&<Text style={styles.heroCaption}>{request?.topic||unit}</Text>}
          {exam&&<Text style={styles.hubDetail}>{request?.content}</Text>}
        </View>
        {thinking&&<GlassPanel style={styles.context}>
          {cancelButton}
          <ActivityIndicator color={palette.blue}/>
          <Text style={styles.heroCaption}>{examProgress?(ar?'أسئلة جاهزة: ':(french?'Questions prêtes : ':'Questions ready: '))+examProgress.replace(' / ',ar?' من ':' of '):(ar?'جارٍ التحضير…':(french?'Préparation…':'Preparing…'))}</Text>
        </GlassPanel>}
        {answer?.quiz?examCard(answer):answer&&<GlassPanel style={styles.context}>
          <Text selectable style={[styles.messageText,{textAlign}]}>{answer.content}</Text>
          {answer.sources?.map((source,i)=><Text key={i} style={[styles.source,{textAlign}]}>{source.title} · {source.page}</Text>)}
          <GlassPressable accessibilityRole="button" onPress={()=>void Speech.stop().then(()=>Speech.speak(answer.content,{language:locale}))} style={styles.subjectButton}>
            <Text style={styles.quickText}>{ar?'استمع للشرح':(french?'Écouter':'Listen')}</Text>
          </GlassPressable>
        </GlassPanel>}
        {error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {error&&retryQuiz&&!thinking&&<Pressable accessibilityRole="button" style={styles.subjectConfirm} onPress={()=>void send(retryQuiz.question,retryQuiz.groups,true)}>
          <Text style={styles.title}>{ar?'إعادة المحاولة':(french?'Réessayer':'Retry')}</Text>
        </Pressable>}
        {!thinking&&<GlassPressable accessibilityRole="button" onPress={()=>choose(page)} style={styles.subjectButton}>
          <Text style={styles.quickText}>{exam?(ar?'امتحان جديد':(french?'Nouvel examen':'New exam')):(ar?'اختيار درس آخر':(french?'Changer de leçon':'Choose another lesson'))}</Text>
        </GlassPressable>}
        {answer&&!answer.quiz&&<GlassPressable accessibilityRole="button" style={styles.subjectButton} onPress={()=>void exportAnswer()}><Text style={styles.quickText}>PDF</Text></GlassPressable>}
        {toolsOpen&&<View style={styles.quick}>{(['lesson','exercise','short','long','summary','review'] as const).map(tool=>
          <GlassPressable key={tool} accessibilityRole="button" style={styles.hubTile} onPress={()=>{setToolsOpen(false);choose(tool);}}>
            <Text style={styles.quickText}>{studyTools[tool][ui]}</Text>
          </GlassPressable>)}</View>}
        {!thinking&&<Pressable accessibilityRole="button" style={styles.toolToggle} onPress={()=>setToolsOpen(open=>!open)}><Text style={styles.quickText}>{ar?(toolsOpen?'إخفاء أدوات الدراسة':'أدوات الدراسة'):(toolsOpen?(french?'Masquer les outils':'Hide study tools'):(french?'Outils':'Study tools'))}</Text></Pressable>}
      </ScrollView>
    </View></AppSurface>;
  }
  return (
    <AppSurface>
      <View ref={rootRef} collapsable={false} onLayout={measureKeyboard} style={styles.flex}>
        <View style={[styles.page,{paddingBottom:keyboardOverlap+3}]}>
          <TitleBar title={studyTools[page][ui]} onBack={back} />
          {setup&&!keyboardOpen&&<View style={styles.teacherHero}>
            <Image source={studyTools[page].icon} style={[styles.heroRobot,{height:Math.min(130,windowHeight*.14)}]}/>
            <Text style={styles.heroCaption}>{page==='long'?(ar?'١٥ سؤالًا · مستوى صعب':'15 questions · Expert'):page==='short'?(ar?'٣ أسئلة':'3 questions'):(ar?'اختر درسًا':(french?'Choisir une leçon':'Choose a lesson'))}</Text>
          </View>}
          {!setup&&page==='exercise'&&!keyboardOpen&&<Text style={styles.hubDetail}>
            {ar?'اكتب السؤال أو صوّره أو أرفق ملفًا لنحلّه خطوة بخطوة.':'Type your question, take a photo or attach a file for a step-by-step solution.'}
          </Text>}
          {!setup&&<>
          {!keyboardOpen&&<View style={styles.subjectToolbar}><Pressable accessibilityRole="button" onPress={()=>setOptions(!options)} style={styles.subjectButton}><Material radius={19}/><Text numberOfLines={1} style={styles.subjectToolbarText}>{subject||(locale==='ar'?'اختر المادة ▾':(french?'Choisir la matière ▾':'Choose subject ▾'))}</Text></Pressable><Pressable accessibilityRole="button" accessibilityLabel="PDF" disabled={!messages.some(m=>m.role==='assistant'&&!m.quiz)} onPress={()=>void exportAnswer()} style={[styles.subjectButton,{flex:0,minWidth:56},!messages.some(m=>m.role==='assistant')&&styles.disabled]}><Material radius={19}/><Text style={styles.subjectToolbarText}>PDF</Text></Pressable></View>}
          </>}
          {options && (
            <ScrollView style={{flexShrink:1,flexGrow:0}} keyboardShouldPersistTaps="handled">
            <GlassPanel style={styles.context}>
              <Text style={[styles.contextLabel, { textAlign }]}>
                {locale === 'ar' ? 'المادة' : (french?'Matière':'Subject')}
              </Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                style={{ direction: direction === 'rtl' ? 'rtl' : 'ltr' }}
                contentContainerStyle={styles.subjects}
              >
                <SubjectChip
                  label={locale === 'ar' ? 'أي مادة' : (french?'Toute matière':'Any subject')}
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
                accessibilityLabel={locale === 'ar' ? 'اسم الدرس' : (french?'Titre de la leçon':'Lesson title')}
                value={unit}
                onChangeText={setUnit}
                placeholder={
                  locale === 'ar' ? 'اسم الدرس، مثل قوانين الحركة' : (french?'Titre de la leçon':'Lesson title, e.g. Laws of motion')
                }
                placeholderTextColor={dark?'#F0DBC3':palette.muted}
                style={[styles.unit, { textAlign }]}
              />
              {pendingExam&&<View style={{gap:6}}>
                <Text style={{textAlign,color:dark?'white':palette.ink}}>{ar?'مستوى الامتحان':french?'Difficulté':'Difficulty'}</Text>
                <View style={{flexDirection:ar?'row-reverse':'row',flexWrap:'wrap',gap:5}}>
                {(ar?['متوسط','صعب','صعب جدًا','المتفوقين','الأولمبياد','متنوع']:french?['Moyen','Difficile','Très difficile','Avancé','Olympiades','Mixte']:['Medium','Hard','Very hard','Advanced','Olympiad','Mixed']).map((label,i)=>
                 <Pressable key={label} accessibilityRole="radio" accessibilityState={{checked:i===level}} onPress={()=>setLevel(i)} style={{paddingHorizontal:12,minHeight:44,justifyContent:'center',borderRadius:22,borderColor:'#BD985E',borderWidth:1,backgroundColor:i===level?'#855924':'transparent'}}>
                 <Text style={{color:i===level||dark?'white':palette.ink}}>{label}</Text></Pressable>)}
                </View></View>}
              {pendingExam&&<Text style={{color:dark?'white':palette.ink}}>{locale==='ar'?'حدّد الدرس الذي تريد أن تختبر نفسك فيه.':(french?'Choisis la leçon à réviser.':'Choose the lesson for your exam.')}</Text>}
              <Pressable accessibilityRole="button" disabled={!canConfirm} onPress={()=>{
                setOptions(false);
                setSetup(false);
                Keyboard.dismiss();
                if(lessonAction)void send(lessonPrompts[lessonAction][locale]);
                if(pendingExam&&unit.trim()){
                  setPendingExam(null);
                  void send(pendingExam.question,pendingExam.groups,true);
                }
              }} style={[styles.subjectConfirm,!canConfirm?styles.disabled:null]}><Material dark radius={18}/><Text style={{color:'white',fontWeight:'800'}}>{pendingExam?(locale==='ar'?'أنشئ امتحان الدرس':(french?'Créer un examen':'Generate lesson exam')):lessonAction?studyTools[lessonAction][ui]:(ar?'تم':'OK')}</Text></Pressable>
              {pendingExam&&<Pressable accessibilityRole="button" onPress={()=>{if(setup)resetPage();else{setPendingExam(null);setOptions(false);}}}><Text style={{color:dark?'white':palette.ink}}>{locale==='ar'?'إلغاء':(french?'Annuler':'Cancel')}</Text></Pressable>}
            </GlassPanel>
            {lessonAction&&records.some(m=>m.tool===page&&m.role==='assistant')&&
              <View style={styles.thread}>
                <Text style={styles.heroCaption}>{ar?'الدروس المحفوظة':(french?'Leçons enregistrées':'Saved lessons')}</Text>
                {records.filter(m=>m.tool===page&&m.role==='assistant').reverse().map(item=>
                  <GlassPressable key={item.id} accessibilityRole="button" style={styles.context}
                    onPress={()=>{Keyboard.dismiss();setError('');setOptions(false);setSavedResult(item.id);setSetup(false);}}>
                    <Text style={[styles.quickText,{textAlign}]}>{item.topic}</Text>
                    <Text numberOfLines={2} style={[styles.messageText,{textAlign}]}>{item.content}</Text>
                  </GlassPressable>
                )}
              </View>}
            {setup&&error?<Text style={styles.error}>{error}</Text>:null}
            </ScrollView>
          )}
          {!setup&&<>
          <View style={styles.chat}>
            <ScrollView
              style={styles.threadScroll}
              ref={threadRef}
              contentContainerStyle={styles.thread}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
            >
            {!messages.length&&!keyboardOpen&&!thinking&&!listening&&<View style={{alignItems:'center',gap:7,paddingVertical:12}}>
              <PearlBot size={82}/>
              <Text style={{textAlign:'center',fontSize:17,fontWeight:'800',color:dark?'#FFEAC8':'#512F12'}}>{ar?(page==='exercise'?'ابعث سؤالك ونحلّه سوا':'أهلًا، شو حاب تسأل؟'):french?'Que veux-tu savoir ?':'What would you like to ask?'}</Text>
              <Text style={{textAlign:'center',color:dark?'#EBD5BA':'#684524'}}>{ar?'اضغط المايك للحكي أو اضغط مطوّلًا للتسجيل':french?'Micro pour parler, appui long pour enregistrer':'Tap the mic to talk or hold it to record'}</Text>
            </View>}
            {!keyboardOpen&&!thinking&&!pendingExam&&((page==='chat'&&!messages.length)||toolsOpen) && <View style={styles.quick}>
              {(['lesson','exercise','summary','review','short','long'] as const).map((tool,index)=>
                <QuickButton key={tool} iconIndex={index} label={studyTools[tool][ui]}
                  onPress={()=>{cancel();setToolsOpen(false);choose(tool);}}/>
              )}
            </View>}
              {messages.map(message => message.quiz?examCard(message): (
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
                  {cancelButton}
                  <PearlBot size={36} mood="thinking"/>
                  <ActivityIndicator color={palette.blue} />
                  <Text style={[styles.thinkingText, { textAlign }]}>
                    {examProgress
                      ? (locale==='ar'?'أسئلة جاهزة: ':(french?'Questions prêtes : ':'Questions ready: '))+examProgress.replace(' / ',locale==='ar'?' من ':' of ')
                      : locale==='ar'?'المعلّم يكتب…':(french?'Le professeur écrit…':'Your teacher is writing…')}
                  </Text>
                </View>
              )}
              {error&&retryQuiz&& !thinking ? <Pressable accessibilityRole="button" style={styles.subjectConfirm} onPress={()=>{const retry=retryQuiz;if(retry)void send(retry.question,retry.groups,true)}}><Text style={{color:'white',fontWeight:'800'}}>{locale==='ar'?'إعادة المحاولة':(french?'Réessayer':'Retry')}</Text></Pressable>:null}
              {error ? (
                <Text accessibilityRole="alert" style={[styles.error, { textAlign }]}>
                  {error}
                </Text>
              ) : null}
            </ScrollView>
            {!keyboardOpen&&!!messages.length&&!thinking&&!pendingExam&&<Pressable accessibilityRole="button" accessibilityState={{expanded:toolsOpen}} onPress={()=>setToolsOpen(open=>!open)} style={styles.toolToggle}><Text style={styles.quickText}>{locale==='ar'?(toolsOpen?'إخفاء أدوات الدراسة':'أدوات الدراسة'):(toolsOpen?(french?'Masquer les outils':'Hide study tools'):(french?'Outils':'Study tools'))}</Text></Pressable>}

          </View>
            {listening&&<Pressable accessibilityRole="button" onPress={microphone} style={{alignItems:'center',padding:8,marginBottom:4,backgroundColor:dark?'#593D24':'#F9E2BD',borderRadius:21}}>
              <Text accessibilityLiveRegion="polite" style={{textAlign:'center',fontWeight:'800',color:dark?'#FFF4DC':'#563514'}}>{phase==='recording'?(ar?'جارٍ التسجيل · اضغط لإرسال الصوت':'Recording · tap to send'):phase==='listening'?(ar?'سامعك · اضغط عند الانتهاء':'Listening · tap when done'):phase==='starting'?(ar?'بفتح المايك…':'Starting…'):phase==='processing'?(ar?'بفهم سؤالك…':'Processing…'):(ar?'اضغط للمقاطعة':'Tap to interrupt')}</Text>
            </Pressable>}
            {blocked&&<Pressable accessibilityRole="button" onPress={()=>void Linking.openSettings()}><Text style={{textAlign:'center',color:dark?'#EACCAA':'#895821',padding:10}}>{ar?'فتح إعدادات رفيق':'Open Rafeeq settings'}</Text></Pressable>}
            {attachment && <Pressable disabled={thinking} accessibilityRole="button" onPress={() => setAttachment(null)} style={{padding:8}}>
              {attachment.mimeType?.startsWith('image/') && <Image source={{uri:attachment.uri}} style={{width:44,height:44,borderRadius:10}}/>}<Text numberOfLines={1} style={{color:dark?'#F2DFC9':palette.ink}}>{attachment.name} · {locale==='ar'?'إزالة':'Remove'}</Text>
            </Pressable>}
            <View style={styles.composer} testID="teacher-composer-bar"><Material radius={26}/>
              <Pressable disabled={thinking} accessibilityRole="button" accessibilityLabel={locale==='ar'?'اختيار صورة أو مقطع أو PDF':'Choose image, clip or PDF'} onPress={() => void pickAttachment()} style={styles.micButton}>
                <Image source={artwork.pdf} tintColor={dark?'#FFFFFF':'#483118'} style={{width:24,height:24,resizeMode:'contain'}}/>
              </Pressable>
              <Pressable disabled={thinking} accessibilityRole="button" accessibilityLabel={locale==='ar'?'تصوير سؤال بالكاميرا':'Capture a question with the camera'} onPress={() => void captureQuestion()} style={styles.micButton}>
                <Image source={artwork.camera} tintColor={dark?'#FFFFFF':'#483118'} style={{width:24,height:24,resizeMode:'contain'}}/>
              </Pressable>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={locale==='ar'?'الميكروفون':'Microphone'}
                disabled={thinking&&!listening} onPress={microphone}
                onLongPress={()=>{if(!thinking){prefix.current=input;setError('');Keyboard.dismiss();record()}}}
                style={[styles.micButton,listening&&{backgroundColor:'#B57932',borderColor:'#FFDA87',borderWidth:2}]}
              ><Material radius={22}/>
                {listening?<Text style={styles.micText}>■</Text>:<Image source={require('../../assets/crystal/mic.png')} style={{tintColor:dark?'white':'#493218',width:23,height:23,resizeMode:'contain'}}/>}
              </Pressable>
              <TextInput
                accessibilityLabel={t('teacher')}
                value={input}
                onChangeText={value=>{if(listening)cancel();setError('');setInput(value)}}
                onFocus={() => {setOptions(false);requestAnimationFrame(() => threadRef.current?.scrollToEnd({ animated: true }));}}
                placeholder={locale==='ar'?'اكتب سؤالك هنا ...':(french?'Pose ta question…':'Type your question here ...')}
                placeholderTextColor={dark?'#F0DBC3':palette.muted}
                editable={!thinking}
                style={[styles.input, { textAlign }]}
                testID="teacher-composer"
                multiline
                maxLength={1100}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={locale === 'ar' ? 'إرسال السؤال' : (french?'Envoyer':'Send question')}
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
          </>}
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
const toolArt=[require('../../assets/luxury-icons/teacher.png'),require('../../assets/luxury-icons/classroom.png'),require('../../assets/luxury-icons/library.png'),require('../../assets/luxury-icons/clock.png'),require('../../assets/luxury-icons/tasks.png'),require('../../assets/luxury-icons/pdf.png')];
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
 return <View style={styles.assistantMessage}><PearlBot size={35}/><View style={styles.assistantBubble}><Material radius={20}/><View style={styles.examLines}>{displayExamLines(message.content).map((line,i)=>line.text?<View key={i} style={line.kind==='answer'?styles.answerLine:line.kind==='option'?[styles.choiceLine,line.correct&&styles.correctChoice]:line.kind==='question'?styles.questionLine:line.kind==='explanation'?styles.explanationLine:undefined}>{line.kind==='option'&&!line.correct&&<Material radius={20}/>}<View style={[styles.lineContent,{direction:'ltr',flexDirection:direction==='rtl'?'row-reverse':'row'}]}>{line.letter?<View style={[styles.optionLetter,line.correct&&styles.correctLetter]}><Text style={styles.letterInk}>{line.letter}</Text></View>:line.kind==='question'?<Text style={styles.questionSymbol}>?</Text>:line.kind==='answer'?<Image source={artwork.competition} style={styles.answerTrophy}/>:null}<Text style={[styles.messageText,styles.lineText,{textAlign:align},line.kind==='question'?styles.questionInk:line.kind==='option'?(line.correct?styles.correctInk:styles.choiceInk):line.kind==='answer'?styles.answerInk:line.kind==='explanation'?styles.explanationInk:null]}>{line.text}</Text>{line.correct&&<Text accessibilityLabel={locale==='ar'?'الخيار الصحيح':'Correct choice'} style={styles.correctTick}>✓</Text>}</View></View>:<View key={i} style={{height:7}}/>)}</View>
 <Pressable accessibilityRole="button" onPress={()=>{void Speech.stop().then(()=>Speech.speak(message.content,{language:locale==='ar'?'ar':'en'}));}}><Text style={styles.source}>{locale==='ar'?'استمع للإجابة':'Listen to answer'}</Text></Pressable>
 {message.sources?.length?<View style={styles.sources}><Text style={[styles.sourceHeading,{textAlign:align}]}>{locale==='ar'?'من المكتبة':'From the library'}</Text>{message.sources.slice(0,3).map(source=><Text key={source.title+'-'+source.page} style={[styles.source,{textAlign:align}]}>{source.title}, {locale==='ar'?'ص':'p.'} {source.page}</Text>)}</View>:null}</View></View>;
}

const baseAppearanceStyles = StyleSheet.create({
  flex: { flex: 1,minHeight:0 },
  examLines:{gap:7},lineContent:{alignItems:'center',gap:7},lineText:{flex:1,minWidth:0},questionLine:{paddingVertical:6},choiceLine:{...pearlGlass,borderRadius:20,paddingHorizontal:8,paddingVertical:6},correctChoice:{backgroundColor:'#CBEFD2',borderColor:'#72BD74',borderWidth:1.5},optionLetter:{width:27,height:27,borderRadius:14,backgroundColor:'#45403B',borderWidth:1,borderColor:'#7C6346',alignItems:'center',justifyContent:'center'},correctLetter:{backgroundColor:'#178744',borderColor:'#9AE9A3'},letterInk:{color:'white',fontWeight:'900'},correctTick:{color:'#13703C',fontSize:19,fontWeight:'900'},questionSymbol:{color:'white',backgroundColor:'#7C6346',borderRadius:9,width:25,textAlign:'center',fontSize:19,fontWeight:'900'},answerLine:{backgroundColor:'#FBF5EE',borderRadius:19,paddingHorizontal:9,paddingVertical:8,borderWidth:1.5,borderColor:'#7C6346'},answerTrophy:{width:25,height:25,borderRadius:6,resizeMode:'contain'},explanationLine:{...pearlGlass,borderRadius:15,padding:8},questionInk:{color:'#1E1C19',fontWeight:'900'},choiceInk:{color:'#45403B',fontWeight:'600'},correctInk:{color:'#12562C',fontWeight:'800'},answerInk:{color:'#17603D',fontWeight:'900'},explanationInk:{color:'#45403B',fontWeight:'700'},subjectToolbar:{flexDirection:'row',gap:7},subjectButton:{flex:1,...pearlGlass,borderRadius:19,paddingVertical:7,paddingHorizontal:12,alignItems:'center'},subjectToolbarText:{color:palette.navy,fontWeight:'800',fontSize:12},subjectConfirm:{...sapphire,borderRadius:18,padding:8,alignItems:'center'},micButton:{...pearlGlass,width:44,height:44,borderRadius:22,alignItems:'center',justifyContent:'center'},micText:{fontSize:21,color:palette.navy},avatarPlaceholder:{backgroundColor:palette.blue,alignItems:'center',justifyContent:'center'},
  hub:{flexGrow:1,justifyContent:'space-evenly',paddingVertical:6,gap:12},
  hubTile:{width:'48.5%',borderRadius:26,alignItems:'center',justifyContent:'center',paddingVertical:9,gap:4},
  hubDetail:{color:palette.muted,textAlign:'center',fontSize:13,fontWeight:'600'},
  chatLink:{flex:1,minHeight:60,borderRadius:28,flexDirection:'row',alignItems:'center',justifyContent:'space-evenly',paddingHorizontal:6},
  teacherHero:{alignItems:'center',gap:4,flexShrink:0},heroRobot:{width:160,height:114,resizeMode:'contain'},heroCaption:{color:palette.ink,fontWeight:'700',fontSize:20,textAlign:'center'},
  page: { flex: 1, minHeight: 0, padding: 8, gap: 6 },
  head: { flexDirection:'row',gap:8,alignItems:'center',flexShrink:0,padding:8,borderRadius:20,...sapphire },
  headButton:{minWidth:44,minHeight:42,borderRadius:15,paddingHorizontal:8,backgroundColor:'#FFFFFF24',alignItems:'center',justifyContent:'center'},headButtonText:{color:palette.white,fontWeight:'800',fontSize:13},
  icon: { width: 44, height: 44,borderRadius:22 },
  headCopy: { flex: 1,minWidth:0 },
  title: { color: palette.white, fontSize: 19, fontWeight: '800' },
  hint: { color: '#F0DBC3', marginTop: 3, fontSize: 13, lineHeight: 18 },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: 99,
    ...pearlGlass,
    paddingHorizontal: 9,
    paddingVertical: 6,
  },
  statusDot: { color: '#7C6346', fontSize: 10 },
  statusText: { color: '#7C6346', fontWeight: '700', fontSize: 12 },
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
    backgroundColor:'#FBF5EE',
  },
  messageName: { color: palette.blue, fontSize: 12, fontWeight: '800', marginBottom: 4 },
  studentName: { color: '#F0DBC3' },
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
    backgroundColor: '#FBF5EE',
    borderRadius: 12,
    padding: 10,
    lineHeight: 20,
  },
  toolToggle:{alignSelf:'center',paddingHorizontal:15,minHeight:40,justifyContent:'center',borderBottomWidth:1,borderBottomColor:'#7C6346'},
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
