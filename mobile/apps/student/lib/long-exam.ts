export type ExamPair = { question: string; answer: string };
const digits = (value: string) => value.replace(/[٠-٩۰-۹]/gu, c => String(c.charCodeAt(0) - (c >= '۰' ? 1776 : 1632)));
export function requestedExamCount(value: string, fallback = 0): number {
  const text = digits(value);
  if (!/(?:امتحان|اختبار|أسئلة|اسئلة|سؤال|exam|quiz|questions?)/iu.test(text)) return fallback;
  if (/(?:حل|جاوب|أجب|answer|solve)\s+(?:هذا|هذه|the|this)?\s*(?:امتحان|اختبار|exam|quiz)/iu.test(text)) return fallback;
  const match = text.match(/(\d{1,3})\s*(?:سؤال(?:ا|اً)?|أسئلة|اسئلة|questions?|[- ]question)/iu);
  if (match) return Math.min(60, Math.max(1, Number(match[1])));
  if (/(?:طويل|مطول|شامل|long|comprehensive)/iu.test(text)) return 15;
  return fallback;
}
export function examBatchPrompt(original: string, count: number, start: number, previous: ExamPair[], locale: 'ar'|'en') {
  const used = previous.slice(-5).map(x=>x.question.slice(0,70)).join(' | ');
  const prompt = locale === 'ar'
    ? 'هذه دفعة فقط من امتحان أطول. اكتب '+count+' أسئلة جديدة بدءًا من '+start+'. لكل سؤال اكتب سؤال: ثم نص السؤال، والخيارات إن طُلبت، ثم الإجابة: ثم الإجابة الصحيحة. لا مقدمة. اختصر كي تكتمل كل الإجابات. لا تكرر: '+used
    : 'This is one batch of a longer exam. Write exactly '+count+' new questions starting at '+start+'. Use Question: then the question and any requested options, then Answer: followed by the correct answer. No introduction. Keep each pair concise and complete. Avoid repeating: '+used;
  return (original.slice(0,450)+'\n'+prompt).slice(0,1100);
}
export function examPairs(raw: string): ExamPair[] {
  const clean = digits(raw).replace(/\*\*|__|^#{1,6}\s*/gmu, '').trim();
  const parts = clean.split(/^\s*(?:[-•]\s*)?(?:\d{1,3}[.)-]\s*)?(?:سؤال|السؤال|س(?=\s*\d)|Question|Q)\s*(?:\d{1,3})?\s*[:：-]\s*/gimu).slice(1);
  const result: ExamPair[] = [];
  for (const part of parts) {
    const pair = part.split(/(?:^|\n)\s*(?:الإجابة(?: الصحيحة)?|الاجابة(?: الصحيحة)?|إجابة|اجابة|الجواب|Answer|A)\s*[:：-]\s*/iu);
    const q = pair[0]?.trim(), a = pair[1]?.trim();
    if (q && a) result.push({question:q,answer:a});
  }
  if (result.length) return result;
  // Some models use numbered questions followed by a separate answer key.
  const sections = clean.split(/(?:^|\n)\s*(?:مفتاح الإجابة|مفتاح الاجابة|الإجابات|الاجابات|Answer key|Answers)\s*[:：]?\s*/iu);
  if (sections.length < 2) return [];
  const parse = (s:string) => [...s.matchAll(/^\s*(\d{1,3})[.)-]\s*([\s\S]*?)(?=^\s*\d{1,3}[.)-]\s*|(?![\s\S]))/gmu)].map(m=>({n:m[1],v:m[2]?.trim()||''}));
  const answers = new Map(parse(sections[1]||'').map(x=>[x.n,x.v]));
  return parse(sections[0]||'').flatMap(x=>x.v&&answers.get(x.n)?[{question:x.v,answer:answers.get(x.n)!}]:[]);
}
export function uniquePairs(old: ExamPair[], next: ExamPair[]): ExamPair[] {
  const key = (v:string) => v.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  const known = new Set(old.map(x=>key(x.question)));
  return next.filter(x=>{const id=key(x.question);if(!id||known.has(id))return false;known.add(id);return true;});
}
export function formatExam(pairs: ExamPair[], locale:'ar'|'en') {
  return pairs.map((pair,i)=>locale==='ar'?'سؤال '+(i+1)+': '+pair.question+'\nالإجابة: '+pair.answer:'Question '+(i+1)+': '+pair.question+'\nAnswer: '+pair.answer).join('\n\n');
}
