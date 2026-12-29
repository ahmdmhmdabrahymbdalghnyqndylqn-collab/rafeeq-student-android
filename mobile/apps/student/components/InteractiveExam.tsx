import {Ring} from './Achievements';
import { Text } from './Typography';
import { useAppearance, nightStyles } from '../lib/appearance';
import { examClock } from '../lib/exam-timing';
import { useEffect, useState } from 'react';
import { Pressable, View, ScrollView, Modal, StyleSheet, Image } from 'react-native';
import { AppSurface, GlassPanel, Material, palette, pearlGlass } from './AppSurface';
import { JewelButton, TitleBar } from './Premium';
import { freshQuizQuestions, quizReport, type QuizQuestion } from '../lib/interactive-exam';
export function InteractiveExam({
  questions,
  locale,
  submitted,
  generating = false,
  target = questions.length,
  deadline, draft={}, onStart, onAnswer, expired,
  onSubmit,
}: {
  questions: QuizQuestion[];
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
  const [open, setOpen] = useState(false);
  const [,tick]=useState(0);
  const review=!!submitted;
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
      {ar ? 'الامتحان غير مكتمل' : 'Exam incomplete'} · {count} / {target}
    </Text></GlassPanel>;
  }
  return (
    <GlassPanel style={s.card}>
      <Text style={s.title}>
        {submitted
          ? ar
            ? 'نتيجة الامتحان'
            : 'Exam result'
          : ar
            ? 'امتحان تفاعلي'
            : 'Interactive exam'}
      </Text>
      <Text style={s.copy}>
        {submitted
          ? score + (ar?' من ':' of ') + count
          : ar
            ? 'أجب أولاً، ثم تحصل على التصحيح الكامل.'
            : 'Answer first, then get your full correction.'}
      </Text>
      <Text style={s.copy}>{expired?(ar?'انتهى الوقت':'Time expired'):review?
        (ar?'عدد الأخطاء: ':'Mistakes: ')+mistakes.length:deadline?
        (ar?'الوقت المتبقي: ':'Time left: ')+examClock(deadline):
        (ar?'دقيقة لكل سؤال · المدة الإجمالية ':'One minute per question · ')+count+(ar?' دقيقة':' minutes total')}</Text>
      <JewelButton
        label={
          submitted
            ? ar
              ? 'مراجعة الإجابات'
              : 'Review answers'
            : deadline ? (ar?'متابعة الامتحان':'Resume exam') : ar
              ? 'ابدأ الامتحان'
              : 'Start exam'
        }
        onPress={() => {
          setIndex(!review&&missing>=0?missing:0);
          if(!review&&!deadline)onStart();
          setOpen(true);
        }}
      />
      {review&&mistakes.length>0&&<JewelButton label={ar?'مراجعة أخطائي':'Review mistakes'} onPress={()=>{setIndex(mistakes[0]!);setOpen(true);}}/>}
      <Modal visible={open} animationType="fade" onRequestClose={() => setOpen(false)}>
        <AppSurface>
          <View style={s.page}>
            <TitleBar
              title={
                review
                  ? ar
                    ? 'نتيجة الامتحان'
                    : 'Exam result'
                  : ar
                    ? 'امتحان تفاعلي'
                    : 'Interactive exam'
              }
              onBack={() => setOpen(false)}
            />
            {!review&&deadline&&<Text style={s.heroText}>{ar?'الوقت المتبقي: ':'Time left: '}{examClock(deadline)}</Text>}
            <ScrollView key={index} contentContainerStyle={{ gap: 12, paddingBottom: 12 }}>
              {!review && (
                <View style={s.hero}>
                  <Image
                    source={require('../assets/pearl/bot.png')}
                    style={{ width: 105, height: 82, resizeMode: 'contain' }}
                  />
                  <Text style={s.heroText}>{ar ? 'اختبار تفاعلي' : 'Interactive exam'}</Text>
                </View>
              )}
              {review && (
                <GlassPanel style={s.card}>
                  <View style={{alignItems:'center',gap:4}}><Ring value={Math.round(100*score/count)}/><Text style={s.title}>{score}{ar?' من ':' of '}{count}</Text></View>
                  <Text style={s.copy}>
                    {ar ? 'صحيحة: ' : 'Correct: '}
                    {score} · {ar ? 'خاطئة: ' : 'Wrong: '}
                    {count - score}
                  </Text>
                </GlassPanel>
              )}
              <GlassPanel style={s.card}>
                <Text style={s.copy}>
                  {index + 1}{ar?' من ':' of '}{count}
                </Text>
                <View style={s.track}>
                  <View style={[s.fill, { width: ((index + 1) / count) * 100 + '%' }]}>
                    <Material gold radius={5} />
                  </View>
                </View>
                <Text style={s.title}>{q.prompt}</Text>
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
                {review&&submitted?.[index]===undefined&&<Text style={s.copy}>{ar?'لم تجب عن هذا السؤال':'You left this unanswered'}</Text>}
                {review && (
                  <Text style={{ color:dark?'#90F6D9':'#075333',fontSize:16,lineHeight:26, fontWeight: '800' }}>
                    {ar ? 'الإجابة الصحيحة: ' : 'Correct answer: '}
                    {q.options[q.correct]}
                    {q.explanation ? '\n' + q.explanation : ''}
                  </Text>
                )}
              </GlassPanel>
            </ScrollView>
            <View style={s.row}>
              <JewelButton
                label={ar ? 'السابق' : 'Previous'}
                disabled={index === 0}
                onPress={() => setIndex((i) => i - 1)}
                style={{ flex: 1 }}
              />
              <JewelButton
                label={!review&&index===count-1&&missing>=0?(ar?'السؤال المتبقي':'Unanswered'):ar?'التالي':'Next'}
                disabled={index===count-1&&(review||missing<0||missing===index)}
                onPress={() => setIndex((i) => i===count-1?missing:i+1)}
                style={{ flex: 1 }}
              />
            </View>
            {review&&mistakes.length>0&&<JewelButton label={ar?'الخطأ التالي':'Next mistake'} onPress={()=>setIndex(mistakes.find(i=>i>index)??mistakes[0]!)}/>}
            {!review && (
              <JewelButton
                label={
                  (ar ? 'إنهاء وتصحيح' : 'Submit and grade') +
                  ' · ' +
                  Object.keys(draft).length +
                  (ar?' من ':' of ') +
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
