import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';

const corsHeaders = {
  'access-control-allow-origin': '*',
  'access-control-allow-headers': 'authorization, x-client-info, apikey, content-type',
  'content-type': 'application/json; charset=utf-8',
};
const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;

type GeneratedQuestion = { prompt: string; options: string[]; answerIndex: number };
function reply(value: unknown, status = 200) {
  return new Response(JSON.stringify(value), { status, headers: corsHeaders });
}
function readRoomId(value: unknown): string | null {
  return typeof value === 'string' && uuidPattern.test(value) ? value : null;
}
async function sha256(value: string): Promise<string> {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response(null, { headers: corsHeaders });
  if (request.method !== 'POST') return reply({ error: 'Method not allowed.' }, 405);
  const url = Deno.env.get('SUPABASE_URL');
  const anonKey = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const generatorUrl =
    Deno.env.get('COMPETITION_GENERATOR_URL') ??
    'https://rafeeq-private-teacher.ahmdmhmdabrahymbdalghnyqndylqn.workers.dev/competition';
  const generatorKey = Deno.env.get('COMPETITION_GENERATOR_KEY');
  if (!url || !anonKey || !serviceRoleKey)
    return reply({ error: 'Competition service is not configured.' }, 503);
  const authorization = request.headers.get('Authorization') ?? '';
  const userClient = createClient(url, anonKey, {
    global: { headers: { Authorization: authorization } },
  });
  const { data: auth, error: authError } = await userClient.auth.getUser();
  if (authError || !auth.user) return reply({ error: 'Authentication is required.' }, 401);
  let body: { roomId?: unknown };
  try {
    body = await request.json();
  } catch {
    return reply({ error: 'Invalid JSON body.' }, 400);
  }
  const roomId = readRoomId(body.roomId);
  if (!roomId) return reply({ error: 'Invalid room id.' }, 400);
  const { data: player } = await userClient
    .from('competition_players')
    .select('room_id')
    .eq('room_id', roomId)
    .eq('user_id', auth.user.id)
    .maybeSingle();
  if (!player) return reply({ error: 'Only a competition player can prepare this room.' }, 403);

  const admin = createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: room, error: roomError } = await admin
    .from('competition_rooms')
    .select(
      'id, subject_id, match_scope, difficulty, max_questions, unit_label, lesson_label, status, question_generation_started_at',
    )
    .eq('id', roomId)
    .maybeSingle();
  if (roomError || !room) return reply({ error: 'Competition room was not found.' }, 404);
  if (room.status !== 'active') return reply({ error: 'Competition is not active yet.' }, 409);
  const { count: existingCount } = await admin
    .from('competition_questions')
    .select('id', { count: 'exact', head: true })
    .eq('room_id', roomId);
  if ((existingCount ?? 0) > 0) return reply({ state: 'ready' });
  if (room.question_generation_started_at) return reply({ state: 'preparing' }, 202);

  const { data: claimed } = await admin
    .from('competition_rooms')
    .update({
      question_generation_started_at: new Date().toISOString(),
      question_generation_error: null,
    })
    .eq('id', roomId)
    .eq('status', 'active')
    .is('question_generation_started_at', null)
    .select('id, subject_id, match_scope, difficulty, max_questions, unit_label, lesson_label')
    .maybeSingle();
  if (!claimed) return reply({ state: 'preparing' }, 202);

  try {
    let subject = '';
    let subjects: string[] = [];
    if (claimed.subject_id) {
      const { data, error } = await admin.from('subjects').select('name_ar')
        .eq('id', claimed.subject_id).maybeSingle();
      if (error || !data?.name_ar?.trim()) throw new Error('Subject unavailable');
      subject = data.name_ar.trim();
    } else {
      const { data, error } = await admin.rpc('competition_shared_subject_names', {
        requested_room_id: roomId,
      });
      if (error || !data?.length) throw new Error('Shared curriculum unavailable');
      subjects = data.map((row: { name_ar: string }) => row.name_ar.trim()).filter(Boolean);
      if (!subjects.length) throw new Error('Shared curriculum unavailable');
    }
    const {data:participants,error:participantError}=await admin.from('competition_players').select('user_id').eq('room_id',roomId);if(participantError)throw participantError;
    const ids=(participants??[]).map(p=>p.user_id);let avoidQuestions:string[]=[];
    if(ids.length){const {data:prior,error:priorError}=await admin.from('competition_players').select('room_id').in('user_id',ids).neq('room_id',roomId).order('joined_at',{ascending:false}).limit(100);if(priorError)throw priorError;const roomIds=[...new Set((prior??[]).map(p=>p.room_id))];if(roomIds.length){const {data:recent,error:recentError}=await admin.from('competition_rooms').select('id').in('id',roomIds).eq('difficulty',claimed.difficulty).order('finished_at',{ascending:false,nullsFirst:false}).limit(8);if(recentError)throw recentError;const recentIds=(recent??[]).map(r=>r.id);if(recentIds.length){const {data:past,error:pastError}=await admin.from('competition_questions').select('prompt').in('room_id',recentIds).limit(100);if(pastError)throw pastError;avoidQuestions=(past??[]).map(q=>q.prompt);}}}
    const normalize=(v:string)=>v.normalize('NFKC').toLowerCase().replace(/[\u064b-\u065f\u0640]/gu,'').replace(/[أإآ]/gu,'ا').replace(/[^\p{L}\p{N}]/gu,'');
    const priorKeys=new Set(avoidQuestions.map(normalize));
    let questions:GeneratedQuestion[]=[];
    for(let attempt=0;attempt<2;attempt++){
      const generator=await fetch(generatorUrl,{
        method:'POST',
        headers:{'content-type':'application/json',authorization,...(generatorKey?{'x-rafeeq-competition-key':generatorKey}:{})},
        signal:AbortSignal.timeout(45000),
        body:JSON.stringify({roomId,subject,subjects,unit:claimed.unit_label,lesson:claimed.lesson_label,difficulty:claimed.difficulty,questionCount:claimed.max_questions,avoidQuestions:avoidQuestions.slice(0,40)}),
      });
      const generated=await generator.json().catch(()=>null);
      const candidate:GeneratedQuestion[]=Array.isArray(generated?.questions)?generated.questions:[];
      if (!generator.ok || candidate.length !== claimed.max_questions) {
        if (attempt === 0 && generator.status === 502) continue;
        throw new Error('Competition generator failed, HTTP ' + generator.status);
      }
      const keys=candidate.map(q=>normalize(typeof q?.prompt==='string'?q.prompt:''));
      for(const [i,key] of keys.entries()){
        if(!key||priorKeys.has(key))continue;
        questions.push(candidate[i]);
        priorKeys.add(key);
        avoidQuestions.unshift(candidate[i].prompt);
        if(questions.length===claimed.max_questions)break;
      }
      if(questions.length===claimed.max_questions)break;
    }
    if(questions.length!==claimed.max_questions)throw new Error('Repeated competition questions after bounded retry.');
    const prepared = await Promise.all(
      questions.map(async (question, index) => {
        const id = crypto.randomUUID();
        if (
          !question ||
          typeof question.prompt !== 'string' ||
          !Array.isArray(question.options) ||
          question.options.length !== 4 ||
          !Number.isInteger(question.answerIndex) ||
          question.answerIndex < 0 ||
          question.answerIndex > 3
        )
          throw new Error('Question generator returned an invalid question.');
        const prompt = question.prompt.trim();
        const options = question.options.map((option) =>
          typeof option === 'string' ? option.trim() : '',
        );
        if (
          !prompt ||
          prompt.length > 4000 ||
          options.some((option) => !option || option.length > 800) ||
          new Set(options.map((option) => option.toLocaleLowerCase('ar'))).size !== 4
        )
          throw new Error('Question generator returned an invalid question.');
        return {
          id,
          ordinal: index + 1,
          prompt,
          options,
          answer_hash: await sha256(`${roomId}:${id}:${question.answerIndex}`),
        };
      }),
    );
    const { error: storeRoundError } = await admin.rpc('store_competition_round', {
      requested_room_id: roomId,
      requested_questions: prepared,
    });
    if (storeRoundError) throw storeRoundError;
    return reply({ state: 'ready' });
  } catch (error) {
    console.error('Competition generation failed', error);
    await admin
      .from('competition_rooms')
      .update({
        question_generation_started_at: null,
        question_generation_error: 'تعذر تحضير الأسئلة الآن. حاول مرة أخرى بعد قليل.',
      })
      .eq('id', roomId);
    return reply({ error: 'Competition questions could not be prepared. Please try again.' }, 503);
  }
});

