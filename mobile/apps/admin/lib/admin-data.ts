import { supabase } from './supabase';

export type DashboardMetrics = {
  usage: {online_users:number;active_today:number;teacher_today:number;teacher_errors_today:number;competition_players_now:number;competition_players_today:number;page_visits_today:number;page_breakdown:Record<string,number>};
  competition_push: {devices_last_30d:number;users_with_devices_last_30d:number;messages_last_24h:number;fcm_accepted_last_24h:number;awaiting_retry:number};
  total_students: number;
  new_students_last_24h: number;
  waiting_competitions: number;
  active_competitions: number;
  library_events_last_24h: number;
  open_security_events: number;
};

function asMetrics(input: unknown,usage:DashboardMetrics['usage'],competition_push:DashboardMetrics['competition_push']): DashboardMetrics | null {
  const row = Array.isArray(input) ? input[0] : input;
  if (!row || typeof row !== 'object') return null;
  const record = row as Record<string, unknown>;
  const number = (key: Exclude<keyof DashboardMetrics,'usage'>) => Number(record[key]) || 0;
  return { usage,competition_push,total_students: number('total_students'), new_students_last_24h: number('new_students_last_24h'), waiting_competitions: number('waiting_competitions'), active_competitions: number('active_competitions'), library_events_last_24h: number('library_events_last_24h'), open_security_events: number('open_security_events') };
}

export async function getDashboardMetrics(): Promise<DashboardMetrics> {
  if (!supabase) throw new Error('Supabase is not configured.');
  const [base,extra,push]=await Promise.all([supabase.rpc('admin_dashboard_metrics'),supabase.rpc('rafeeq_admin_usage'),supabase.rpc('rafeeq_admin_competition_push_metrics')]);
  if(base.error)throw base.error;if(extra.error)throw extra.error;if(push.error)throw push.error;
  if(!extra.data||typeof extra.data!=='object')throw Error('Usage metrics unavailable');
  if(!push.data||typeof push.data!=='object')throw Error('Competition notification metrics unavailable');
  const pushValues=push.data as Record<string,unknown>;
  const competition_push={devices_last_30d:Number(pushValues.devices_last_30d)||0,users_with_devices_last_30d:Number(pushValues.users_with_devices_last_30d)||0,messages_last_24h:Number(pushValues.messages_last_24h)||0,fcm_accepted_last_24h:Number(pushValues.fcm_accepted_last_24h)||0,awaiting_retry:Number(pushValues.awaiting_retry)||0};
  const metrics=asMetrics(base.data,extra.data as DashboardMetrics['usage'],competition_push);
  if (!metrics) throw new Error('No dashboard metrics were returned.');
  return metrics;
}
