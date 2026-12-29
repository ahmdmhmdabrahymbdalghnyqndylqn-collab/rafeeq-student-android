import {supabase} from './supabase';
type Usage='home'|'teacher'|'competition'|'library'|'planner'|'teacher_request'|'teacher_error';
const recent=new Map<Usage,number>();
export async function trackUsage(event:Usage){
 const client=supabase;if(!client)return;
 const now=Date.now();if(now-(recent.get(event)??0)<10000)return;recent.set(event,now);
 try{const {error}=await client.rpc('rafeeq_track_usage',{event_name:event});if(error)recent.delete(event);}catch{recent.delete(event);}
}
