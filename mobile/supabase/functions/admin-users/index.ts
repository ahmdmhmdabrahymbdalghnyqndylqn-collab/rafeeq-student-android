import { createClient } from 'npm:@supabase/supabase-js@2.119.2';

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (request) => {
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store' },
  });
  if (request.method !== 'POST') return reply(405, { error: 'Method not allowed' });

  const authorization = request.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return reply(401, { error: 'Unauthorized' });

  const url = Deno.env.get('SUPABASE_URL');
  const anon = Deno.env.get('SUPABASE_ANON_KEY');
  const serviceRole = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  if (!url || !anon || !serviceRole) return reply(503, { error: 'Admin service unavailable' });

  try {
    const caller = createClient(url, anon, {
      global: { headers: { Authorization: authorization } },
      auth: { persistSession: false },
    });
    const { data: { user }, error: authError } = await caller.auth.getUser();
    if (authError || !user) return reply(401, { error: 'Unauthorized' });

    const { data: isAdmin, error: adminError } = await caller.rpc('is_admin');
    if (adminError || isAdmin !== true) return reply(403, { error: 'Forbidden' });

    const body = await request.json();
    if (body?.action !== 'delete' || typeof body?.userId !== 'string' || !uuid.test(body.userId)) {
      return reply(400, { error: 'Invalid request' });
    }
    if (body.userId === user.id) return reply(400, { error: 'You cannot delete your own administrator account' });

    const server = createClient(url, serviceRole, { auth: { persistSession: false } });
    const { data: targetAdmin, error: targetAdminError } = await server
      .from('admin_users').select('user_id').eq('user_id', body.userId).maybeSingle();
    if (targetAdminError) return reply(503, { error: 'Unable to verify account permissions' });
    if (targetAdmin) return reply(403, { error: 'Administrator accounts cannot be deleted here' });

    const { data: target, error: targetError } = await server
      .from('profiles').select('id').eq('id', body.userId).maybeSingle();
    if (targetError) return reply(503, { error: 'Unable to verify student account' });
    if (!target) return reply(404, { error: 'Student account not found' });

    const { error: deleteError } = await server.auth.admin.deleteUser(body.userId);
    if (deleteError) return reply(503, { error: 'Account deletion failed' });
    return reply(200, { deleted: true });
  } catch {
    return reply(503, { error: 'Admin service unavailable' });
  }
});
