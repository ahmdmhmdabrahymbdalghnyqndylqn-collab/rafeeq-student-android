import AsyncStorage from '@react-native-async-storage/async-storage';
import {useEffect,useMemo,useRef,useState} from 'react';
import {ScrollView,View,StyleSheet} from 'react-native';
import * as Speech from 'expo-speech';
import {AppSurface,GlassPanel,GlassPressable,palette} from './AppSurface';
import {Text,TextInput} from './Typography';
import {TitleBar,JewelButton} from './Premium';
import {PearlBot} from './PearlBot';
import {useLocale} from '../lib/locale';
import {useAppearance,nightStyles} from '../lib/appearance';
import {dailyHistory,type DailyAttempt} from '../lib/daily-history';
import {useVoiceSession} from '../lib/voice-session';
import {TEACHER_API_URL} from '../lib/assistant';
import {pool,nextRecall,readiness,rescue,spokenOption,type Recall,type StudyRecord,type Drill} from '../lib/study-lab';

const clock=()=>Date.now();
export const labTitles={
  board:['السبورة الذكية','Smart board','Tableau intelligent'],
  oral:['الأستاذ الشفهي','Oral tutor','Examen oral'],
  mistakes:['دفتر أخطائي','My mistakes','Mes erreurs'],
  spaced:['مراجعة متباعدة','Spaced review','Révision espacée'],
  rescue:['خطة إنقاذ','Rescue plan','Plan de révision'],
  speed:['تحدي الوقت','Beat your time','Défi chrono'],
  report:['تقريري الأسبوعي','Weekly report','Rapport hebdomadaire'],
  saved:['المحفوظات دون إنترنت','Offline library','Bibliothèque hors ligne'],
} as const;
export type Lab=keyof typeof labTitles;
export function StudyLab({tool,user,token,records,back,query,create}:{
  tool:Lab;user:string;token:string;records:StudyRecord[];back:()=>void;query:string;create:()=>void;
}){
  const {locale,french,direction}=useLocale();
  const ar=locale==='ar',lang=french?'fr':locale;
  const tr=(a:string,e:string,f:string)=>french?f:ar?a:e;
  const {dark}=useAppearance();
  const s=dark?nightStyles(styles):styles;
  const [daily,setDaily]=useState<DailyAttempt[]>([]);
  const [recall,setRecall]=useState<Record<string,Recall>>({});
  const [ready,setReady]=useState(false);
  const [error,setError]=useState('');
  const [minutes,setMinutes]=useState(query.match(/\d+/)?.[0]||'45');
  const [text,setText]=useState(query);
  const [selected,setSelected]=useState<Drill>();
  const [choice,setChoice]=useState<number>();
  const [topic,setTopic]=useState('');
  const [start,setStart]=useState(0);
  const [steps,setSteps]=useState<string[]>([]);
  const [boards,setBoards]=useState<string[]>([]);
  const [shown,setShown]=useState(0);
  const [busy,setBusy]=useState(false);
  const [speaking,setSpeaking]=useState(false);
  const [transcript,setTranscript]=useState('');
  const list=useRef<React.ComponentRef<typeof ScrollView>>(null);
  const [now,setNow]=useState(Date.now);
  const run=useRef({id:0});
  const pending=useRef<AbortController|null>(null);
  const key='rafeeq.study.lab.v1.'+encodeURIComponent(user);
  const failure=tr('تعذّر حفظ أو فتح السجل','Storage unavailable','Stockage indisponible');
  useEffect(()=>{
    let active=true;
    const playback=run.current;
    Promise.all([dailyHistory(user),AsyncStorage.getItem(key),AsyncStorage.getItem(key+'.boards')]).then(([history,raw,notes])=>{
      if(!active)return;
      setDaily(history);setRecall(JSON.parse(raw||'{}'));setBoards(JSON.parse(notes||'[]'));setReady(true);
    }).catch(()=>{if(active)setError(failure);});
    return ()=>{active=false;playback.id++;pending.current?.abort();void Speech.stop();};
  },[user,key,failure]);
  useEffect(()=>{
    const interval=setInterval(()=>setNow(Date.now()),tool==='speed'?250:30000);
    return ()=>clearInterval(interval);
  },[tool]);
  const fallback=tr('امتحان','Exam','Examen');
  const items=useMemo(()=>pool(records,daily,lang,fallback),[records,daily,lang,fallback]);
  const week=new Date(now);week.setHours(0,0,0,0);week.setDate(week.getDate()-6);
  const recent=items.filter(q=>q.at>=week.getTime()&&q.at<=now);
  const mistakes=items.filter(q=>q.correct!==q.selected);
  const due=items.filter(q=>(recall[q.key]?.due??(q.selected===q.correct?q.at+86400000:0))<=now);
  const candidates=(tool==='mistakes'?mistakes:tool==='spaced'?due:items).filter(q=>!topic||topic===q.topic)
    .sort((a,b)=>(recall[a.key]?.due??0)-(recall[b.key]?.due??0));
  const previous=selected&&recall[selected.key];
  const solved=choice!==undefined;
  function stop(){
    run.current.id++;void Speech.stop();setSpeaking(false);
  }
  function showBoard(content:string){
    stop();
    const lines=content.split(/\n+|(?<=[.!؟])\s+/u).map(v=>v.trim()).filter(Boolean);
    setSteps(lines);setShown(lines.length);list.current?.scrollTo({y:0});
  }
  function narrate(){
    stop();const id=run.current.id;
    setSpeaking(true);
    function speak(i:number){
      if(id!==run.current.id)return;
      const line=steps[i];
      if(!line){setSpeaking(false);return;}
      setShown(i+1);
      Speech.speak(line,{language:lang,onDone:()=>speak(i+1),onError:()=>{setSpeaking(false);setShown(steps.length);}});
    }
    speak(0);
  }
  async function solve(){
    if(!text.trim()||busy||!ready)return;
    stop();setBusy(true);setError('');
    const ac=new AbortController();pending.current=ac;
    const timer=setTimeout(()=>ac.abort(),60000);
    try{
      const response=await fetch(TEACHER_API_URL+'/chat',{method:'POST',signal:ac.signal,
        headers:{Authorization:'Bearer '+token,'content-type':'application/json'},
        body:JSON.stringify({locale:lang,message:tr('اشرح الحل خطوة بخطوة، كل خطوة في سطر مستقل. ','Solve step by step, one step per line. ','Résous en français, une étape par ligne. ')+text})});
      const data=await response.json();
      if(!response.ok||typeof data.answer!=='string'||!data.answer.trim())throw Error();
      if(ac.signal.aborted)return;
      const note=text+'\n'+data.answer;
      showBoard(note);
      const next=[note,...boards.filter(v=>v!==note)];
      setBoards(next);
      await AsyncStorage.setItem(key+'.boards',JSON.stringify(next)).catch(()=>setError(failure));
    }catch{setError(tr('تعذر الاتصال. افتح شرحًا محفوظًا.','Try a saved solution offline.','Ouvrez une solution enregistrée.'));}
    finally{clearTimeout(timer);setBusy(false);}
  }
  const voice=useVoiceSession({ar,french,token,partial:setTranscript,error:setError,final:value=>{
    voice.cancel();setTranscript(value);
    if(!selected)return;
    const answer=spokenOption(value,selected.options);
    if(answer<0){setError(tr('قل رقم الإجابة من ١ إلى ٤','Say an option number from 1 to 4','Dites un numéro de 1 à 4'));return;}
    answerQuestion(answer);
  }});
  function begin(q:Drill){
    stop();voice.cancel();setError('');setChoice(undefined);setSelected(q);setTranscript('');const at=clock();setStart(at);setNow(at);list.current?.scrollTo({y:0});
    if(tool==='oral')Speech.speak(q.prompt+'. '+q.options.map((o,i)=>(i+1)+'. '+o).join('. '),{language:lang});
  }
  function answerQuestion(i:number){
    if(!selected||solved)return;
    stop();voice.cancel();
    const at=clock();
    setChoice(i);setError('');
    const next={...recall,[selected.key]:nextRecall(previous,i===selected.correct,at-start,at)};
    setRecall(next);
    void AsyncStorage.setItem(key,JSON.stringify(next)).catch(()=>setError(failure));
    if(tool==='oral')Speech.speak((i===selected.correct?tr('صحيح','Correct','Correct'):tr('الصواب','Correct answer','Bonne réponse'))+'. '+selected.options[selected.correct]+'. '+selected.explanation,{language:lang});
  }
  const next=candidates.find(q=>q.key!==selected?.key)??candidates[0];
  const rate=(list:Drill[])=>list.length?readiness(list)+'%':'—';
  const docs=[...boards,...records.filter(m=>!m.quiz).reverse().map(m=>m.content)];
  const sec=tr(' ث',' s',' s');
  const noData=tr('أكمل امتحانًا أو سؤال اليوم لبدء التدريب.','Complete an exam or daily question to practise.','Terminez un examen ou la question du jour.');
  return <AppSurface><View style={{flex:1,padding:12,direction}}>
    <TitleBar title={labTitles[tool][french?2:ar?0:1]} onBack={back}/>
    <ScrollView ref={list} keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:4,gap:12,paddingBottom:50}}>
      <View style={{alignItems:'center'}}><PearlBot size={100} mood={solved?choice===selected?.correct?'happy':'encourage':voice.phase==='listening'?'listening':busy?'thinking':'review'}/></View>
      {!!error&&<Text style={s.text}>{error}</Text>}
      {tool==='report'?<>
        <GlassPanel style={s.card}>
          <Text style={s.title}>{tr('الاستعداد · دقة آخر ٧ أيام','Readiness · 7-day accuracy','Préparation · précision sur 7 jours')}</Text>
          <Text style={s.score}>{rate(recent)}</Text>
          <Text style={s.text}>{recent.length} {tr('سؤالًا · الأخطاء','questions · mistakes','questions · erreurs')} {recent.filter(q=>q.selected!==q.correct).length}</Text>
        </GlassPanel>
        {[...new Set(recent.map(q=>q.topic))].map(name=><GlassPanel key={name} style={s.card}>
          <Text style={s.title}>{name} · {rate(recent.filter(q=>q.topic===name))}</Text>
        </GlassPanel>)}
        {!recent.length&&<Text style={s.text}>{noData}</Text>}
      </>:tool==='rescue'&&!selected?<>
        <Text style={s.title}>{tr('كم دقيقة لديك؟','Minutes available','Minutes disponibles')}</Text>
        <TextInput keyboardType="number-pad" style={s.field} value={minutes} maxLength={4} onChangeText={setMinutes}/>
        {rescue(items,Math.min(1440,Number(minutes.replace(/[٠-٩]/g,n=>String(n.charCodeAt(0)-1632)))||0)).map(row=>
          <GlassPressable style={s.card} key={row.topic} onPress={()=>{setTopic(row.topic);begin(mistakes.find(m=>m.topic===row.topic)??items.find(m=>m.topic===row.topic)!);}}>
            <Text style={s.title}>{row.topic} · {row.time} {tr('دقيقة','min','min')}</Text>
            <Text style={s.text}>{tr('تدرّب على نقاط الضعف','Practise weak points','Travailler mes lacunes')}</Text>
          </GlassPressable>)}
        {!items.length&&<Text style={s.text}>{noData}</Text>}
      </>:tool==='board'||tool==='saved'?<>
        <TextInput multiline style={s.field} value={text} maxLength={900} onChangeText={setText} placeholderTextColor={dark?'white':palette.muted}
          placeholder={tool==='board'?tr('اكتب المسألة','Enter your problem','Saisir un problème'):tr('ابحث في المحفوظات','Search saved work','Rechercher')}/>
        {tool==='board'&&<JewelButton label={busy?'…':tr('اعرض الخطوات','Show steps','Afficher les étapes')} disabled={busy||!text.trim()||!ready} onPress={()=>void solve()}/>}
        {!!steps.length&&<GlassPanel style={s.card}>
          <JewelButton label={speaking?tr('إيقاف','Stop','Arrêter'):tr('اكتب واقرأ','Write and read aloud','Lire et écrire')} onPress={speaking?stop:narrate}/>
          {steps.slice(0,shown).map((v,i)=><Text selectable key={i} style={s.text}>{v}</Text>)}
        </GlassPanel>}
        <Text style={s.title}>{tr('متاح بلا إنترنت','Available offline','Disponible hors ligne')}</Text>
        {docs.filter(v=>tool==='board'||v.toLowerCase().includes(text.trim().toLowerCase())).map((v,i)=>
          <GlassPressable key={i} style={s.card} onPress={()=>showBoard(v)}><Text style={s.text} numberOfLines={2}>{v}</Text></GlassPressable>)}
      </>:!selected&&<>
        <Text style={s.title}>{candidates.length} {tr('سؤالًا للتدريب','practice questions','questions pour réviser')}</Text>
        {next&&<JewelButton label={tr('ابدأ التدريب','Start practice','Commencer')} onPress={()=>begin(next)}/>}
        {!items.length&&<><Text style={s.text}>{noData}</Text><JewelButton label={tr('أنشئ اختبارًا','Create quiz','Créer un examen')} onPress={create}/></>}
        {candidates.map(q=><GlassPressable key={q.key} style={s.card} onPress={()=>begin(q)}>
          <Text style={s.title}>{q.topic}</Text><Text style={s.text}>{q.prompt}</Text>
          {tool==='mistakes'&&<Text style={s.text}>{tr('إجابتك','Your answer','Votre réponse')} · {q.options[q.selected??-1]??'—'}</Text>}
        </GlassPressable>)}
      </>}
      {selected&&<GlassPanel style={s.card}>
        <Text style={s.title}>{selected.prompt}</Text>
        {tool==='speed'&&<Text style={s.title}>{((solved?previous?.last??0:now-start)/1000).toFixed(1)}{sec} · {tr('أفضل وقت','Best','Record')} {previous?.best?(previous.best/1000).toFixed(1)+sec:'—'}</Text>}
        {selected.options.map((o,i)=><GlassPressable key={i} disabled={solved} style={s.card} onPress={()=>answerQuestion(i)}>
          <Text style={s.text}>{solved&&i===selected.correct?'✓ ':choice===i?'✗ ':''}{i+1}. {o}</Text>
        </GlassPressable>)}
        {tool==='oral'&&!solved&&<>
          <Text style={s.text}>{transcript}</Text>
          <JewelButton label={voice.phase==='idle'?tr('قل رقم الإجابة','Say the option number','Dire le numéro'):tr('إيقاف','Stop','Arrêter')} onPress={voice.toggle}/>
        </>}
        {solved&&<Text selectable style={s.text}>{selected.explanation||selected.options[selected.correct]}</Text>}
        {solved&&next&&<JewelButton label={tr('التالي','Next','Suivant')} onPress={()=>begin(next)}/>}
        <JewelButton label={tr('القائمة','List','Liste')} onPress={()=>{voice.cancel();stop();setSelected(undefined);setChoice(undefined);}}/>
      </GlassPanel>}
    </ScrollView>
  </View></AppSurface>;
}
const styles=StyleSheet.create({
  card:{padding:14,gap:10,borderRadius:21},
  title:{fontSize:18,fontWeight:'800',color:palette.ink},
  score:{fontSize:34,fontWeight:'900',textAlign:'center',color:palette.gold},
  text:{fontSize:16,lineHeight:25,color:palette.ink},
  field:{borderColor:palette.border,borderWidth:1,borderRadius:18,padding:12,color:palette.ink,minHeight:48},
});
