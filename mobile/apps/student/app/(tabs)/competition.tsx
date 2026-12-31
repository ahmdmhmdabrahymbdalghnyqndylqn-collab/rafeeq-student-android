import {useProtected} from '../../lib/protected';
import {DeviceEventEmitter} from 'react-native';
import {Text, TextInput} from '../../components/Typography';
import {useLocalSearchParams} from 'expo-router';
import {notifyCompetitionMessage,notifyCompetitionReady} from '../../lib/competition-push';
import {useAppearance,nightStyles} from '../../lib/appearance';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {ActivityIndicator, AppState, Alert, Image, Modal, Keyboard, type ScrollViewInstance, Pressable, ScrollView, StyleSheet, View} from 'react-native';
import { GlassPanel, Material, pearlGlass, AppSurface, palette } from '../../components/AppSurface';
import {CompetitorChat} from '../../components/CompetitorChat';
import { KeyboardFrame } from '../../components/KeyboardFrame';
import { artwork,TitleBar,JewelButton } from '../../components/Premium';
import { useLocale } from '../../lib/locale';
import { supabase } from '../../lib/supabase';

type Subject = { id: string; name_ar: string; name_en: string };
type Waiting={room_id:string;display_name:string;country_code:string;subject_ar:string|null;subject_en:string|null;own_subject_id:string|null;scope:'subject'|'all';difficulty:'easy'|'medium'|'hard';question_count:10|15|20;unit_label:string;lesson_label:string};
type Review={question_id:string;correct_option:number;selected_option:number|null};
type Room = {
  id: string;
  status: 'waiting' | 'active' | 'finished' | 'cancelled';
  max_questions: number;
  started_at: string | null;
  finished_at: string | null;
  answer_deadline_at: string | null;
  question_generation_error: string | null;
  unit_label?:string;
  lesson_label?:string;
  difficulty?:string;
};
type RoomMessage = { id: string; sender_id: string; content: string; created_at: string };
type Question = { id: string; ordinal: number; prompt: string; options: string[] };
type Player = { user_id: string; score: number; display_name?:string; country_code?:string };
function PlayerCard({player,locale,photo}:{player?:Player;locale:'ar'|'en';photo?:string}){
 const {dark}=useAppearance();const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;
return <View style={styles.playerCard}>{photo?<Image source={{uri:photo}} style={styles.playerPhoto}/>:<View style={styles.playerPlaceholder}><Text style={styles.playerInitial}>{player?.display_name?.slice(0,1)||'?'}</Text></View>}<Text numberOfLines={1} style={styles.playerName}>{player?.display_name||(locale==='ar'?'بانتظار طالب':'Waiting for student')}</Text><Text style={styles.playerCountry}>{player?.country_code==='EG'?(locale==='ar'?'🇪🇬 مصر':'🇪🇬 Egypt'):player?.country_code==='JO'?(locale==='ar'?'🇯🇴 الأردن':'🇯🇴 Jordan'):''}</Text></View>}

function roomFrom(value: unknown): Room | null {
  if (!value || typeof value !== 'object') return null;
  const row = value as Partial<Room>;
  return typeof row.id === 'string' &&
    typeof row.status === 'string' &&
    typeof row.max_questions === 'number'
    ? {
        id: row.id,
        status: row.status as Room['status'],
        max_questions: row.max_questions,
        started_at: row.started_at ?? null,
        finished_at: row.finished_at ?? null,
        answer_deadline_at: row.answer_deadline_at ?? null,
        question_generation_error: row.question_generation_error ?? null,
        unit_label:row.unit_label,lesson_label:row.lesson_label,difficulty:row.difficulty,
      }
    : null;
}
function questionsFrom(value: unknown): Question[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry) => {
    if (!entry || typeof entry !== 'object') return [];
    const row = entry as { id?: unknown; ordinal?: unknown; prompt?: unknown; options?: unknown };
    const options = Array.isArray(row.options)
      ? row.options.filter((option): option is string => typeof option === 'string')
      : [];
    return typeof row.id === 'string' &&
      typeof row.ordinal === 'number' &&
      typeof row.prompt === 'string' &&
      options.length === 4
      ? [{ id: row.id, ordinal: row.ordinal, prompt: row.prompt, options }]
      : [];
  });
}

export default function CompetitionScreen() {
  const {dark}=useAppearance();
  const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;
  const { direction, locale, t } = useLocale();
  const [state, setState] = useState<'loading' | 'unconfigured' | 'signed-out' | 'ready' | 'error'>(
    'loading',
  );
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [scope, setScope] = useState<'subject' | 'all'>('subject');
  const [subjectId, setSubjectId] = useState('');
  const [unit,setUnit]=useState('');const [lesson,setLesson]=useState('');
  const [waiting,setWaiting]=useState<Waiting[]>([]);const [review,setReview]=useState<Review[]>([]);
  const [waitingError,setWaitingError]=useState(false);
  const [difficulty, setDifficulty] = useState<'easy' | 'medium' | 'hard'>('medium');
  const [questionCount, setQuestionCount] = useState<10 | 15 | 20>(10);
  const [room, setRoom] = useState<Room | null>(null);
  useProtected(room?.status==='active');
  const [historyOpen,setHistoryOpen]=useState(false);
  const [contactsOpen,setContactsOpen]=useState(false);
  const {tool,nonce}=useLocalSearchParams<{tool?:string;nonce?:string}>();
  const [section,setSection]=useState<'menu'|'setup'|'available'>('menu');
  useEffect(()=>{const timer=setTimeout(()=>{if(tool==='setup')setSection('setup');if(tool==='messages')setContactsOpen(true)},0);return ()=>clearTimeout(timer)},[tool,nonce]);
  const [chatPeer,setChatPeer]=useState<string|undefined>();
  const [userId, setUserId] = useState('');
  const {peer,notification,roomId:requestedRoomId}=useLocalSearchParams<{peer?:string;notification?:string;roomId?:string}>();
  useEffect(()=>{if(typeof peer!=='string'||!/^[0-9a-f-]{36}$/i.test(peer))return;const timer=setTimeout(()=>{setChatPeer(peer);setContactsOpen(true);},0);return()=>clearTimeout(timer);},[peer,notification]);
  useEffect(()=>{
    const client=supabase;
    if(!client||typeof requestedRoomId!=='string'||!/^[0-9a-f-]{36}$/i.test(requestedRoomId)||!userId)return;
    let active=true;
    void (async()=>{
      const {data:member,error:memberError}=await client.from('competition_players').select('room_id').eq('room_id',requestedRoomId).eq('user_id',userId).maybeSingle();
      if(memberError||!member||!active)return;
      const {data,error}=await client.from('competition_rooms').select('id,status,max_questions,started_at,finished_at,answer_deadline_at,question_generation_error,unit_label,lesson_label,difficulty').eq('id',requestedRoomId).maybeSingle();
      if(active&&!error&&data){const next=roomFrom(data);if(next)setRoom(next);}
    })();
    return()=>{active=false;};
  },[requestedRoomId,userId]);
  const [sending,setSending]=useState(false);
  const [messages, setMessages] = useState<RoomMessage[]>([]);
  const [questions, setQuestions] = useState<Question[]>([]);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [players, setPlayers] = useState<Player[]>([]);
  const [photos,setPhotos]=useState<Record<string,string>>({});
  const [chatInput, setChatInput] = useState('');
  const [feedback, setFeedback] = useState('');
  const [busy, setBusy] = useState(false);
  const [submittingQuestion, setSubmittingQuestion] = useState('');
  const generationRequestedForRoom = useRef<string | null>(null);
  const textAlign = direction === 'rtl' ? 'right' : 'left';
  const roomId = room?.id;
  useEffect(()=>{if(room?.status==='finished')DeviceEventEmitter.emit('rafeeq.points.changed')},[roomId,room?.status]);
  useEffect(()=>{const client=supabase;if(!client||!userId||roomId)return;let active=true;const fetchWaiting=async()=>{const {data,error}=await client.rpc('waiting_competitions');if(active){setWaitingError(!!error);if(!error)setWaiting((data??[]) as Waiting[]);}};void fetchWaiting();const timer=setInterval(()=>{if(AppState.currentState==='active')void fetchWaiting();},15000);return()=>{active=false;clearInterval(timer);};},[userId,roomId]);
  useEffect(()=>{const client=supabase;if(!client||!roomId||room?.status!=='finished')return;let active=true;void client.rpc('competition_review',{requested_room_id:roomId}).then(({data,error})=>{if(active&&!error)setReview((data??[]) as Review[]);});return()=>{active=false;};},[roomId,room?.status]);

  const load = useCallback(async () => {
    if (!supabase) {
      setState('unconfigured');
      return;
    }
    setState('loading');
    const { data: sessionData } = await supabase.auth.getSession();
    if (!sessionData.session) {
      setState('signed-out');
      return;
    }
    const { data: profile, error: profileError } = await supabase
      .from('profiles')
      .select('country_code, study_track')
      .eq('id', sessionData.session.user.id)
      .single();
    if (profileError || !profile) {
      setFeedback(
        locale === 'ar'
          ? 'أكمل بيانات الطالب أولًا قبل دخول المنافسة.'
          : 'Complete your student profile before joining a competition.',
      );
      setState('error');
      return;
    }
    const { data: subjectRows, error: subjectError } = await supabase
      .from('subjects')
      .select('id, name_ar, name_en')
      .eq('country_code', profile.country_code)
      .eq('study_track', profile.study_track)
      .eq('active', true)
      .order('name_ar');
    if (subjectError) {
      setFeedback(subjectError.message);
      setState('error');
      return;
    }
    const available = (subjectRows ?? []) as Subject[];
    setUserId(sessionData.session.user.id);
    setSubjects(available);
    setSubjectId((current) => current || available[0]?.id || '');
    setState('ready');
  }, [locale]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  useEffect(() => {
    const client = supabase;
    if (!client || !roomId) return;
    let active = true;
    let fetching=false,queued=false;
    const fetchRoom = async () => {
      if(!active)return;if(fetching){queued=true;return;}fetching=true;
      try {
      const [
        { data: nextRoom },
        { data: roomMessages },
        { data: questionRows },
        { data: playerRows },
        { data: userData },
      ] = await Promise.all([
        client
          .from('competition_rooms')
          .select(
            'id, status, max_questions, started_at, finished_at, answer_deadline_at, question_generation_error, unit_label, lesson_label, difficulty',
          )
          .eq('id', roomId)
          .single(),
        client
          .from('competition_messages')
          .select('id, sender_id, content, created_at')
          .eq('room_id', roomId)
          .order('created_at',{ascending:false}).limit(100),
        client
          .from('competition_questions')
          .select('id, ordinal, prompt, options')
          .eq('room_id', roomId)
          .order('ordinal'),
        client.rpc('competition_player_cards',{requested_room_id:roomId}),
        client.auth.getSession().then(({data})=>({data:{user:data.session?.user}})),
      ]);
      const next = roomFrom(nextRoom);
      if (!active) return;
      if (next) {setRoom(next);if(next.status==='active'&&next.answer_deadline_at&&Date.parse(next.answer_deadline_at)<=Date.now())void client.rpc('finish_expired_competition',{requested_room_id:roomId}).then(()=>undefined,()=>undefined);}
      if(roomMessages)setMessages(current=>Array.from(new Map([...current,...roomMessages as RoomMessage[]].map(m=>[m.id,m])).values()).sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id)));
      if(questionRows?.length){setQuestions(questionsFrom(questionRows));}
      if(playerRows) setPlayers(playerRows as Player[]);
      setUserId(userData.user?.id ?? '');
      if (userData.user) {
        const { data: answerRows } = await client
          .from('competition_answers')
          .select('question_id, answer')
          .eq('room_id', roomId)
          .eq('user_id', userData.user.id);
        if (active)
          setAnswers(
            Object.fromEntries(
              (answerRows ?? []).flatMap((answer) =>
                typeof answer.question_id === 'string' && /^\d$/.test(String(answer.answer))
                  ? [[answer.question_id, Number(answer.answer)]]
                  : [],
              ),
            ),
          );
      }
      } finally {fetching=false;if(queued&&active){queued=false;void fetchRoom();}}
    };
    void fetchRoom();
    // Realtime is the primary signal; keep a slower reconciliation fallback.
    let realtimeReady = false;
    let lastPoll = Date.now();
    const poll = setInterval(() => {
      if (AppState.currentState !== 'active') return;
      const interval = realtimeReady ? 12000 : 4000;
      if (Date.now() - lastPoll >= interval) { lastPoll = Date.now(); void fetchRoom(); }
    }, 1000);
    const resume = AppState.addEventListener('change', state => { if (state === 'active') void fetchRoom(); });
    const channel = client
      .channel(`competition:${roomId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'competition_rooms',
          filter: `id=eq.${roomId}`,
        },
        () => void fetchRoom(),
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'competition_messages',
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          if (active) setMessages((current) => current.some(m => m.id === (payload.new as RoomMessage).id) ? current : [...current, payload.new as RoomMessage]);
        },
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'competition_questions',
          filter: `room_id=eq.${roomId}`,
        },
        () => void fetchRoom(),
      )
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'competition_answers',
          filter: `room_id=eq.${roomId}`,
        },
        () => void fetchRoom(),
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'competition_players',
          filter: `room_id=eq.${roomId}`,
        },
        () => void fetchRoom(),
      )
      .subscribe((status) => { realtimeReady = status === 'SUBSCRIBED'; if (realtimeReady) void fetchRoom(); });
    return () => {
      active = false;
      clearInterval(poll);
      resume.remove();
      void client.removeChannel(channel);
    };
  }, [roomId]);

  useEffect(() => {
    const client = supabase;
    if (
      !client ||
      !room ||
      room.status !== 'active' ||
      questions.length ||
      generationRequestedForRoom.current === room.id
    )
      return;
    generationRequestedForRoom.current = room.id;
    void client.functions
      .invoke('competition-round', { body: { roomId: room.id } })
      .then(({ error }) => {
        if (error && generationRequestedForRoom.current===room.id)
          setFeedback(
            locale === 'ar'
              ? 'تعذر تجهيز أسئلة المنافسة الآن. يمكنك المحاولة بعد قليل.'
              : 'Competition questions could not be prepared yet. Please try again shortly.',
          );
      });
  }, [locale, questions.length, room]);

  // Recover a lost response or an abandoned server lease without starting duplicate rounds.
  const preparing=room?.status==='active'&&!questions.length&&!room.question_generation_error;
  useEffect(()=>{
    if(!preparing||!roomId)return;
    const timer=setInterval(()=>{
      if(AppState.currentState!=='active')return;
      void supabase?.functions.invoke('competition-round',{body:{roomId}}).catch(()=>undefined);
    },35000);
    return ()=>clearInterval(timer);
  },[roomId,preparing]);
  const playerIds=players.map(p=>p.user_id).sort().join(',');
  useEffect(()=>{const client=supabase;if(!client||!playerIds||!roomId)return;let active=true;void Promise.all(playerIds.split(',').map(async id=>{const {data}=await client.storage.from('rafeeq-avatars').createSignedUrl(id+'.jpg',3600);return [id,data?.signedUrl] as const;})).then(rows=>{if(active)setPhotos(Object.fromEntries(rows.filter((row):row is readonly [string,string]=>Boolean(row[1]))));});return()=>{active=false;};},[playerIds,roomId,room?.status]);
  const subjectLabel = useMemo(
    () =>
      new Map(
        subjects.map((subject) => [
          subject.id,
          locale === 'ar' ? subject.name_ar : subject.name_en,
        ]),
      ),
    [locale, subjects],
  );
  const startMatch = useCallback(async () => {
    if (!supabase || busy || (scope === 'subject' && (!subjectId||!unit.trim()||!lesson.trim()))) return;
    setBusy(true);
    setFeedback('');
    const { data, error } = await supabase.rpc('join_scoped_competition', {
      requested_scope: scope,
      requested_subject_id: scope === 'subject' ? subjectId : null,
      requested_difficulty: difficulty,
      requested_question_count: questionCount,
      requested_unit:scope==='subject'?unit.trim():'',requested_lesson:scope==='subject'?lesson.trim():'',
    });
    if (error || !data)
      setFeedback(
        error?.message ??
          (locale === 'ar' ? 'تعذر بدء المنافسة.' : 'We could not start the competition.'),
      );
    else {
      void notifyCompetitionReady(data as string);
      generationRequestedForRoom.current = null;
      setQuestions([]);
      setReview([]);setAnswers({});setPlayers([]);setMessages([]);setPhotos({});
      setRoom({
        id: data as string,
        status: 'waiting',
        max_questions: questionCount,
        started_at: null,
        finished_at: null,
        answer_deadline_at: null,
        question_generation_error: null,
      });
    }
    setBusy(false);
  }, [busy, difficulty, locale, questionCount, scope, subjectId,unit,lesson]);

  const resetRoom = useCallback(()=>{setSection('menu');generationRequestedForRoom.current=null;setRoom(null);setReview([]);setQuestions([]);setAnswers({});setPlayers([]);setMessages([]);setPhotos({});setChatInput('');setFeedback('');},[]);
  const leaveWaiting = useCallback(async () => {
    if (!supabase || !room || busy) return;
    if (room.status === 'finished' || room.status === 'cancelled') {resetRoom();return;}
    const leave=async()=>{setBusy(true);try{const {data,error}=await supabase!.rpc('leave_competition',{requested_room_id:room.id});if(error||data!==true)throw Error();resetRoom();}catch{setFeedback(locale==='ar'?'تعذر إنهاء الجولة. أعد المحاولة.':'Could not leave. Try again.');}finally{setBusy(false);}};
    if(room.status==='active') Alert.alert(locale==='ar'?'إنهاء المنافسة الحالية؟':'Leave current competition?',locale==='ar'?'ستنتهي الجولة لك وللمنافس. لن تُحذف الإجابات.':'The round ends for both players. Answers are retained.',[{text:locale==='ar'?'رجوع':'Back',style:'cancel'},{text:'OK',style:'destructive',onPress:()=>void leave()}]);
    else await leave();
  },[room,busy,locale,resetRoom]);

  const sendChat=useCallback(async()=>{
    const content=chatInput.trim();const client=supabase;if(!client||!room||!content||sending||!['active','finished'].includes(room.status)||!userId)return;
    setSending(true);setFeedback('');try{const {data,error}=await client.from('competition_messages').insert({room_id:room.id,sender_id:userId,content}).select('id,sender_id,content,created_at').single();if(error||!data)throw error??Error('No saved message');
    void notifyCompetitionMessage(data.id).then(r=>{if(!r.ok)setFeedback(old=>old||(locale==='ar'?'حُفظت الرسالة. تعذّر تأكيد إرسال الإشعار.':'Message saved. Push unconfirmed.'));});
    setMessages(current=>current.some(m=>m.id===data.id)?current:[...current,data as RoomMessage].sort((a,b)=>a.created_at.localeCompare(b.created_at)||a.id.localeCompare(b.id)));setChatInput(current=>current.trim()===content?'':current);
    }catch{setFeedback(locale==='ar'?'تعذر إرسال الرسالة. حاول مرة أخرى.':'Message could not be sent. Try again.');}finally{setSending(false);}
  },[chatInput,room,sending,userId,locale]);

  const submitAnswer = useCallback(
    async (question: Question, optionIndex: number) => {
      if (
        !supabase ||
        !room ||
        room.status !== 'active' ||
        submittingQuestion ||
        answers[question.id] !== undefined
      )
        return;
      setSubmittingQuestion(question.id);
      setFeedback('');
      const { data, error } = await supabase.rpc('submit_competition_answer', {
        requested_room_id: room.id,
        requested_question_id: question.id,
        selected_option: optionIndex,
      });
      if (error) setFeedback(error.message);
      else {
        setAnswers((current) => ({ ...current, [question.id]: optionIndex }));
        const outcome = data as { status?: Room['status']; score?: number } | null;
        const nextStatus = outcome?.status;
        if (nextStatus)
          setRoom((current) => (current ? { ...current, status: nextStatus } : current));
        if (typeof outcome?.score === 'number' && userId)
          setPlayers((current) =>
            current.map((player) =>
              player.user_id === userId ? { ...player, score: outcome.score! } : player,
            ),
          );
      }
      setSubmittingQuestion('');
    },
    [answers, room, submittingQuestion, userId],
  );

  const retryQuestionGeneration = useCallback(() => {
    generationRequestedForRoom.current = null;
    setFeedback('');
    setRoom((current) => (current ? { ...current, question_generation_error: null } : current));
  }, []);

  if (state === 'loading')
    return (
      <AppSurface tabbed>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={palette.blue} />
        </View>
      </AppSurface>
    );
  if (state === 'unconfigured')
    return (
      <StatusSurface
        title={t('competition')}
        body={
          locale === 'ar'
            ? 'المنافسة غير متاحة مؤقتًا. أعد المحاولة بعد قليل.'
            : 'Competition is temporarily unavailable. Please try again shortly.'
        }
      />
    );
  if (state === 'signed-out')
    return (
      <StatusSurface
        title={t('competition')}
        body={
          locale === 'ar'
            ? 'سجّل دخولك بحساب الطالب للدخول إلى منافسة عادلة وآمنة.'
            : 'Sign in with your student account to join a fair, secure competition.'
        }
      />
    );
  if (state === 'error')
    return (
      <StatusSurface
        title={t('competition')}
        body={
          feedback ||
          (locale === 'ar' ? 'تعذر تجهيز المنافسة.' : 'We could not prepare competition.')
        }
        retry={() => void load()}
      />
    );

  return (
    <AppSurface tabbed>
      <ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled">
        <TitleBar title={room?t('competition'):section==='setup'?(locale==='ar'?'إعداد المنافسة':'Competition setup'):section==='available'?(locale==='ar'?'المتنافسون المتاحون':'Available competitors'):t('competition')} icon={artwork.competition} onBack={!room&&section!=='menu'?()=>setSection('menu'):undefined}/>
        {!room&&section==='menu'&&<><View style={styles.landing}><Image source={artwork.competition} style={{width:90,height:68,resizeMode:'contain'}}/><Text style={{fontSize:22,fontWeight:'900',color:dark?'#F7F7F7':palette.ink}}>{locale==='ar'?'نافس وتعلّم':'Compete and learn'}</Text><Text style={{color:dark?'#C5C5C5':palette.muted,textAlign:'center'}}>{locale==='ar'?'تحدَّ نفسك وتنافس مع طلاب من مختلف الدول':'Challenge yourself with students from different countries'}</Text><CompetitionPoints userId={userId} refreshKey={String(historyOpen)} locale={locale}/><JewelButton label={locale==='ar'?'＋  بدء منافسة جديدة':'＋ New competition'} onPress={()=>setSection('setup')} style={{alignSelf:'stretch'}}/></View>{[{label:locale==='ar'?'المتنافسون المتاحون':'Available competitors',detail:String(waiting.length),action:()=>setSection('available')},{label:locale==='ar'?'سجل المنافسات':'Competition history',detail:'',action:()=>setHistoryOpen(true)},{label:locale==='ar'?'محادثات المنافسين':'Competitor chats',detail:'',action:()=>{setChatPeer(undefined);setContactsOpen(true);}},{label:locale==='ar'?'قواعد المنافسة':'Competition rules',detail:'',action:()=>Alert.alert(locale==='ar'?'قواعد المنافسة':'Competition rules',locale==='ar'?'اختر نفس إعدادات المنافس. لا تظهر الإجابات الصحيحة حتى انتهاء الجولة.':'Match the opponent settings. Correct answers are revealed after the round.')}].map(item=><Pressable key={item.label} onPress={item.action} style={[styles.menuRow,{borderColor:dark?'#BA9362':'#C49656',borderWidth:1.2,backgroundColor:dark?'#35291FF0':'#FFF9ECDD'}]}><Text style={styles.waitingName}>{item.label}</Text><Text style={styles.chatEmpty}>{item.detail}  ‹</Text></Pressable>)}</>}
        {room && <Pressable accessibilityRole="button" disabled={busy} onPress={()=>void leaveWaiting()} style={styles.start}><Material gold radius={20}/><Text style={[styles.startText,{color:"#392304"}]}>{room.status==='waiting'?(locale==='ar'?'إلغاء البحث':'Cancel search'):room.status==='active'?(locale==='ar'?'إلغاء المنافسة':'Cancel competition'):(locale==='ar'?'منافسة جديدة':'New competition')}</Text></Pressable>}
        {!room ? (section==='setup'&&<MatchSetup
            direction={direction}
            locale={locale}
            scope={scope}
            setScope={setScope}
            subjects={subjects}
            subjectId={subjectId}
            setSubjectId={id=>{setSubjectId(id);setUnit('');setLesson('');}}
            unit={unit} lesson={lesson} setUnit={setUnit} setLesson={setLesson}
            subjectLabel={subjectLabel}
            difficulty={difficulty}
            setDifficulty={setDifficulty}
            questionCount={questionCount}
            setQuestionCount={setQuestionCount}
            busy={busy}
            onStart={() => void startMatch()}
          />
        ) : (
          <CompetitionRoom
            room={room}
            direction={direction}
            locale={locale}
            messages={messages}
            sending={sending}
            sendError={feedback}
            input={chatInput}
            setInput={setChatInput}
            onSend={() => void sendChat()}
            questions={questions}
            review={review}
            onOpenChat={id=>{setChatPeer(id);setContactsOpen(true);}}
            answers={answers}
            players={players}
            photos={photos}
            userId={userId}
            submittingQuestion={submittingQuestion}
            onAnswer={(question, option) => void submitAnswer(question, option)}
            onRetryGeneration={retryQuestionGeneration}
          />
        )}
        {!room&&section==='available'&&<GlassPanel style={styles.form}><Text style={styles.chatTitle}>{locale==='ar'?'طلاب جاهزون للمنافسة':'Students ready to compete'}</Text>{waitingError?<Text style={styles.chatEmpty}>{locale==='ar'?'تعذر تحديث القائمة':'Could not refresh list'}</Text>:!waiting.length?<Text style={styles.chatEmpty}>{locale==='ar'?'لا يوجد منافس منتظر الآن':'No waiting competitors right now'}</Text>:waiting.map(w=><Pressable key={w.room_id} accessibilityRole="button" style={styles.waitingCard} onPress={()=>{setScope(w.scope);setSubjectId(w.own_subject_id??'');setUnit(w.unit_label);setLesson(w.lesson_label);setDifficulty(w.difficulty);setQuestionCount(w.question_count);setSection('setup');setFeedback(locale==='ar'?'تم اختيار إعدادات المنافس. اضغط بدء المنافسة.':'Settings copied. Press Start competition.');}}><Text style={styles.waitingName}>{w.display_name} · {w.country_code==='EG'?'🇪🇬':'🇯🇴'}</Text><Text style={styles.chatEmpty}>{(locale==='ar'?w.subject_ar:w.subject_en)||(locale==='ar'?'جميع المواد':'All subjects')} · {w.unit_label} · {w.lesson_label==='*'?(locale==='ar'?'جميع الدروس':'All lessons'):w.lesson_label}</Text><Text style={styles.chatEmpty}>{w.question_count} {locale==='ar'?'سؤال':'questions'} · {locale==='ar'?({easy:'سهل',medium:'متوسط',hard:'صعب'}[w.difficulty]):w.difficulty}</Text><Text style={styles.waitingName}>{locale==='ar'?'اختيار نفس الإعدادات ←':'Copy match settings →'}</Text></Pressable>)}</GlassPanel>}
        {feedback ? (
          <Text accessibilityRole="alert" style={[styles.feedback, { textAlign }]}>
            {feedback}
          </Text>
        ) : null}
      </ScrollView>{contactsOpen&&<CompetitorChat key={'chat-'+userId} visible={contactsOpen} close={()=>setContactsOpen(false)} userId={userId} locale={locale} initialPeer={chatPeer}/>}<CompetitionHistory key={'history-'+userId} visible={historyOpen} close={()=>setHistoryOpen(false)} userId={userId} locale={locale}/>
    </AppSurface>
  );
}

type Points={points:number;wins:number;losses:number;draws:number};
function CompetitionPoints({userId,refreshKey,locale}:{userId:string;refreshKey:string;locale:'ar'|'en'}){
 const {dark}=useAppearance();const [summary,setSummary]=useState<Points|null>(null);const [failed,setFailed]=useState(false);
 const load=useCallback(async()=>{if(!supabase||!userId)return;const {data,error}=await supabase.rpc('rafeeq_my_competition_points');if(error){setFailed(true);return;}const row=Array.isArray(data)?data[0]:data;if(!row){setFailed(true);return;}setSummary({points:Number(row.points),wins:Number(row.wins),losses:Number(row.losses),draws:Number(row.draws)});setFailed(false);},[userId]);
 useEffect(()=>{const timer=setTimeout(()=>void load(),0);return()=>clearTimeout(timer);},[load,refreshKey]);
 const ar=locale==='ar',ink=dark?'#F7F7F7':palette.ink,muted=dark?'#C5C5C5':palette.muted;
 return <GlassPanel style={{padding:14,borderRadius:18,gap:10,alignSelf:'stretch'}}><View style={{flexDirection:'row',alignItems:'center',gap:12}}><Image source={artwork.trophy} style={{width:56,height:56,resizeMode:'contain'}}/><View style={{flex:1}}><Text style={{color:muted,fontSize:13,fontWeight:'700'}}>{ar?'نقاطي الحالية':'My competition points'}</Text><Text style={{color:ink,fontSize:28,fontWeight:'900'}}>{summary?summary.points:'—'} {ar?'نقطة':'pts'}</Text></View></View>{failed?<Pressable onPress={()=>void load()}><Text style={{color:dark?'#F2DFC9':palette.blue}}>{ar?'تعذر تحميل النقاط · إعادة المحاولة':'Could not load points · Retry'}</Text></Pressable>:null}<View style={{flexDirection:'row',gap:8}}>{([{label:ar?'فوز':'Wins',value:summary?.wins,color:dark?'#79E8AA':'#17603D'},{label:ar?'خسارة':'Losses',value:summary?.losses,color:dark?'#FF9696':'#B74A4A'},{label:ar?'تعادل':'Draws',value:summary?.draws,color:muted}]).map(x=><View key={x.label} style={{flex:1,borderWidth:1,borderColor:dark?'#4B4B4B':palette.border,borderRadius:12,padding:9,alignItems:'center'}}><Text style={{color:x.color,fontSize:21,fontWeight:'900'}}>{x.value??'—'}</Text><Text style={{color:ink,fontSize:12}}>{x.label}</Text></View>)}</View><Text style={{color:muted,fontSize:11,textAlign:'center'}}>{ar?'25 نقطة لكل فوز في منافسة منتهية':'25 points per completed win'}</Text></GlassPanel>;
}

function NumberPicker({label,value,onChange,locale,disabled=false,all=false}:{label:string;value:string;onChange:(v:string)=>void;locale:'ar'|'en';disabled?:boolean;all?:boolean}){
 const {dark}=useAppearance();const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;

 const pickerGlass=dark?{...pearlGlass,backgroundColor:'#272727',borderColor:'#484848',borderTopColor:'#484848',borderBottomColor:'#484848'}:pearlGlass;
 const pickerInk=dark?'#F7F7F7':palette.ink;
 const [open,setOpen]=useState(false);const ar=locale==='ar';const choices=[...Array.from({length:12},(_,i)=>String(i+1)),...(all?['*']:[])];const name=(v:string)=>v==='*'?(ar?'جميع دروس الوحدة':'All lessons in unit'):label+' '+v;
 return <View style={{gap:6}}><Text style={styles.label}>{label}</Text><Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={()=>{Keyboard.dismiss();setOpen(true);}} style={[pickerGlass,{padding:13,borderRadius:14,flexDirection:'row',justifyContent:'space-between'},disabled&&styles.disabled]}><Text style={{color:pickerInk,fontWeight:'700'}}>{value?name(value):(ar?'اختر '+label:'Choose '+label)}</Text><Text style={{color:dark?'#F2DFC9':palette.gold}}>⌄</Text></Pressable><Modal visible={open} animationType="fade" onRequestClose={()=>setOpen(false)}><AppSurface><View style={{flex:1,padding:14,gap:10}}><TitleBar title={label} onBack={()=>setOpen(false)}/><ScrollView contentContainerStyle={{gap:8,paddingBottom:24}}>{choices.map(v=><Pressable key={v} accessibilityRole="button" accessibilityState={{selected:value===v}} style={[pickerGlass,{padding:15,borderRadius:14},value===v&&{borderColor:palette.gold,backgroundColor:dark?'#45321D':'#FBF5EE'}]} onPress={()=>{onChange(v);setOpen(false);}}><Text style={{fontSize:16,fontWeight:'700',color:pickerInk}}>{value===v?'✓  ':''}{name(v)}</Text></Pressable>)}</ScrollView></View></AppSurface></Modal></View>;
}

function MatchSetup({
  busy,
  difficulty,
  direction,
  locale,
  questionCount,
  scope,
  setDifficulty,
  setQuestionCount,
  setScope,
  setSubjectId,
  subjectId,
  unit,lesson,setUnit,setLesson,
  subjectLabel,
  subjects,
  onStart,
}: {
  busy: boolean;
  difficulty: 'easy' | 'medium' | 'hard';
  direction: 'rtl' | 'ltr';
  locale: 'ar' | 'en';
  questionCount: 10 | 15 | 20;
  scope: 'subject' | 'all';
  setDifficulty: (value: 'easy' | 'medium' | 'hard') => void;
  setQuestionCount: (value: 10 | 15 | 20) => void;
  setScope: (value: 'subject' | 'all') => void;
  setSubjectId: (value: string) => void;
  subjectId: string;
  unit:string;lesson:string;setUnit:(v:string)=>void;setLesson:(v:string)=>void;
  subjectLabel: Map<string, string>;
  subjects: Subject[];
  onStart: () => void;
}) {
 const {dark}=useAppearance();const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;

  const textAlign = direction === 'rtl' ? 'right' : 'left';
  return (
    <>
      
      <GlassPanel style={styles.form}>
        <Text style={[styles.label, { textAlign }]}>
          {locale === 'ar' ? 'نطاق المنافسة' : 'Competition scope'}
        </Text>
        <View style={styles.choices}>
          <Choice
            label={locale === 'ar' ? 'مادة واحدة' : 'One subject'}
            active={scope === 'subject'}
            onPress={() => setScope('subject')}
          />
          <Choice
            label={locale === 'ar' ? 'جميع المواد' : 'All subjects'}
            active={scope === 'all'}
            onPress={() => setScope('all')}
          />
        </View>
        {scope === 'subject' ? (
          <>
            <Text style={[styles.label, { textAlign }]}>
              {locale === 'ar' ? 'المادة' : 'Subject'}
            </Text>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              style={{ direction }}
              contentContainerStyle={styles.subjects}
            >
              {subjects.map((subject) => (
                <Choice
                  key={subject.id}
                  label={subjectLabel.get(subject.id) ?? subject.name_ar}
                  active={subjectId === subject.id}
                  onPress={() => setSubjectId(subject.id)}
                />
              ))}
            </ScrollView>
            <NumberPicker label={locale==='ar'?'الوحدة':'Unit'} value={unit} onChange={v=>{setUnit(v);setLesson('');}} locale={locale}/>
            <NumberPicker label={locale==='ar'?'الدرس':'Lesson'} value={lesson} disabled={!unit} onChange={setLesson} locale={locale} all/>
          </>
        ) : null}
        <Text style={[styles.label, { textAlign }]}>
          {locale === 'ar' ? 'الصعوبة' : 'Difficulty'}
        </Text>
        <View style={styles.choices}>
          {(['easy', 'medium', 'hard'] as const).map((value) => (
            <Choice
              key={value}
              label={locale === 'ar' ? { easy: 'سهل', medium: 'متوسط', hard: 'صعب' }[value] : value}
              active={difficulty === value}
              onPress={() => setDifficulty(value)}
            />
          ))}
        </View>
        <Text style={[styles.label, { textAlign }]}>
          {locale==='ar'?{easy:'تطبيق يحتاج استنتاجًا',medium:'تحدٍّ صعب يربط مفهومين',hard:'شديد الصعوبة • استنتاجات متعددة الخطوات'}[difficulty]:{easy:'Applied reasoning',medium:'Advanced reasoning',hard:'Expert multi-step reasoning'}[difficulty]}
        </Text><Text style={[styles.label,{textAlign}]}>
          {locale === 'ar' ? 'عدد الأسئلة' : 'Question count'}
        </Text>
        <View style={styles.choices}>
          {([10, 15, 20] as const).map((value) => (
            <Choice
              key={value}
              label={`${value}`}
              active={questionCount === value}
              onPress={() => setQuestionCount(value)}
            />
          ))}
        </View>
        <Pressable
          accessibilityRole="button"
          disabled={busy || (scope === 'subject' && (!subjectId||!unit.trim()||!lesson.trim()))}
          onPress={onStart}
          style={[styles.start, (busy || (scope === 'subject' && (!subjectId||!unit.trim()||!lesson.trim()))) && styles.disabled]}
        >
          <Material gold radius={24}/>{busy ? (
            <ActivityIndicator color={palette.white} />
          ) : (
            <Text style={[styles.startText,{color:palette.ink}]}>
              {locale === 'ar' ? '▶  بدء المنافسة' : '▶ Start competition'}
            </Text>
          )}
        </Pressable>
      </GlassPanel>
    </>
  );
}

function CompetitionRoom({
  answers,
  direction,
  input,
  locale,
  messages,
  sending,
  sendError,
  onAnswer,
  onRetryGeneration,
  onSend,
  players,
  photos,
  questions,
  review,
  onOpenChat,
  room,
  setInput,
  submittingQuestion,
  userId,
}: {
  answers: Record<string, number>;
  direction: 'rtl' | 'ltr';
  input: string;
  locale: 'ar' | 'en';
  messages: RoomMessage[];
  sending:boolean;
  sendError:string;
  onAnswer: (question: Question, option: number) => void;
  onRetryGeneration: () => void;
  onSend: () => void;
  players: Player[];
  photos:Record<string,string>;
  questions: Question[];
  review:Review[];
  onOpenChat:(id:string)=>void;
  room: Room;
  setInput: (value: string) => void;
  submittingQuestion: string;
  userId: string;
}) {
 const {dark}=useAppearance();const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;

  const textAlign = direction === 'rtl' ? 'right' : 'left';
  const canChat = room.status === 'active' || room.status === 'finished' || (room.status==='cancelled'&&messages.length>0);
  const [chatOpen,setChatOpen]=useState(false);
  const chatScroll=useRef<ScrollViewInstance>(null);
  useEffect(()=>{if(chatOpen)requestAnimationFrame(()=>chatScroll.current?.scrollToEnd({animated:true}));},[messages.length,chatOpen]);
  const status =
    room.status === 'waiting'
      ? locale === 'ar'
        ? 'جارٍ البحث عن منافس مناسب…'
        : 'Looking for a suitable opponent…'
      : room.status === 'active' && !questions.length && room.question_generation_error ? (locale==='ar'?'توقف تجهيز الأسئلة':'Preparation stopped') : room.status === 'active' && !questions.length
        ? locale === 'ar'
          ? 'وصل المنافس — معلمك يجهز الأسئلة الآن…'
          : 'Opponent joined — your tutor is preparing questions…'
        : room.status === 'active'
          ? locale === 'ar'
            ? 'اختر إجابتك، ويمكنك تغييرها أو حذفها قبل التأكيد.'
            : 'Choose, change or clear an answer before confirming.'
          : room.status === 'finished'
            ? locale === 'ar'
              ? 'انتهت المنافسة. ظهرت النتيجة النهائية.'
              : 'Competition finished. The final result is available.'
            : locale === 'ar'
              ? 'ألغيت المنافسة.'
              : 'Competition was cancelled.';
  const ownPlayer = players.find((player) => player.user_id === userId);
  const opponent = players.find((player) => player.user_id !== userId);
  return (
    <View style={styles.room}>
      <View style={styles.duel}><PlayerCard player={ownPlayer} locale={locale} photo={ownPlayer&&photos[ownPlayer.user_id]}/><Text style={styles.versus}>VS</Text><PlayerCard player={opponent} locale={locale} photo={opponent&&photos[opponent.user_id]}/></View>
      <GlassPanel style={styles.roomStatus}>
        {room.status !== 'finished' && room.status !== 'cancelled' && !room.question_generation_error && !questions.length ? (
          <ActivityIndicator color={palette.blue} />
        ) : (
          <Text style={styles.statusIcon}>{room.status === 'finished' ? '✓' : '—'}</Text>
        )}
        <Text style={[styles.roomStatusText, { textAlign }]}>{status}</Text>
      </GlassPanel>
      {room.status==='active'&&!questions.length&&room.question_generation_error ? (
        <View style={styles.generationIssue}>
          <Text style={[styles.generationError, { textAlign }]}>
            {locale === 'ar'
              ? 'تعذر تجهيز الجولة سابقًا.'
              : 'The round could not be prepared earlier.'}
          </Text>
          <Pressable accessibilityRole="button" onPress={onRetryGeneration}>
            <Text style={styles.retryGeneration}>
              {locale === 'ar' ? 'إعادة التجهيز' : 'Try again'}
            </Text>
          </Pressable>
        </View>
      ) : null}
      <GlassPanel style={{padding:12,borderRadius:18}}><Text style={[styles.roomMeta, { textAlign }]}>
        {room.unit_label||''} {room.lesson_label==='*'?(locale==='ar'?'جميع الدروس':'All lessons'):room.lesson_label||''} · {locale==='ar'?(room.difficulty==='hard'?'صعب':room.difficulty==='medium'?'متوسط':'سهل'):room.difficulty} · {room.max_questions} {locale === 'ar' ? 'أسئلة' : 'questions'}
        {room.answer_deadline_at
          ? ` · ${locale === 'ar' ? 'المهلة حتى' : 'Deadline'} ${new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { hour: 'numeric', minute: '2-digit' }).format(new Date(room.answer_deadline_at))}`
          : ''}
      </Text></GlassPanel>
      {room.status === 'finished' ? (
        <GlassPanel style={styles.scoreboard}>
          <Image source={artwork.competition} style={{width:88,height:68,alignSelf:'center',resizeMode:'contain'}}/><Text style={[styles.scoreTitle, { textAlign }]}>
            {locale === 'ar' ? 'النتيجة' : 'Result'}
          </Text>
          <Score label={locale === 'ar' ? 'أنت' : 'You'} value={ownPlayer?.score ?? 0} />
          <Score label={locale === 'ar' ? 'المنافس' : 'Opponent'} value={opponent?.score ?? 0} />
        </GlassPanel>
      ) : null}
      {questions.length>0&&room.status==='active'&&<GlassPanel style={{padding:12,borderRadius:15,gap:8}}><Text style={{color:palette.ink,fontWeight:'800',textAlign}}>{locale==='ar'?'الإجابات المحفوظة':'Saved answers'} {Object.keys(answers).length} / {room.max_questions}</Text><View style={{height:8,backgroundColor:'#EEEEEE',borderRadius:5,overflow:'hidden'}}><View style={{height:8,width:Math.min(100,Object.keys(answers).length/Math.max(1,room.max_questions)*100)+'%',borderRadius:5,backgroundColor:'#F2DFC9'}}><Material gold radius={5}/></View></View></GlassPanel>}
      {questions.length ? (
        <View style={styles.questionList}>
          {questions.map((question) => (
            <QuestionCard
              key={question.id}
              question={question}
              answer={answers[question.id]}
              correctOption={room.status==='finished'?review.find(r=>r.question_id===question.id)?.correct_option:undefined}
              disabled={room.status !== 'active' || Boolean(submittingQuestion)}
              submitting={submittingQuestion === question.id}
              locale={locale}
              direction={direction}
              onAnswer={onAnswer}
            />
          ))}
        </View>
      ) : null}

      <JewelButton label={(locale==='ar'?'محادثة المنافسة':'Competition chat')+' · '+messages.length} disabled={!canChat} onPress={()=>{if(opponent)onOpenChat(opponent.user_id);else setChatOpen(true);}}/>
      <Modal visible={chatOpen} animationType="fade" presentationStyle="fullScreen" onRequestClose={()=>{Keyboard.dismiss();setChatOpen(false);}}><AppSurface><KeyboardFrame><View style={styles.chatPage}><TitleBar title={locale==='ar'?'محادثة المنافسة':'Competition chat'} onBack={()=>{Keyboard.dismiss();setChatOpen(false);}}/><GlassPanel style={styles.chatIdentity}><Image source={artwork.headerCap} accessible={false} resizeMode="contain" style={{width:48,height:36,alignSelf:"center"}}/><Text style={styles.chatTitle}>{opponent?.display_name||(locale==='ar'?'المنافس':'Opponent')}</Text><Text style={styles.chatEmpty}>{locale==='ar'?'محادثة خاصة بالمنافسة':'Private competition conversation'}</Text></GlassPanel><ScrollView ref={chatScroll} style={{flex:1,minHeight:0}} contentContainerStyle={styles.chatThread} keyboardShouldPersistTaps="handled" onContentSizeChange={()=>chatScroll.current?.scrollToEnd({animated:false})}>{messages.length?messages.map(message=>{const mine=message.sender_id===userId;const player=players.find(p=>p.user_id===message.sender_id);return <View key={message.id} testID={mine?'my-chat-message':'opponent-chat-message'} style={[styles.chatBubble,mine?styles.mine:styles.theirs,dark&&!mine&&{backgroundColor:'#45321D',borderColor:'#E6C299'}]}><Text style={[styles.chatName,mine&&{color:dark?'#FBF5EE':'#7C6346'}]}>{mine?(locale==='ar'?'أنت':'You'):(player?.display_name||(locale==='ar'?'المنافس':'Opponent'))}</Text><Text style={[styles.chatContent,{textAlign},mine&&{color:dark?'#FBF5EE':'#45321D'}]}>{message.content}</Text><Text style={[styles.chatTime,mine&&{color:dark?'#FBF5EE':'#7C6346'}]}>{new Date(message.created_at).toLocaleTimeString(locale,{hour:'2-digit',minute:'2-digit'})}</Text></View>}):<Text style={styles.chatEmpty}>{locale==='ar'?'ابدأ المحادثة برسالة.':'Start with a message.'}</Text>}</ScrollView>{sendError?<Text accessibilityRole="alert" style={styles.feedback}>{sendError}</Text>:null}<GlassPanel style={styles.chatComposer}><TextInput editable={canChat&&!sending} value={input} onChangeText={setInput} placeholder={locale==='ar'?'اكتب رسالة...':'Write a message...'} placeholderTextColor={palette.muted} style={[styles.input,{textAlign,maxHeight:90}]} multiline maxLength={500}/><Pressable accessibilityRole="button" accessibilityLabel={locale==='ar'?'إرسال':'Send'} disabled={!canChat||!input.trim()||sending} onPress={onSend} style={[styles.send,(!canChat||!input.trim()||sending)&&styles.disabled]}>{sending?<ActivityIndicator color="white"/>:<Text style={styles.sendText}>➜</Text>}</Pressable></GlassPanel></View></KeyboardFrame></AppSurface></Modal>
    </View>
  );
}
type HistoryRow={id:string;status:string;date:string;max:number;score:number;otherScore:number|null;opponent:string;subject:string};
function CompetitionHistory({visible,close,userId,locale}:{visible:boolean;close:()=>void;userId:string;locale:'ar'|'en'}){
 const {dark}=useAppearance();const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;

 const [rows,setRows]=useState<HistoryRow[]>([]);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [page,setPage]=useState(0);const [more,setMore]=useState(false);
 const load=useCallback(async()=>{const client=supabase;if(!client||!userId)return;setBusy(true);setError('');try{
 const {data,error:failure}=await client.rpc('my_competition_history',{page_size:20,page_offset:page*20});
 if(failure)throw failure;
 const result=((data??[]) as {room_id:string;status:string;created_at:string;finished_at:string|null;subject_ar:string|null;subject_en:string|null;max_questions:number;my_score:number;opponent_score:number|null;opponent_name:string|null;opponent_country:string|null}[]).map(row=>({id:row.room_id,status:row.status,date:row.finished_at||row.created_at,max:row.max_questions,score:row.my_score,otherScore:row.opponent_score,opponent:(row.opponent_name||(locale==='ar'?'منافس':'Opponent'))+(row.opponent_country==='EG'?' 🇪🇬':row.opponent_country==='JO'?' 🇯🇴':''),subject:(locale==='ar'?row.subject_ar:row.subject_en)||(locale==='ar'?'منافسة عامة':'General competition')}));
 setRows(result);setMore(result.length===20);
 }catch{setError(locale==='ar'?'تعذر تحميل سجل المنافسات.':'Could not load competition history.');}finally{setBusy(false);}},[userId,locale,page]);
 useEffect(()=>{if(!visible)return;const timer=setTimeout(()=>void load(),0);return()=>clearTimeout(timer);},[visible,load]);
 return <Modal visible={visible} animationType="fade" onRequestClose={close}><AppSurface><ScrollView contentContainerStyle={styles.page}><TitleBar title={locale==='ar'?'سجل المنافسات':'Competition history'} onBack={close} icon={artwork.competition}/>{busy?<ActivityIndicator color={palette.blue}/>:error?<GlassPanel style={styles.historyCard}><Text style={styles.feedback}>{error}</Text><JewelButton label={locale==='ar'?'إعادة المحاولة':'Retry'} onPress={()=>void load()}/></GlassPanel>:!rows.length?<GlassPanel style={styles.historyCard}><Text style={styles.chatEmpty}>{locale==='ar'?'لا توجد منافسات مسجلة بعد.':'No saved competitions yet.'}</Text></GlassPanel>:rows.map(row=>{const result=row.status==='active'?(locale==='ar'?'جارية':'Active'):row.status==='cancelled'?(locale==='ar'?'ملغاة':'Cancelled'):row.otherScore===null?(locale==='ar'?'منتهية':'Finished'):row.score>row.otherScore?(locale==='ar'?'فوز':'Win'):row.score<row.otherScore?(locale==='ar'?'خسارة':'Loss'):(locale==='ar'?'تعادل':'Draw');return <GlassPanel key={row.id} style={styles.historyCard}><View style={styles.historyTop}><Text style={styles.chatTitle}>{row.subject}</Text><Text style={[styles.historyResult,{color:row.status==='finished'&&row.otherScore!==null?(row.score>row.otherScore?(dark?'#79E8AA':'#17603D'):row.score<row.otherScore?(dark?'#FF9696':'#B74A4A'):(dark?'#C5C5C5':palette.muted)):(dark?'#C5C5C5':palette.muted)}]}>{result}</Text></View><Text style={styles.chatEmpty}>{new Date(row.date).toLocaleDateString(locale,{day:'numeric',month:'short',year:'numeric'})} · {row.opponent}</Text><View style={{flexDirection:'row',gap:10}}><GlassPanel style={{flex:1,padding:10,borderRadius:12}}><Text style={styles.chatEmpty}>{locale==='ar'?'أنت':'You'}</Text><Text style={styles.historyScore}>{row.score}</Text></GlassPanel><GlassPanel style={{flex:1,padding:10,borderRadius:12}}><Text style={styles.chatEmpty}>{row.opponent}</Text><Text style={styles.historyScore}>{row.otherScore??'—'}</Text></GlassPanel></View><Text style={styles.chatEmpty}>{row.max} {locale==='ar'?'سؤال':'questions'}{row.status==='finished'&&row.otherScore!==null?' · '+(row.score>row.otherScore?'+25':'+0')+' '+(locale==='ar'?'نقطة':'pts'):''}</Text></GlassPanel>})}<View style={{flexDirection:'row',gap:10}}>{page>0&&<JewelButton label={locale==='ar'?'السابق':'Previous'} onPress={()=>setPage(p=>p-1)}/>}{more&&<JewelButton label={locale==='ar'?'التالي':'Next'} onPress={()=>setPage(p=>p+1)}/>}</View></ScrollView></AppSurface></Modal>;
}

export function QuestionCard({
  answer,
  correctOption,
  direction,
  disabled,
  locale,
  onAnswer,
  question,
  submitting,
}: {
  answer: number | undefined;
  correctOption?:number;
  direction: 'rtl' | 'ltr';
  disabled: boolean;
  locale: 'ar' | 'en';
  onAnswer: (question: Question, option: number) => void;
  question: Question;
  submitting: boolean;
}) {
 const {dark}=useAppearance();const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;

  const textAlign = direction === 'rtl' ? 'right' : 'left';
  const [draft,setDraft]=useState<number|undefined>();
  const selected=answer===undefined?draft:answer;
  return (
    <GlassPanel style={styles.question}>
      <Text style={[styles.questionNumber, { textAlign }]}>
        {locale === 'ar' ? `سؤال ${question.ordinal}` : `Question ${question.ordinal}`}
      </Text>
      <Text style={[styles.questionPrompt, { textAlign }]}>{question.prompt}</Text>
      <View style={styles.options}>
        {question.options.map((option, index) => (
          <Pressable
            key={`${question.id}-${index}`}
            accessibilityRole="button"
            accessibilityState={{
              selected: selected === index,
              disabled: disabled || answer !== undefined,
            }}
            disabled={disabled || answer !== undefined}
            onPress={() => setDraft(index)}
            style={[styles.option, {flexDirection:locale==='ar'?'row-reverse':'row',alignItems:'center',gap:10,backgroundColor:(dark?['#402E1B','#213B33','#372C43','#422725']:['#FFF1D4','#E2F4EB','#F3ECFF','#FFE8E2'])[index%4]}, selected === index && styles.optionSelected,selected === index && correctOption===undefined && {backgroundColor:dark?'#8B6030':'#F4E3D0',borderColor:dark?'#EED5B8':'#CC9F6C'},correctOption!==undefined&&(index===correctOption?styles.reviewCorrect:selected===index?styles.reviewWrong:null)]}
          >
            <View style={{backgroundColor:['#83510C','#216455','#624689','#964136'][index%4],width:30,height:30,borderRadius:15,alignItems:'center',justifyContent:'center'}}><Text style={{fontWeight:'900',color:'#FFFFFF'}}>{(locale==='ar'?'١٢٣٤':'1234')[index]}</Text></View><Text
              style={[
                styles.optionText,{flex:1},
                selected === index && correctOption===undefined && styles.optionTextSelected,
                selected === index && correctOption===undefined && {color:dark?'#FFFFFF':'#45321D'},
                { textAlign },
              ]}
            >
              {correctOption===index?'✓ ':correctOption!==undefined&&selected===index?'✗ ':''}{option}
            </Text>
          </Pressable>
        ))}
      </View>
      {correctOption!==undefined?<Text style={{color:dark?'#A2F0BE':'#17603D',fontWeight:'800',textAlign}}>{locale==='ar'?'الإجابة الصحيحة: ':'Correct answer: '}{question.options[correctOption]}</Text>:null}
      {submitting ? (
        <ActivityIndicator color={palette.blue} />
      ) : answer !== undefined ? (
        <Text style={[styles.submitted, { textAlign }]}>
          {locale === 'ar' ? 'تم حفظ إجابتك.' : 'Your answer was saved.'}
        </Text>
      ) : !disabled && draft!==undefined ? <View style={styles.answerActions}><Pressable accessibilityRole="button" style={styles.clearAnswer} onPress={()=>setDraft(undefined)}><Text style={styles.clearText}>{locale==='ar'?'حذف الاختيار':'Clear choice'}</Text></Pressable><Pressable accessibilityRole="button" style={styles.confirmAnswer} onPress={()=>onAnswer(question,draft)}><Text style={styles.startText}>{locale==='ar'?'تأكيد الإجابة':'Confirm answer'}</Text></Pressable></View> : null}
    </GlassPanel>
  );
}
function Score({ label, value }: { label: string; value: number }) {
 const {dark}=useAppearance();const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;

  return (
    <View style={styles.score}>
      <Text style={styles.scoreValue}>{value}</Text>
      <Text style={styles.scoreLabel}>{label}</Text>
    </View>
  );
}
function StatusSurface({
  body,
  retry,
  title,
}: {
  body: string;
  retry?: () => void;
  title: string;
}) {
 const {dark}=useAppearance();const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;

  const { locale } = useLocale();
  return (
    <AppSurface tabbed>
      <ScrollView contentContainerStyle={[styles.page,{flexGrow:1}]}>
        <TitleBar title={title} icon={artwork.competition}/>
        <GlassPanel style={[styles.landing,{padding:22,marginTop:12}]}>
          <Image source={artwork.competition} style={{width:90,height:68,resizeMode:'contain'}} accessible={false}/>
          <Text style={[styles.title,{fontSize:22,textAlign:'center'}]}>{title}</Text>
          <Text style={[styles.statusBody,{textAlign:'center'}]}>{body}</Text>
          {retry?<JewelButton label={locale==='ar'?'إعادة المحاولة':'Try again'} onPress={retry} style={{alignSelf:'stretch'}}/>:null}
        </GlassPanel>
      </ScrollView>
    </AppSurface>
  );
}
function Choice({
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
      style={[styles.choice, active && styles.choiceActive]}
    >
      {active&&<Material gold radius={999}/>}<Text style={[styles.choiceText, active && {color:"#392304"}]}>{label}</Text>
    </Pressable>
  );
}

const baseAppearanceStyles = StyleSheet.create({
 landing:{...pearlGlass,padding:20,borderRadius:20,alignItems:'center',gap:12},menuRow:{...pearlGlass,borderRadius:15,padding:16,flexDirection:'row',justifyContent:'space-between',alignItems:'center'},
 waitingCard:{padding:12,borderRadius:13,backgroundColor:'#FFFFFF',borderColor:'#DAD9D7',borderWidth:1,gap:5},waitingName:{color:'#282522',fontWeight:'800',fontSize:14},reviewCorrect:{backgroundColor:'#D9F4E1',borderColor:'#39965A'},reviewWrong:{backgroundColor:'#FADDDD',borderColor:'#B74A4A'},
 chatPage:{flex:1,minHeight:0,padding:10,gap:8},chatIdentity:{padding:12,borderRadius:16,gap:3},chatThread:{padding:5,gap:9,direction:'ltr'},chatBubble:{maxWidth:'84%',borderRadius:17,padding:11,gap:4,direction:'ltr'},mine:{alignSelf:'flex-start',backgroundColor:'#F0DBC3',borderBottomLeftRadius:4},theirs:{alignSelf:'flex-end',backgroundColor:'#FAF2E9',borderWidth:1,borderColor:'#EACBA9',borderBottomRightRadius:4},chatName:{fontSize:11,fontWeight:'800',color:palette.blue},chatContent:{color:palette.ink,fontSize:15,lineHeight:22},chatTime:{fontSize:10,color:palette.muted,textAlign:'right'},chatComposer:{borderRadius:20,padding:7,flexDirection:'row',alignItems:'flex-end',gap:7,flexShrink:0},historyCard:{padding:15,borderRadius:18,gap:8},historyTop:{flexDirection:'row',justifyContent:'space-between',alignItems:'center',gap:8},historyResult:{fontSize:13,fontWeight:'900',color:'#17603D'},historyScore:{fontSize:25,fontWeight:'900',color:palette.navy,textAlign:'center'},
  page: { padding: 14, gap: 12, paddingBottom: 36 },
  duel:{flexDirection:'row',alignItems:'center',gap:8,direction:'ltr',padding:9,borderRadius:20,backgroundColor:'#FBF5EE',overflow:'hidden'},playerCard:{flex:1,alignItems:'center',padding:10,gap:5,borderRadius:22,...pearlGlass},playerPhoto:{width:64,height:64,borderRadius:32,borderWidth:2,borderColor:palette.champagne},playerPlaceholder:{width:64,height:64,borderRadius:32,borderWidth:2,borderColor:palette.champagne,backgroundColor:palette.blue,alignItems:'center',justifyContent:'center'},playerInitial:{fontSize:30,fontWeight:'900',color:palette.white},playerName:{color:palette.ink,fontWeight:'900',maxWidth:'100%'},playerCountry:{color:palette.muted,fontSize:12},versus:{color:'#7C6346',fontSize:30,fontWeight:'900',textShadowColor:'#7C6346',textShadowRadius:0},answerActions:{flexDirection:'row',gap:9},clearAnswer:{flex:1,...pearlGlass,borderRadius:14,alignItems:'center',padding:12},clearText:{color:palette.ink,fontWeight:'700'},confirmAnswer:{flex:1,...pearlGlass,borderRadius:14,alignItems:'center',padding:12},
  center: { flex: 1, padding: 28, gap: 13, alignItems: 'center', justifyContent: 'center' },
  heading: { flexDirection:'row',justifyContent:'space-between',alignItems:'center',...pearlGlass,borderRadius:22,padding:15 },
  eyebrow: { color: '#F0DBC3', fontSize: 13 },
  title: { color: palette.navy, fontSize: 27, fontWeight: '800' },
  live: {
    flexDirection: 'row',
    gap: 5,
    alignItems: 'center',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 7,
    ...pearlGlass,
  },
  liveDot: { color: '#7C6346', fontSize: 10 },
  liveText: { color: '#7C6346', fontWeight: '800', fontSize: 12 },
  intro: {
    color: palette.ink,
    lineHeight: 22,
    ...pearlGlass,
    borderRadius: 16,
    padding: 14,
  },
  form: { borderWidth: 1, borderColor: palette.border, borderRadius: 20, padding: 15, gap: 11 },
  label: { color: palette.ink, fontWeight: '800' },
  choices: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  subjects: { gap: 8 },
  choice: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  choiceActive: { backgroundColor:'#FBF5EE', borderColor:'#7C6346' },
  choiceText: { color: palette.ink, fontWeight: '700', fontSize: 13 },
  choiceTextActive: { color: palette.ink },
  start: {
    ...pearlGlass,
    borderRadius: 14,
    alignItems: 'center',
    paddingVertical: 14,
    marginTop: 3,
  },
  startText: { color: palette.ink, fontWeight: '800' },
  disabled: { opacity: 0.45 },
  feedback: {
    color: '#A34242',
    backgroundColor: '#FBF5EE',
    borderRadius: 13,
    padding: 12,
    lineHeight: 20,
  },
  room: { gap: 12 },
  roomStatus: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    borderRadius: 18,
    padding: 16,
    backgroundColor: palette.ice,
  },
  roomStatusText: { color: palette.ink, flex: 1, lineHeight: 21 },
  statusIcon: { color: palette.blue, fontSize: 20, fontWeight: '900' },
  generationIssue: { backgroundColor: '#FBF5EE', borderRadius: 12, padding: 11, gap: 7 },
  generationError: { color: '#7C6346', lineHeight: 19 },
  retryGeneration: { color: palette.blue, fontWeight: '900', textAlign: 'right', fontSize: 12 },
  roomMeta: { color: palette.muted, lineHeight: 20 },
  questionList: { gap: 11 },
  question: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 18,
    ...pearlGlass,
    padding: 14,
    gap: 9,
  },
  questionNumber: { color: palette.blue, fontWeight: '900', fontSize: 12 },
  questionPrompt: { color: palette.ink, fontWeight: '800', lineHeight: 22, fontSize: 16 },
  options: { gap: 7 },
  option: {
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: 12,
    padding: 11,
    ...pearlGlass,
  },
  optionSelected: { backgroundColor:'#FBF5EE', borderColor:'#7C6346' },
  optionText: { color: palette.ink, lineHeight: 19 },
  optionTextSelected: { color: palette.ink, fontWeight: '800' },
  submitted: { color: '#7C6346', fontSize: 12, fontWeight: '800' },
  scoreboard: { borderRadius: 18, padding: 15, backgroundColor: '#FFFFFF', gap: 10 },
  scoreTitle: { color: palette.navy, fontSize: 18, fontWeight: '900' },
  score: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  scoreValue: { color: palette.blue, fontSize: 23, fontWeight: '900' },
  scoreLabel: { color: palette.ink, fontWeight: '800' },
  chat: { borderWidth: 1, borderColor: palette.border, borderRadius: 18, padding: 14, gap: 10 },
  chatTitle: { color: palette.ink, fontWeight: '800', fontSize: 17 },
  chatEmpty: { color: palette.muted, lineHeight: 20 },
  message: {
    ...pearlGlass,
    color: palette.ink,
    padding: 10,
    borderRadius: 12,
    lineHeight: 20,
  },
  composer: { flexDirection: 'row', gap: 8, alignItems: 'center', marginTop: 4 },
  input: {
    flex: 1,
    minHeight: 43,
    borderRadius: 13,
    ...pearlGlass,
    color: palette.ink,
    paddingHorizontal: 11,
  },
  send: {
    width: 43,
    height: 43,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    ...pearlGlass,
  },
  sendText: { color: palette.ink, fontWeight: '800', fontSize: 23 },
  statusBody: { color: palette.muted, lineHeight: 22 },
  retry: {
    ...pearlGlass,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  retryText: { color: palette.ink, fontWeight: '800' },
});


