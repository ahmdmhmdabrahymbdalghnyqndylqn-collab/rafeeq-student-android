import {useProtected} from '../lib/protected';
import {useLocale} from '../lib/locale';
import {PearlBot} from './PearlBot';
import {Ring} from './Achievements';
import { Text } from './Typography';
import { useAppearance, nightStyles } from '../lib/appearance';
import { examClock } from '../lib/exam-timing';
import { useEffect, useState } from 'react';
import { examHtml } from '../lib/exam-pdf';
import * as Print from 'expo-print';
import { Alert, Platform, Pressable, View, ScrollView, Modal, StyleSheet } from 'react-native';
import { AppSurface, GlassPanel, Material, palette, pearlGlass } from './AppSurface';
import { JewelButton, TitleBar } from './Premium';
import { freshQuizQuestions, quizReport, type QuizQuestion } from '../lib/interactive-exam';
export function InteractiveExam({
  questions, topic,
  locale,
  submitted,
  generating = false,
  target = questions.length,
  deadline, draft={}, onStart, onAnswer, expired,
  onSubmit,
}: {
  questions: QuizQuestion[];
  topic?: string;
  generating?: boolean;
  target?: number;
  locale: 'ar' | 'en';
  submitted?: Record<number, number>;
  deadline?: number;
  expired?: boolean;
  draft?: Record<number,number>;
  onStart: () => void;
  onAnswer: (index:number, answer:number) => void;
  onSubmit: (answers: Record<number, number>, report: string) => void;
}) {
  const { dark } = useAppearance();
  const s = dark ? nightStyles(baseStyles) : baseStyles;

  const ar = locale === 'ar';
  const {french}=useLocale();
  const [open, setOpen] = useState(false);
  const [,tick]=useState(0);
  const review=!!submitted;
  useProtected(!review);
  useEffect(()=>{
    if(review||!deadline)return;
    const interval=setInterval(()=>tick(previous=>previous+1),1000);
    return ()=>clearInterval(interval);
  },[review,deadline]);
  const [index, setIndex] = useState(0);

  const count = questions.length;
  const score = questions.filter((q, i) => submitted?.[i] === q.correct).length;
  const mistakes=questions.flatMap((question,i)=>submitted?.[i]===question.correct?[]:[i]);
  const missing=questions.findIndex((_,i)=>draft[i]===undefined);
  const q = questions[index];
  if (!count || !q) return null;
  if (generating || count !== target || freshQuizQuestions([],questions,target).length !== target) {
    return <GlassPanel style={s.card}><Text style={s.copy}>
      {ar ? 'الامتحان غير مكتمل' : (french?'Examen incomplet':'Exam incomplete')} · {count} / {target}
    </Text></GlassPanel>;
  }
  async function exportExam(){
    try {
      const html=examHtml({questions,topic,submitted,language:french?'fr':locale});
      if(Platform.OS==='web'){
        const tab=window.open('','_blank');
        if(!tab)throw Error('Print window unavailable');
        tab.opener=null;
        tab.document.write(html);
        tab.document.close();
        await tab.document.fonts.ready;
        tab.print();
      }else{
        // Android's print dialog offers Save as PDF without broad storage access.
        await Print.printAsync({html});
      }
    } catch {
      Alert.alert('PDF',ar?'تعذّر فتح نافذة الحفظ. تحقّق من خدمة الطباعة.':french?'Impression indisponible.':'Unable to open print settings.');
    }
  }
  const pdfButton=<Pressable accessibilityRole="button"
    accessibilityLabel={ar?'حفظ الامتحان بصيغة PDF':french?'Enregistrer en PDF':'Save exam as PDF'}
    onPress={()=>void exportExam()} style={({pressed})=>({opacity:pressed ? 0.65 : 1,minHeight:44,minWidth:70,alignItems:'center',justifyContent:'center',borderRadius:22,borderWidth:1,borderColor:dark?'#D0A676':'#AF844F',backgroundColor:dark?'#54381F':'#FFF6E6'})}>
    <Text style={{fontSize:14,fontWeight:'800',color:dark?'#FFE7BA':'#613D13'}}>↓ PDF</Text>
  </Pressable>;
  return (
    <GlassPanel style={s.card}>
      <View style={s.pdfRow}>
      <Text style={[s.title,{flex:1}]}>
        {submitted
          ? ar
            ? 'نتيجة الامتحان'
            : (french?'Résultat':'Exam result')
          : ar
            ? 'امتحان تفاعلي'
            : (french?'Examen interactif':'Interactive exam')}
      </Text>
      {review&&pdfButton}
      </View>
      <Text style={s.copy}>
        {submitted
          ? score + (ar?' من ':(french?' sur ':' of ')) + count
          : ar
            ? 'أجب أولاً، ثم تحصل على التصحيح الكامل.'
            : (french?'Réponds pour voir la correction.':'Answer first, then get your full correction.')}
      </Text>
      <Text style={s.copy}>{expired?(ar?'انتهى الوقت':(french?'Temps écoulé':'Time expired')):review?
        (ar?'عدد الأخطاء: ':(french?'Erreurs : ':'Mistakes: '))+mistakes.length:deadline?
        (ar?'الوقت المتبقي: ':(french?'Temps restant : ':'Time left: '))+examClock(deadline):
        (ar?'دقيقة لكل سؤال · المدة الإجمالية ':(french?'Une minute par question · ':'One minute per question · '))+count+(ar?' دقيقة':(french?' minutes au total':' minutes total'))}</Text>
      <JewelButton
        label={
          submitted
            ? ar
              ? 'مراجعة الإجابات'
              : (french?'Voir les réponses':'Review answers')
            : deadline ? (ar?'متابعة الامتحان':(french?'Reprendre':'Resume exam')) : ar
              ? 'ابدأ الامتحان'
              : (french?'Commencer':'Start exam')
        }
        onPress={() => {
          setIndex(!review&&missing>=0?missing:0);
          if(!review&&!deadline)onStart();
          setOpen(true);
        }}
      />
      {review&&mistakes.length>0&&<JewelButton label={ar?'مراجعة أخطائي':(french?'Revoir mes erreurs':'Review mistakes')} onPress={()=>{setIndex(mistakes[0]!);setOpen(true);}}/>}
      <Modal visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <AppSurface>
          <View style={s.page}>
            <TitleBar
              title={
                review
                  ? ar
                    ? 'نتيجة الامتحان'
                    : (french?'Résultat':'Exam result')
                  : ar
                    ? 'امتحان تفاعلي'
                    : (french?'Examen interactif':'Interactive exam')
              }
              onBack={() => setOpen(false)}
            />
            <View style={s.pdfRow}>
            <Text style={[s.heroText,{flex:1}]}>{review? (ar?'المراجعة':french?'Correction':'Review') : deadline&&<>{ar?'الوقت المتبقي: ':(french?'Temps restant : ':'Time left: ')}{examClock(deadline)}</>}</Text>
            {review&&pdfButton}
            </View>
            <ScrollView key={index} contentContainerStyle={{ gap: 12, paddingBottom: 12 }}>
              {!review && (
                <View style={s.hero}>
                  <PearlBot size={82} mood="thinking"/>
                  <Text style={s.heroText}>{ar ? 'اختبار تفاعلي' : (french?'Examen interactif':'Interactive exam')}</Text>
                </View>
              )}
              {review && (
                <GlassPanel style={s.card}>
                  <View style={{alignItems:'center'}}><PearlBot size={80} mood={score===count?'win':score>=count/2?'happy':'encourage'}/></View>
                  <View style={{alignItems:'center',gap:4}}><Ring value={Math.round(100*score/count)}/><Text style={s.title}>{score}{ar?' من ':(french?' sur ':' of ')}{count}</Text></View>
                  <Text style={s.copy}>
                    {ar ? 'صحيحة: ' : (french?'Correctes : ':'Correct: ')}
                    {score} · {ar ? 'خاطئة: ' : (french?'Erreurs : ':'Wrong: ')}
                    {count - score}
                  </Text>
                </GlassPanel>
              )}
              <GlassPanel style={s.card}>
                <Text style={s.copy}>
                  {index + 1}{ar?' من ':(french?' sur ':' of ')}{count}
                </Text>
                <View style={s.track}>
                  <View style={[s.fill, { width: ((index + 1) / count) * 100 + '%' }]}>
                    <Material gold radius={5} />
                  </View>
                </View>
                {!review&&deadline&&<Text selectable={false} style={[s.copy,{opacity:0.65,textAlign:index%2?'left':'right'}]}>رفيق · {deadline.toString(36).slice(-6)}</Text>}
                <Text selectable={false} style={s.title}>{q.prompt}</Text>
                {q.options.map((option, i) => {
                  const selected = (review ? submitted : draft)?.[index] === i;
                  const good = review && q.correct === i;
                  const wrong = review && selected && !good;
                  return (
                    <Pressable
                      key={i}
                      accessibilityRole="radio"
                      accessibilityState={{ checked: selected, disabled: review }}
                      disabled={review}
                      onPress={() => onAnswer(index,i)}
                      style={[
                        s.option,
                        good
                          ? { backgroundColor:dark?'#064947':'#DCF3E2', borderColor: '#469C60' }
                          : wrong
                            ? { backgroundColor:dark?'#5A253F':'#FCE1E0', borderColor: '#BC4C4C' }
                            : selected
                              ? { backgroundColor: '#E1B584', borderColor: '#9E7241' }
                              : null,
                      ]}
                    >
                      {!review && selected && <Material gold radius={14} />}
                      <Text style={[s.copy, good?{color:dark?'#A6FFE0':'#075333'}:wrong?{color:dark?'#FFD2D7':'#922039'}:!review && selected ? { color: '#3A2813' } : null]}>
                        {good ? '✓ ' : wrong ? '✗ ' : selected ? '◉ ' : '○ '}
                        {option}
                      </Text>
                    </Pressable>
                  );
                })}
                {review&&submitted?.[index]===undefined&&<Text style={s.copy}>{ar?'لم تجب عن هذا السؤال':(french?'Sans réponse':'You left this unanswered')}</Text>}
                {review && (
                  <Text style={{ color:dark?'#90F6D9':'#075333',fontSize:16,lineHeight:26, fontWeight: '800' }}>
                    {ar ? 'الإجابة الصحيحة: ' : (french?'Bonne réponse : ':'Correct answer: ')}
                    {q.options[q.correct]}
                    {q.explanation ? '\n' + q.explanation : ''}
                  </Text>
                )}
              </GlassPanel>
            </ScrollView>
            <View style={s.row}>
              <JewelButton
                label={ar ? 'السابق' : (french?'Précédent':'Previous')}
                disabled={index === 0}
                onPress={() => setIndex((i) => i - 1)}
                style={{ flex: 1 }}
              />
              <JewelButton
                label={!review&&index===count-1&&missing>=0?(ar?'السؤال المتبقي':(french?'Sans réponse':'Unanswered')):ar?'التالي':(french?'Suivant':'Next')}
                disabled={index===count-1&&(review||missing<0||missing===index)}
                onPress={() => setIndex((i) => i===count-1?missing:i+1)}
                style={{ flex: 1 }}
              />
            </View>
            {review&&mistakes.length>0&&<JewelButton label={ar?'الخطأ التالي':(french?'Erreur suivante':'Next mistake')} onPress={()=>setIndex(mistakes.find(i=>i>index)??mistakes[0]!)}/>}
            {!review && (
              <JewelButton
                label={
                  (ar ? 'إنهاء وتصحيح' : (french?'Terminer et corriger':'Submit and grade')) +
                  ' · ' +
                  Object.keys(draft).length +
                  (ar?' من ':(french?' sur ':' of ')) +
                  count
                }
                disabled={generating || Object.keys(draft).length !== count}
                onPress={() => {
                  onSubmit(draft, quizReport(questions, draft, ar));

                  setIndex(0);
                }}
              />
            )}
          </View>
        </AppSurface>
      </Modal>
    </GlassPanel>
  );
}
const baseStyles = StyleSheet.create({
  page: { flex: 1, padding: 12, gap: 10 },
  card: { padding: 14, borderRadius: 17, gap: 10 },
  pdfRow: {flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8},
  title: { fontSize: 17, fontWeight: '800', color: palette.ink, lineHeight: 25 },
  copy: { fontSize: 14, color: palette.ink, lineHeight: 21 },
  hero: { alignItems: 'center', gap: 4, paddingVertical: 6 },
  heroText: { fontSize: 17, fontWeight: '900', color: palette.ink },
  scoreRing: {
    width: 116,
    height: 116,
    alignSelf: 'center',
    alignItems: 'center',
    justifyContent: 'center',
  },
  score: { fontSize: 25, fontWeight: '900', color: '#FFFFFF', textAlign: 'center' },
  track: { height: 9, backgroundColor: '#E5E3E1', borderRadius: 5, overflow: 'hidden' },
  fill: { height: 9, backgroundColor: palette.gold, borderRadius: 5 },
  option: { ...pearlGlass, padding: 13, borderRadius: 14 },
  row: { flexDirection: 'row', gap: 8 },
});
