import {Redirect, useFocusEffect} from 'expo-router';
import {useCallback, useState} from 'react';
import {ActivityIndicator, ScrollView, View} from 'react-native';
import {AppSurface, GlassPanel} from '../components/AppSurface';
import {TitleBar, artwork} from '../components/Premium';
import {Text} from '../components/Typography';
import {useAppearance} from '../lib/appearance';
import {useAuth} from '../lib/auth';
import {useLocale} from '../lib/locale';
import {loadStudyTasks, type StudyTask} from '../lib/study-plan';

export default function Statistics() {
  const {session,ready}=useAuth();
  const {locale}=useLocale();
  const {dark}=useAppearance();
  const ar=locale==='ar';
  const [tasks,setTasks]=useState<StudyTask[]>();
  const [failed,setFailed]=useState(false);
  const [asOf,setAsOf]=useState(0);
  useFocusEffect(useCallback(()=>{
    let active=true;
    setTasks(undefined);
    setFailed(false);setAsOf(Date.now());
    if(session) void loadStudyTasks().then(data=>{if(active)setTasks(data);})
      .catch(()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[session]));
  if(ready&&!session)return <Redirect href="/sign-in"/>;
  const completed=tasks?.filter(task=>task.completed).length??0;
  const seconds=tasks?.reduce((total,t)=>total+(t.studiedSeconds??0)+(t.timerStarted?Math.max(0,(asOf-Date.parse(t.timerStarted))/1000):0),0)??0;
  const rows=tasks?.length?[
    [ar?'الجلسات المجدولة':'Scheduled sessions',tasks.length],
    [ar?'الجلسات المكتملة':'Completed sessions',completed],
    [ar?'دقائق الدراسة':'Study minutes',Math.floor(seconds/60)],
    [ar?'نسبة الإنجاز':'Completion',Math.round(100*completed/tasks.length)+'%'],
  ]:[];
  const ink=dark?'#FFFFFF':'#161616';
  return <AppSurface><TitleBar title={ar?'إحصائياتي':'My statistics'} icon={artwork.stats}/>
    <ScrollView contentContainerStyle={{padding:18,gap:12}}>
      {!tasks&&!failed&&<ActivityIndicator/>}
      {failed&&<Text style={{color:ink}}>{ar?'تعذّر تحميل الإحصائيات.':'Statistics could not be loaded.'}</Text>}
      {rows.map(([label,value])=><GlassPanel key={label} style={{padding:16}}>
        <View style={{flexDirection:'row',justifyContent:'space-between'}}>
          <Text style={{color:ink}}>{label}</Text><Text style={{color:ink,fontWeight:'800'}}>{value}</Text>
        </View></GlassPanel>)}
    </ScrollView></AppSurface>;
}
