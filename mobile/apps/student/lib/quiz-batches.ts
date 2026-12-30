// Reserve places before each request so the last two workers cannot overfetch.
export async function runQuizBatches(
  count: number,
  ready: () => number,
  attempts: number,
  load: (batch: number, wanted: number) => Promise<void>,
  concurrency:1|2=2,
) {
  let next = 0;
  let reserved = 0;
  let stopped = false;
  async function worker() {
    while (!stopped && next < attempts) {
      const wanted = Math.min(3, count - ready() - reserved);
      if (wanted <= 0) return;
      reserved += wanted;
      try {
        await load(next++, wanted);
      } catch (error) {
        stopped = true;
        throw error;
      } finally {
        reserved -= wanted;
      }
    }
  }
  const results = await Promise.allSettled(Array.from({length:concurrency},()=>worker()));
  for (const result of results) if (result.status === 'rejected') throw result.reason;
}

const focuses = [
  ['تحليل حالة غير مألوفة', 'Analyze an unfamiliar scenario'],
  ['تطبيق متعدد الخطوات', 'Apply several reasoning steps'],
  ['المقارنة والاستنتاج', 'Compare and infer'],
  ['توقّع أثر تغيير شرط', 'Predict the effect of changing a condition'],
  ['كشف خطأ في الاستدلال', 'Identify a flaw in an argument'],
  ['تقييم الأدلة', 'Evaluate evidence'],
  ['الربط بين مفهومين', 'Connect two concepts'],
  ['اختيار التفسير الأقوى', 'Select the strongest explanation'],
  ['تمييز السبب عن النتيجة', 'Separate cause and effect'],
] as const;

export function quizFocus(batch: number, ar: boolean, difficult: boolean) {
  const skill = focuses[batch % focuses.length]!;
  if (!difficult) return skill[ar ? 0 : 1];
  return ar
    ? 'مستوى متقدم جدًا. ابنِ كل سؤال على حالة جديدة تتطلب خطوتين مترابطتين على الأقل، وبدائل متقاربة تمثل أخطاء استدلال مختلفة. وضّح سبب صحة الجواب ولا تسأل عن الحفظ. ركّز على ' + skill[0]
    : 'Very advanced. Use a new case requiring at least two linked inferences per question. Base close distractors on distinct reasoning errors. Justify the single correct choice. Avoid recall. ' + skill[1];
}
