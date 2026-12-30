import type { NewStudyTask } from './study-plan';

export type Language = 'ar' | 'en' | 'fr';
export function clean(q: string) {
  return q
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u064B-\u065Fـ]/gu, '')
    .replace(/[أإآ]/gu, 'ا')
    .replace(/[٠-٩]/gu, (x) => String(x.charCodeAt(0) - 1632))
    .replace(/[،؟!?.,…]/gu, ' ')
    .replace(/\s+/gu, ' ')
    .trim();
}
export function appendSegment(previous: string, next: string) {
  const a = previous.trim(),
    b = next.trim();
  if (!a || b.startsWith(a)) return b;
  if (!b || a === b || a.endsWith(' ' + b)) return a;
  return (a + ' ' + b).slice(0, 1100);
}
const subjects: [RegExp, string][] = [
  [/عرب[يى]|arabic|arabe/, 'اللغة العربية'],
  [/انجليز|انكليز|english|anglais/, 'اللغة الإنجليزية'],
  [/فرنسي|french|français/, 'اللغة الفرنسية'],
  [/رياضي|math/, 'الرياضيات'],
  [/فيزيا|physics|physique/, 'الفيزياء'],
  [/كيميا|chemistry|chimie/, 'الكيمياء'],
  [/احياء|بيولوج|biology|biologie/, 'الأحياء'],
  [/جغراف|geograph|géographie/, 'الجغرافيا'],
  [/تاريخ|history|histoire/, 'التاريخ'],
  [/دين|اسلامي/, 'التربية الإسلامية'],
  [/حاسوب|كمبيوتر|computer|informatique/, 'الحاسوب'],
];
const arabicHours = [
  '',
  'واحده?|اولى',
  'اثنين|اتنين|ثانيه|تنتين',
  'ثلاثه?|تلاته?|ثالثه',
  'اربعه?|رابعه',
  'خمسه?|خامسه',
  'سته?|سادسه',
  'سبعه?|سابعه',
  'ثمانيه?|تمانيه?|ثامنه',
  'تسعه?|تاسعه',
  'عشره?|عاشره',
  'احد عشر|حداشر',
  'اثنا عشر|اتناشر',
];
export interface ScheduleDraft {
  subject?: string;
  day?: string;
  hour?: number;
  minute?: number;
  pm?: boolean;
  duration?: number;
}
export function parseSchedule(
  input: string,
  previous: ScheduleDraft = {},
  now = new Date(),
): ScheduleDraft {
  const result = { ...previous };
  let q = clean(input).replace(/ة/g, 'ه');
  const subject = subjects.find(([pattern]) => pattern.test(q));
  if (subject) result.subject = /[a-z]/.test(q) ? q.match(subject[0])![0] : subject[1];
  const tomorrow = /بكره|بكرا|غدا|tomorrow|demain/.test(q);
  const today = /اليوم|today|aujourd/.test(q);
  if (tomorrow !== today) {
    const day = new Date(now);
    day.setDate(day.getDate() + Number(tomorrow));
    result.day = day.toISOString();
  } else if (tomorrow) delete result.day;
  const duration = q.match(
    /(?:لمده |for |pendant )?(?:ساعه ونص(?:ف)?|ساعه وربع|ساعتين|نص(?:ف)? ساعه|ربع ساعه|(?:an?|one) hour and a half|une heure et demie|(?:\d+|one|une) (?:دقيقه|دقايق|ساعات|ساعه|minutes?|hours?|heures?)|لمده ساعه)/,
  );
  if (duration) {
    const d = duration[0];
    const value = Number(d.match(/\d+/)?.[0] ?? 1);
    result.duration = /ساعتين/.test(d)
      ? 120
      : /ونص|half|demie/.test(d)
        ? 90
        : /وربع/.test(d)
          ? 75
          : /نص/.test(d)
            ? 30
            : /ربع/.test(d)
              ? 15
              : /دقيق|دقايق|minute/.test(d)
                ? value
                : value * 60;
    q = q.replace(d, ' ');
  } else if (/(?:^| )ساعه$/.test(q)) {
    result.duration = 60;
    q = q.slice(0, -4);
  }
  const pm = /المسا|مساء|العصر|بالليل|بعد الظهر|\bpm\b|\dpm|evening|soir/.test(q);
  const am = /الصبح|صباح|الصباح|\bam\b|\dam|morning|matin/.test(q);
  if (am !== pm) result.pm = pm;
  else if (am) delete result.pm;
  const time = q.match(/(?:^|\s)(\d{1,2})(?:[:h](\d{2})|h)?(?=\s|am|pm|$)/);
  const word = arabicHours.findIndex(
    (word, i) => i > 0 && new RegExp('(?:^| )(?:ال)?(?:' + word + ')(?: |$)').test(q),
  );
  const hour = time ? Number(time[1]) : word;
  if (hour >= 0) {
    result.hour = hour;
    result.minute = Number(time?.[2] ?? (/ونص/.test(q) ? 30 : /وربع/.test(q) ? 15 : 0));
    if (hour > 12 || hour === 0 || time?.[0].includes('h')) result.pm = hour >= 12;
  }
  return result;
}

export function schedulePreview(
  d: ScheduleDraft,
  lang: Language,
  now = new Date(),
): { reply: string; task?: NewStudyTask } {
  const t = (ar: string, en: string, fr: string) => ({ ar, en, fr })[lang];
  if (!d.subject) return { reply: t('أي مادة؟', 'Which subject?', 'Quelle matière ?') };
  if (!d.day)
    return { reply: t('اليوم أم بكرة؟', 'Today or tomorrow?', 'Aujourd’hui ou demain ?') };
  if (d.hour === undefined || d.hour > 23 || (d.minute ?? 0) > 59)
    return { reply: t('في أي ساعة؟', 'At what time?', 'À quelle heure ?') };
  if (d.pm === undefined)
    return { reply: t('صباحًا أم مساءً؟', 'AM or PM?', 'Le matin ou le soir ?') };
  if (!d.duration || d.duration > 720)
    return { reply: t('كم مدة الجلسة؟', 'For how long?', 'Pour combien de temps ?') };
  const start = new Date(d.day);
  const hour = (d.hour % 12) + (d.pm ? 12 : 0);
  start.setHours(hour, d.minute ?? 0, 0, 0);
  if (!(start > now) || start.getHours() !== hour)
    return {
      reply: t('اختر موعدًا قادمًا.', 'Choose a future time.', 'Choisissez une heure future.'),
    };
  const end = new Date(+start + d.duration * 60000);
  const stamp = (date: Date) =>
    date.toLocaleString(lang, { weekday: 'long', hour: '2-digit', minute: '2-digit' });
  const span = d.subject + ' · ' + stamp(start) + ' – ' + stamp(end);
  return {
    reply: span + ' ' + t('هل أحفظ الجلسة؟', 'Save this session?', 'Enregistrer cette séance ?'),
    task: {
      subject: d.subject,
      title: t('جلسة دراسة', 'Study session', 'Séance de révision'),
      startsAt: start.toISOString(),
      endsAt: end.toISOString(),
    },
  };
}
export function scheduleAction(input: string, ready: boolean) {
  const q = clean(input);
  if (/^(لا|الغ|الغي|الغاء|بلاش|cancel|no|non|annule)$/.test(q)) return 'cancel';
  if (
    ready &&
    /^(نعم|ايوه|ايوا|احفظ|احفظها|اكد|موافق|تمام احفظ|yes|save|confirm|oui|confirme)$/.test(q)
  )
    return 'save';
  return 'update';
}
export function requestsSchedule(q: string) {
  return /(?:اعملي|اعمل|اضف|ضيف|سجل|حدد|انشئ|رتب|حط|احجز|بدي|عايز|جدول).{0,24}(?:جلسه|جلسة|موعد|مهمه|مهمة)|(?:schedule|create|add).*(?:study|session)|(?:planifie|ajoute).*seance|planifie.*séance/.test(
    clean(q),
  );
}
const tools: [RegExp, string][] = [
  [/سؤال اليوم|تحدي اليوم|daily challenge|défi du jour/, 'daily'],
  [/ارشيف|archive/, 'archive'],
  [/اخطائي|دفتر الاخطاء|mistakes|erreurs/, 'mistakes'],
  [/سبوره|سبورة|whiteboard|tableau/, 'board'],
  [/العباقره|عباقرة|عبقري|olympiad|genius|olympiade/, 'genius'],
  [/شفهي|oral/, 'oral'],
  [/مراجعة متباعدة|spaced/, 'spaced'],
  [/خطه انقاذ|خطة انقاذ|rescue/, 'rescue'],
  [/تحدي الوقت|speed test/, 'speed'],
  [/محفوظات|saved/, 'saved'],
  [/تقرير اسبوعي|weekly report|rapport hebdomadaire/, 'report'],
  [/راجع لي|مراجعه|مراجعة|review|révision/, 'review'],
  [/لخص|تلخيص|summari[sz]e|résume/, 'summary'],
  [/^(?:افتح |ممكن )?(?:حل |حللي|حلي |solve|résous)/, 'exercise'],
  [/^(?:افتح |ممكن )?(?:اشرح|شرح |explain|explique)/, 'lesson'],
  [/افتح (?:معلمك|المعلم|المحادثة)|open tutor|ouvre le tuteur/, 'chat'],
];
export function voiceTool(input: string, examPending = false) {
  const q = clean(input);
  if (
    /^(?:عيد|اعد|اشرح (?:اكثر|ابسط|تاني|بطريقة|من جديد)|explain (?:again|more)|réexplique)/.test(q)
  )
    return '';
  const tool = tools.find(([pattern]) => pattern.test(q))?.[1];
  if (tool) return tool;
  if (examPending || /امتحني|اختبرني|امتحان|اختبار|quiz|test me|exam|interroge/.test(q)) {
    if (/طويل|كامل|15|long|complet/.test(q)) return 'long';
    if (/قصير|سريع|(?:^| )3(?: |$)|short|court/.test(q)) return 'short';
    return 'ask';
  }
  return '';
}
