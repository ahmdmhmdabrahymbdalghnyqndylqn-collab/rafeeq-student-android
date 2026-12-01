import {createClient} from 'npm:@supabase/supabase-js@2.119.2';
Deno.serve(async req=>{
 const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}});
 if(req.method!=='POST')return reply(405,{error:'Method not allowed'});
 try{
  const auth=req.headers.get('Authorization');if(!auth?.startsWith('Bearer '))return reply(401,{error:'Unauthorized'});
  const url=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!,secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const client=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false}});
  const {data:{user},error}=await client.auth.getUser();if(error||!user)return reply(401,{error:'Unauthorized'});
  const body=await req.json();const id=body?.messageId;
  if(typeof id!=='string'||!/^[0-9a-f-]{36}$/i.test(id))return reply(400,{error:'Invalid message'});
  const server=createClient(url,secret,{auth:{persistSession:false}});
  const {data:rows,error:claimError}=await server.rpc('rafeeq_claim_push',{requested_message:id,requesting_user:user.id});
  if(claimError)return reply(503,{error:'Notification queue unavailable'});
  if(!rows?.length)return reply(200,{queued:false});
  const access=Deno.env.get('RAFEEQ_EXPO_PUSH_ACCESS_TOKEN');
  const messages=rows.map((r:{token:string;room_id:string;sender_id:string})=>({to:r.token,title:'رفيق • المنافسة',body:'لديك رسالة جديدة من أحد منافسيك',sound:'default',priority:'high',channelId:'competition-messages',data:{type:'competition-chat',peer:r.sender_id,messageId:id}}));
  const response=await fetch('https://exp.host/--/api/v2/push/send',{method:'POST',headers:{'content-type':'application/json',...(access?{Authorization:'Bearer '+access}:{})},body:JSON.stringify(messages)});
  if(!response.ok)return reply(503,{error:'Push gateway unavailable'});
  const result=await response.json();
  if(!Array.isArray(result.data)||result.data.some((x:{status:string})=>x.status!=='ok'))return reply(503,{error:'Push not accepted for all devices'});
  const done=await server.rpc('rafeeq_finish_push',{requested_message:id});if(done.error)return reply(503,{error:'Unable to confirm push'});
  return reply(200,{accepted:true});
 }catch{return reply(500,{error:'Notification failed'});}
});
