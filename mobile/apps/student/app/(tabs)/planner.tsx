import {Text, TextInput} from '../../components/Typography';
import {useAppearance,nightStyles} from '../../lib/appearance';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {ActivityIndicator, Alert, Modal, Pressable, ScrollView, StyleSheet, View, Image, type ScrollViewInstance, Keyboard} from 'react-native';
import { GlassPanel, Material, pearlGlass, sapphire, AppSurface, palette } from '../../components/AppSurface';
import { KeyboardFrame } from '../../components/KeyboardFrame';
import { artwork,TitleBar,JewelButton,Pill,ProgressRing } from '../../components/Premium';
import { fetchLibraryCatalog } from '../../lib/library';
import { createStudyTask, loadStudyTasks, removeReminder, updateTask, timeTask, type StudyTask } from '../../lib/study-plan';
import { useLocalSearchParams } from 'expo-router';
import { useLocale } from '../../lib/locale';

function localDate(): string { const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-'); }
function localTime(): string { const date = new Date(Date.now() + 60 * 60 * 1000); return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`; }
function parseStart(date: string, time: string): Date | null { if (!/^\d{4}-\d{2}-\d{2}$/u.test(date) || !/^\d{2}:\d{2}$/u.test(time)) return null; const value = new Date(`${date}T${time}:00`); return Number.isFinite(value.getTime()) ? value : null; }
function displayTime(value: string, locale: 'ar' | 'en'): string { return new Intl.DateTimeFormat(locale === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }).format(new Date(value)); }

export default function PlannerScreen() {
  const {dark}=useAppearance();
  const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;
  const { direction, locale, t } = useLocale();
  const [tasks, setTasks] = useState<StudyTask[]>([]);
  const [subjects, setSubjects] = useState<string[]>([]);
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [date, setDate] = useState(localDate);
  const [time, setTime] = useState(localTime);
  const [duration, setDuration] = useState(60);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [formOpen,setFormOpen]=useState(false);
  const {tool,nonce}=useLocalSearchParams<{tool?:string;nonce?:string}>();
  useEffect(()=>{const timer=setTimeout(()=>{if(tool==='add')setFormOpen(true)},0);return ()=>clearTimeout(timer)},[tool,nonce]);
  const formScroll=useRef<ScrollViewInstance>(null);
  const focusedField=useRef(0);
  const fieldFocus=useCallback((y:number)=>{focusedField.current=y;requestAnimationFrame(()=>formScroll.current?.scrollTo({y,animated:true}));},[]);
  const keyboardChanged=useCallback((open:boolean)=>{if(open)requestAnimationFrame(()=>formScroll.current?.scrollTo({y:focusedField.current,animated:true}));},[]);
  const closeForm=()=>{Keyboard.dismiss();setFormOpen(false);};
  const [view,setView]=useState<'day'|'week'|'review'|'stats'>('day');
  const [selectedDay,setSelectedDay]=useState(localDate);
  const { sessionStart, notification } = useLocalSearchParams<{sessionStart?:string;notification?:string}>();
  useEffect(() => {
    if (!sessionStart || !Number.isFinite(Date.parse(sessionStart))) return;
    const timer=setTimeout(()=>{
      const start=new Date(sessionStart);
      setSelectedDay([start.getFullYear(),String(start.getMonth()+1).padStart(2,'0'),String(start.getDate()).padStart(2,'0')].join('-'));
      setView('day');
    },0);
    return ()=>clearTimeout(timer);
  },[sessionStart,notification]);
  const shiftDay=(delta:number)=>{const next=new Date(selectedDay+'T12:00:00');next.setDate(next.getDate()+delta);setSelectedDay([next.getFullYear(),String(next.getMonth()+1).padStart(2,'0'),String(next.getDate()).padStart(2,'0')].join('-'));};
  const textAlign = direction === 'rtl' ? 'right' : 'left';

  const refresh = useCallback(async () => {
    try { setTasks(await loadStudyTasks()); } catch { setNotice(locale === 'ar' ? 'تعذر قراءة جدولك المحفوظ.' : 'We could not read your saved plan.'); } finally { setLoading(false); }
  }, [locale,setNotice,setTasks,setLoading]);

  useEffect(() => {
    const timer = setTimeout(() => {
      void refresh();
      void fetchLibraryCatalog().then((books) => setSubjects([...new Set(books.map((book) => book.subject))].sort((first, second) => first.localeCompare(second, 'ar')))).catch(() => undefined);
    }, 0);
    return () => clearTimeout(timer);
  }, [refresh]);

  const upcoming = useMemo(() => tasks.filter((task) => !task.completed).sort((first, second) => new Date(first.startsAt).getTime() - new Date(second.startsAt).getTime()), [tasks]);
  const completed = useMemo(() => tasks.filter((task) => task.completed).length, [tasks]);

  const addTask = useCallback(async () => {
    const start = parseStart(date.trim(), time.trim());
    if (!subject) { setNotice(locale === 'ar' ? 'اختر مادة أولًا.' : 'Choose a subject first.'); return; }
    if (!title.trim()) { setNotice(locale === 'ar' ? 'اكتب اسم المهمة أو الدرس.' : 'Enter a task or lesson name.'); return; }
    if (!start || start.getTime() <= Date.now()) { setNotice(locale === 'ar' ? 'اكتب تاريخًا ووقتًا مستقبليين بصيغة صحيحة.' : 'Enter a valid future date and time.'); return; }
    const end = new Date(start.getTime() + duration * 60 * 1000);
    try {
      const studentName = await AsyncStorage.getItem('rafeeq.profile.displayName') ?? undefined;
      const created = await createStudyTask({ subject, title: title.trim(), startsAt: start.toISOString(), endsAt: end.toISOString() }, studentName);
      const next = [...tasks, created].sort((first, second) => new Date(first.startsAt).getTime() - new Date(second.startsAt).getTime());

      setTasks(next);
      Keyboard.dismiss();setTitle('');setSelectedDay(date);setFormOpen(false);
      setNotice(created.reminderId ? (locale === 'ar' ? 'تمت إضافة الجلسة والتنبيه المحلي.' : 'Study session and local reminder added.') : (locale === 'ar' ? 'تمت إضافة الجلسة. فعّل إذن الإشعارات لتصلك التنبيهات.' : 'Session added. Enable notifications to receive reminders.'));
    } catch {
      setNotice(locale === 'ar' ? 'تعذر حفظ الجلسة. حاول مرة أخرى.' : 'We could not save the session. Please try again.');
    }
  }, [date, duration, locale, subject, tasks, time, title,setNotice,setTasks,setTitle,setSelectedDay,setFormOpen]);

  const toggleTask = useCallback(async (task: StudyTask) => {
    const changed = { ...task, completed: !task.completed };
    try { const reminderId = await updateTask(changed); if (!changed.completed) changed.reminderId = reminderId || undefined; } catch { setNotice(locale==='ar'?'تعذر تحديث الجلسة':'Could not update session'); return; }
    if (changed.completed) await removeReminder(task);
    const next = tasks.map((current) => current.id === task.id ? changed : current);

    setTasks(next);
  }, [tasks,locale,setNotice,setTasks]);

  const deleteTask = useCallback(async (task: StudyTask) => {
    try { await updateTask(task,true); } catch { setNotice(locale==='ar'?'تعذر حذف الجلسة':'Could not delete session'); return; }
    await removeReminder(task);
    const next = tasks.filter((current) => current.id !== task.id);

    setTasks(next);
  }, [tasks,locale,setNotice,setTasks]);

  const dayKey=(value:string)=>{const d=new Date(value);return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');};
  const weekEnd=new Date(selectedDay+'T12:00:00');weekEnd.setDate(weekEnd.getDate()+6);
  const visible=tasks.filter(task=>view==='review'?task.completed:view==='day'?dayKey(task.startsAt)===selectedDay:dayKey(task.startsAt)>=selectedDay&&dayKey(task.startsAt)<=dayKey(weekEnd.toISOString()));
  return <AppSurface tabbed><ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    <TitleBar title={t('planner')} icon={artwork.planner}/>
    <View style={styles.segment}><Pill label={locale==='ar'?'خطتي اليومية':'Daily plan'} active={view==='day'} onPress={()=>setView('day')}/><Pill label={locale==='ar'?'الخطة الأسبوعية':'Weekly plan'} active={view==='week'} onPress={()=>setView('week')}/><Pill label={locale==='ar'?'خطة المراجعة':'Review plan'} active={view==='review'} onPress={()=>setView('review')}/></View><Pill label={locale==='ar'?'إحصائياتي':'My statistics'} active={view==='stats'} onPress={()=>setView('stats')}/>
    {view==='stats'?<GlassPanel style={{padding:16,borderRadius:22,gap:13}}><Text style={{color:dark?'#FFFFFF':palette.ink,fontSize:20,fontWeight:'900',textAlign}}>{locale==='ar'?'إنجازاتي الدراسية':'Study achievements'}</Text><View style={{alignItems:'center'}} accessibilityLabel={locale==='ar'?'مخطط نسبة الإنجاز':'Completion chart'}><ProgressRing percent={Math.round(completed/Math.max(tasks.length,1)*100)} scale={1.35}/></View><View style={{height:9,borderRadius:8,backgroundColor:dark?'#454545':'#FBF5EE',overflow:'hidden'}}><View style={{height:9,width:(completed/Math.max(tasks.length,1)*100)+'%',backgroundColor:'#7C6346',borderRadius:8}}/></View><Text style={{color:dark?'#DDDDDD':palette.ink,textAlign}}>{locale==='ar'?'وقت الدراسة المسجّل: ':'Recorded study time: '}{Math.round(tasks.reduce((sum,task)=>sum+(task.studiedSeconds??0),0)/60)} {locale==='ar'?'دقيقة':'min'}</Text>{Array.from(new Set(tasks.map(task=>task.subject))).map(subjectName=>{const items=tasks.filter(task=>task.subject===subjectName);const done=items.filter(task=>task.completed).length;return <View key={subjectName} style={{gap:5}}><Text style={{color:dark?'#FFFFFF':palette.ink,textAlign}}>{subjectName} · {done}/{items.length}</Text><View style={{height:6,backgroundColor:dark?'#454545':'#FBF5EE',borderRadius:5}}><View style={{height:6,width:(done/items.length*100)+'%',backgroundColor:'#7C6346',borderRadius:5}}/></View></View>})}</GlassPanel>:<><GlassPanel style={styles.dateBar}><Pressable accessibilityRole="button" accessibilityLabel="Previous day" onPress={()=>shiftDay(view==='week'?-7:-1)}><Text style={styles.dateArrow}>‹</Text></Pressable><Text style={styles.dateText}>{selectedDay===localDate()?(locale==='ar'?'اليوم: ':'Today: '):''}{new Date(selectedDay+'T12:00:00').toLocaleDateString(locale==='ar'?'ar-EG':'en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric'})}</Text><Pressable accessibilityRole="button" accessibilityLabel="Next day" onPress={()=>shiftDay(view==='week'?7:1)}><Text style={styles.dateArrow}>›</Text></Pressable></GlassPanel>
    {loading?<ActivityIndicator color={palette.blue}/>:!visible.length?<GlassPanel style={styles.emptyPanel}><Text style={styles.empty}>{locale==='ar'?'لا توجد جلسات في هذه الخطة.':'No sessions in this plan.'}</Text></GlassPanel>:visible.map((task) => <GlassPanel key={task.id} style={[styles.task, task.completed && styles.taskDone]}><Pressable accessibilityRole="checkbox" accessibilityState={{ checked: task.completed }} onPress={() => void toggleTask(task)} style={[styles.check, task.completed && styles.checkDone]}><Text style={styles.checkText}>{task.completed ? '✓' : ''}</Text></Pressable><View style={styles.taskCopy}>{!task.completed && <Pressable accessibilityRole="button" onPress={async()=>{try{await timeTask(task,task.timerStarted?'pause':'start');await refresh();}catch{setNotice(locale==='ar'?'تعذر تشغيل المؤقت. أوقف أي جلسة أخرى أولاً.':'Pause any other running session first.');}}}><Text style={{color:palette.blue,fontWeight:'800'}}>{task.timerStarted?(locale==='ar'?'إيقاف مؤقت':'Pause'):(locale==='ar'?'بدء الدراسة':'Start studying')}</Text></Pressable>}<Text style={[styles.taskTitle,{textAlign}]}>{task.subject}</Text><Text style={[styles.taskMeta,{textAlign}]}>{task.title}</Text><Text style={[styles.taskMeta,{textAlign}]}>{displayTime(task.startsAt,locale)} – {new Date(task.endsAt).toLocaleTimeString(locale,{hour:'numeric',minute:'2-digit'})}</Text></View><Image source={artwork.planner} style={styles.taskIcon}/><Pressable accessibilityRole="button" accessibilityLabel={locale === 'ar' ? 'حذف الجلسة' : 'Delete session'} onPress={()=>Alert.alert(locale==='ar'?'حذف الجلسة؟':'Delete session?',task.title,[{text:locale==='ar'?'إلغاء':'Cancel',style:'cancel'},{text:'OK',style:'destructive',onPress:()=>void deleteTask(task)}])} style={styles.delete}><Text style={styles.deleteText}>×</Text></Pressable></GlassPanel>)}
    <JewelButton label={locale==='ar'?'＋  إضافة مهمة جديدة':'＋ Add a study session'} onPress={()=>{setDate(selectedDay);setNotice('');setFormOpen(true);}} style={{alignSelf:'center',minWidth:'73%'}}/></>}
    {notice&&!formOpen?<GlassPanel style={styles.noticePanel}><Text accessibilityRole="alert" style={styles.notice}>{notice}</Text><Pressable accessibilityRole="button" onPress={()=>setNotice('')}><Text style={{color:palette.blue,fontWeight:'900'}}>OK</Text></Pressable></GlassPanel>:null}
    <GlassPanel style={styles.summary}><View style={styles.summaryItem}><Text style={styles.summaryValue}>{upcoming.length}</Text><Text style={styles.summaryLabel}>{locale==='ar'?'جلسات قادمة':'Upcoming'}</Text></View><View style={styles.summaryItem}><Text style={styles.summaryValue}>{completed}</Text><Text style={styles.summaryLabel}>{locale==='ar'?'مهام مكتملة':'Completed'}</Text></View><View style={styles.summaryItem}><Text style={styles.summaryValue}>{Math.round(completed/Math.max(tasks.length,1)*100)}%</Text><Text style={styles.summaryLabel}>{locale==='ar'?'إنجاز':'Progress'}</Text></View></GlassPanel>
  </ScrollView><Modal visible={formOpen} animationType="slide" presentationStyle="fullScreen" onRequestClose={closeForm}><AppSurface><KeyboardFrame onKeyboard={keyboardChanged}><ScrollView ref={formScroll} style={{flex:1}} contentContainerStyle={styles.modalContent} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"><GlassPanel style={styles.form}><View style={styles.modalHead}><Text style={styles.listTitle}>{locale==='ar'?'إضافة مهمة جديدة':'New study session'}</Text><Pressable accessibilityRole="button" onPress={closeForm}><Text style={styles.deleteText}>×</Text></Pressable></View><Text style={[styles.label, { textAlign }]}>{locale === 'ar' ? 'المادة' : 'Subject'}</Text><ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ direction: direction === 'rtl' ? 'rtl' : 'ltr' }} contentContainerStyle={styles.subjects}>{subjects.map((name) => <Chip key={name} label={name} active={subject === name} onPress={() => setSubject(name)} />)}</ScrollView><TextInput onFocus={()=>fieldFocus(100)} value={title} onChangeText={setTitle} placeholder={locale === 'ar' ? 'ماذا ستدرس؟ مثال: قوانين الحركة' : 'What will you study? e.g. Laws of motion'} placeholderTextColor={palette.muted} style={[styles.textInput, { textAlign }]} maxLength={120}/><View style={styles.row}><View style={styles.field}><Text style={[styles.fieldLabel, { textAlign }]}>{locale === 'ar' ? 'التاريخ' : 'Date'}</Text><TextInput onFocus={()=>fieldFocus(230)} value={date} onChangeText={setDate} placeholder="YYYY-MM-DD" placeholderTextColor={palette.muted} style={[styles.textInput, { textAlign: 'center' }]} keyboardType="default"/></View><View style={styles.field}><Text style={[styles.fieldLabel, { textAlign }]}>{locale === 'ar' ? 'الوقت' : 'Time'}</Text><TextInput onFocus={()=>fieldFocus(230)} value={time} onChangeText={setTime} placeholder="HH:MM" placeholderTextColor={palette.muted} style={[styles.textInput, { textAlign: 'center' }]} keyboardType="default"/></View></View><Text style={[styles.fieldLabel, { textAlign }]}>{locale === 'ar' ? 'مدة الجلسة' : 'Session duration'}</Text><View style={styles.durations}>{[45, 60, 90].map((minutes) => <Chip key={minutes} label={`${minutes} ${locale === 'ar' ? 'دقيقة' : 'min'}`} active={duration === minutes} onPress={() => setDuration(minutes)} />)}</View><JewelButton label={locale==='ar'?'إضافة إلى جدولي':'Add to my plan'} onPress={()=>void addTask()}/>{notice?<Text accessibilityRole="alert" style={styles.notice}>{notice}</Text>:null}</GlassPanel></ScrollView></KeyboardFrame></AppSurface></Modal></AppSurface>;
}

function Chip({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) {
 const {dark}=useAppearance();const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;
 return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.chip, active && styles.chipActive]}><Material dark={active} radius={19}/><Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text></Pressable>; }

const baseAppearanceStyles = StyleSheet.create({
  segment:{flexDirection:'row',gap:6},dateBar:{borderRadius:18,flexDirection:'row',justifyContent:'space-between',alignItems:'center',paddingHorizontal:12,paddingVertical:4},dateText:{color:palette.ink,fontSize:13,fontWeight:'900',flex:1,textAlign:'center'},dateArrow:{color:palette.navy,fontSize:28,paddingHorizontal:9},emptyPanel:{borderRadius:17,padding:12},taskIcon:{width:28,height:28,resizeMode:'contain',borderRadius:6},overlay:{flex:1,backgroundColor:'#00000088',justifyContent:'flex-end'},modalContent:{padding:14,paddingTop:20,paddingBottom:36},modalHead:{flexDirection:'row',justifyContent:'space-between',alignItems:'center'},noticePanel:{padding:12,borderRadius:16,flexDirection:'row',gap:8,alignItems:'center'},
  page: { padding: 14, gap: 13, paddingBottom: 36 }, heading: { flexDirection:'row',justifyContent:'space-between',alignItems:'center',...sapphire,borderRadius:22,padding:15 }, eyebrow: { color: '#F0DBC3', fontSize: 13 }, title: { color: palette.white, fontSize: 27, fontWeight: '800', marginTop: 2 }, badge: { borderRadius: 16, backgroundColor: palette.ice, paddingHorizontal: 11, paddingVertical: 8, alignItems: 'center' }, badgeValue: { color: palette.blue, fontSize: 19, fontWeight: '800' }, badgeLabel: { color: palette.muted, fontSize: 10 }, intro: { borderRadius: 15, ...pearlGlass, padding: 13, color: palette.ink, lineHeight: 21 }, form: { ...pearlGlass, gap: 10, borderRadius: 20, borderWidth: 1, borderColor: palette.border, padding: 15 }, label: { color: palette.ink, fontWeight: '800' }, subjects: { gap: 7 }, chip: { ...pearlGlass, borderRadius: 999, borderWidth: 1, borderColor: palette.border, paddingHorizontal: 11, paddingVertical: 8 }, chipActive: { ...sapphire, borderColor: palette.blue }, chipText: { color: palette.ink, fontSize: 12, fontWeight: '700' }, chipTextActive: { color: palette.white }, textInput: { minHeight: 46, borderRadius: 13, ...pearlGlass, color: palette.ink, paddingHorizontal: 12, fontSize: 15 }, row: { flexDirection: 'row', gap: 10 }, field: { flex: 1, gap: 5 }, fieldLabel: { color: palette.muted, fontSize: 12, fontWeight: '700' }, durations: { flexDirection: 'row', gap: 7 }, add: { alignItems: 'center', borderRadius: 14, ...sapphire, paddingVertical: 13, marginTop: 3 }, addText: { color: palette.white, fontWeight: '800' }, notice: { borderRadius: 13, backgroundColor: '#FBF5EE', color: '#7C6346', padding: 12, lineHeight: 20 }, summary: { ...pearlGlass, flexDirection: 'row', borderRadius: 18, overflow: 'hidden', borderWidth: 1, borderColor: palette.border }, summaryItem: { flex: 1, alignItems: 'center', paddingVertical: 13 }, summaryValue: { color: palette.navy, fontWeight: '800', fontSize: 22, textAlign: 'center' }, summaryLabel: { color: palette.muted, fontSize: 11, marginTop: 2, textAlign: 'center' }, listHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 5 }, listTitle: { color: palette.ink, fontSize: 20, fontWeight: '800' }, listCount: { color: palette.blue, fontWeight: '800' }, loading: { alignItems: 'center', paddingVertical: 28 }, empty: { color: palette.muted, paddingVertical: 30, lineHeight: 22 }, task: { ...pearlGlass, flexDirection: 'row', alignItems: 'center', gap: 11, borderRadius: 16, borderWidth: 1, borderColor: palette.border, padding: 13 }, taskDone: { opacity: 0.84 }, check: { width: 26, height: 26, borderRadius: 9, borderWidth: 1, borderColor: '#C3C0BC', alignItems: 'center', justifyContent: 'center' }, checkDone: { backgroundColor: '#F2DFC9', borderColor: '#7C6346' }, checkText: { color: palette.ink, fontWeight: '900' }, taskCopy: { flex: 1 }, taskTitle: { color: palette.ink, fontWeight: '800', fontSize: 15 }, taskMeta: { color: palette.muted, marginTop: 3, fontSize: 12 }, delete: { width: 29, height: 29, borderRadius: 15, backgroundColor: '#FBF5EE', alignItems: 'center', justifyContent: 'center' }, deleteText: { color: '#B14D4D', fontSize: 23, lineHeight: 26 },
});

