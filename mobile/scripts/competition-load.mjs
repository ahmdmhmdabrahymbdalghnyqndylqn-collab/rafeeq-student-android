// Node 24. Exercise the deployed handler logic without live users or provider charges.
// Test doubles model atomic DB claims and a single slow generator for one curriculum.
import { stripTypeScriptTypes } from 'node:module';
import fs from 'node:fs';
import assert from 'node:assert/strict';
import { setTimeout as sleep } from 'node:timers/promises';

const file = new URL('../supabase/functions/competition-round/index.ts', import.meta.url);
const code = stripTypeScriptTypes(fs.readFileSync(file, 'utf8').replace(/^import .*$/gm, ''));
const rooms = new Map(),
  players = new Map(),
  stored = new Map(),
  pool = [],
  work = [];
let handler,
  owner,
  fetches = 0;
for (let i = 0; i < 50; i++) {
  const id = crypto.randomUUID();
  rooms.set(id, {
    id,
    status: 'active',
    subject_id: 1,
    difficulty: 'medium',
    max_questions: 10,
    question_generation_started_at: null,
    answer_deadline_at: null,
  });
  players.set(id, [crypto.randomUUID(), crypto.randomUUID()]);
}
function createClient(url, key, options) {
  const id = options.global?.headers.Authorization;
  return {
    auth: { getUser: async () => ({ data: { user: { id } } }) },
    from(table) {
      const filter = {};
      let change,
        history = false;
      return {
        select() {
          return this;
        },
        eq(k, v) {
          filter[k] = v;
          return this;
        },
        is(k, v) {
          return this.eq(k, v);
        },
        neq() {
          history = true;
          return this;
        },
        order() {
          return this;
        },
        in() {
          return this;
        },
        limit() {
          return this;
        },
        update(v) {
          change = v;
          return this;
        },
        maybeSingle() {
          return this;
        },
        then(resolve, reject) {
          try {
            if (table === 'subjects') return resolve({ data: { name_ar: 'التاريخ' } });
            if (table === 'competition_players') {
              if (history) return resolve({ data: [] });
              const pair = players.get(filter.room_id);
              return resolve({
                data: filter.user_id
                  ? pair.includes(filter.user_id)
                    ? filter
                    : null
                  : pair.map((user_id) => ({ user_id })),
              });
            }
            if (table === 'competition_questions')
              return resolve({ count: stored.get(filter.room_id)?.length ?? 0 });
            assert.equal(table, 'competition_rooms');
            const room = rooms.get(filter.id);
            if (!Object.entries(filter).every(([k, v]) => room[k] === v))
              return resolve({ data: null });
            if (change) Object.assign(room, change);
            resolve({ data: { ...room } });
          } catch (e) {
            reject(e);
          }
        },
      };
    },
    async rpc(name, args) {
      if (name === 'rafeeq_round_pool') {
        for (const row of args.additions ?? []) pool.push({ item: row.question });
        return { data: pool.slice() };
      }
      if (name === 'rafeeq_generation_slot') {
        if (args.done) {
          assert.equal(owner, args.room);
          owner = null;
          return { data: true };
        }
        if (owner) return { data: false };
        owner = args.room;
        return { data: true };
      }
      assert.equal(name, 'store_competition_round');
      const { requested_room_id: room, requested_questions: qs } = args;
      assert(!stored.has(room));
      assert.equal(qs.length, 10);
      assert.equal(new Set(qs.map((q) => q.prompt)).size, 10);
      qs.forEach((q, i) => {
        assert.equal(q.ordinal, i + 1);
        assert.match(q.answer_hash, /^[a-f0-9]{64}$/);
      });
      stored.set(room, qs);
      return { error: null };
    },
  };
}
async function generator() {
  fetches++;
  await sleep(80);
  return Response.json({
    questions: Array.from({ length: 14 }, (_, i) => ({
      prompt: 'Question ' + i,
      options: ['a', 'b', 'c', 'd'],
      answerIndex: 0,
    })),
  });
}
new Function('Deno', 'EdgeRuntime', 'createClient', 'fetch', code)(
  { serve: (fn) => (handler = fn), env: { get: () => 'stub' } },
  { waitUntil: (job) => work.push(job) },
  createClient,
  generator,
);
const request = (roomId, Authorization) =>
  handler(
    new Request('https://example.test', {
      method: 'POST',
      headers: { Authorization },
      body: JSON.stringify({ roomId }),
    }),
  );
const first = rooms.keys().next().value;
assert.equal((await request(first, 'nonmember')).status, 403);
const responses = await Promise.all(
  [...players].flatMap(([room, pair]) => pair.map((id) => request(room, id))),
);
assert(responses.every((r) => r.status === 202));
await Promise.all(work);
assert.equal(work.length, 50);
assert.equal(stored.size, 50);
assert.equal(fetches, 1);
assert.equal((await request(first, players.get(first)[0])).status, 200);
assert(!owner);
console.log('100 simulated requests, 50 complete rooms, 1 shared generator call');
