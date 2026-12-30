import {createClient} from 'npm:@supabase/supabase-js@2.119.2';
const project='rafeeq-99ad7';
const encode=(v:Uint8Array)=>btoa(String.fromCharCode(...v)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const text=new TextEncoder();
const json=(value:unknown)=>encode(text.encode(JSON.stringify(value)));
let cached:{token:string;expiry:number}|undefined;
async function firebaseAccess(){
 if(cached&&cached.expiry>Date.now()+60000)return cached.token;
 const raw=Deno.env.get('FIREBASE_SERVICE_ACCOUNT');
 if(!raw)throw Error('FCM configuration missing');
 let a;
 let source=raw.trim().replace(/^FIREBASE_SERVICE_ACCOUNT\s*=\s*/,'').replace(/^'([\s\S]*)'$/,'$1');
 if(/^ey|^ew/.test(source)){
  try{source=new TextDecoder().decode(Uint8Array.from(atob(source.replace(/\s/g,'')),c=>c.charCodeAt(0)))}catch{throw Error('FCM_ENCODING')}
 }
 try{
   a=JSON.parse(source);
   if(typeof a==='string')a=JSON.parse(a);
 }catch{
   // Some secret managers expand escaped newlines in the PEM inside JSON.
   const clean=source.replace(/\\"/g,'"');
   const pem=clean.match(/-----BEGIN PRIVATE KEY-----[\s\S]+?-----END PRIVATE KEY-----/)?.[0];
   const email=clean.match(/"client_email"\s*:\s*"([^"]+)"/)?.[1];
   const id=clean.match(/"project_id"\s*:\s*"([^"]+)"/)?.[1];
   if(!pem)throw Error(clean.includes('client_email')?'FCM_NO_PEM':'FCM_NO_JSON');
   if(!email||!id)throw Error('FCM_NO_METADATA');
   a={project_id:id,client_email:email,private_key:pem};
 }
 if(a.project_id!==project||typeof a.client_email!=='string'||typeof a.private_key!=='string')throw Error('FCM configuration invalid');
 const pem=a.private_key.replace(/\\n/g,'').replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'');
 let key;try{key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),v=>v.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);}catch{throw Error('FCM_KEY')}
 const now=Math.floor(Date.now()/1000),aud='https://oauth2.googleapis.com/token';
 const assertion=json({alg:'RS256',typ:'JWT'})+'.'+json({iss:a.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud,iat:now,exp:now+3600});
 const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,text.encode(assertion));
 const res=await fetch(aud,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:assertion+'.'+encode(new Uint8Array(sig))}),signal:AbortSignal.timeout(12000)});
 if(!res.ok){
  const code=(await res.json().catch(()=>null))?.error;
  throw Error(code==='invalid_grant'?'FCM_GRANT':code==='invalid_client'?'FCM_CLIENT':'FCM_OAUTH');
 }
 const result=await res.json();
 if(typeof result.access_token!=='string')throw Error('FCM authorization invalid');
 cached={token:result.access_token,expiry:Date.now()+Number(result.expires_in||3600)*1000};return cached.token;
}
Deno.serve(async req=>{
 const reply=(status:number,body:unknown)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store'}});
 if(req.method!=='POST')return reply(405,{error:'Method not allowed'});
 try{
  const auth=req.headers.get('Authorization');if(!auth?.startsWith('Bearer '))return reply(401,{error:'Unauthorized'});
  const url=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!,secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
  const client=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false}});
  const {data:{user},error}=await client.auth.getUser();if(error||!user)return reply(401,{error:'Unauthorized'});
  const body=await req.json();
  if(body?.check===true){
   const admin=await client.rpc('is_admin');if(admin.error||admin.data!==true)return reply(403,{error:'Forbidden'});
   await firebaseAccess();return reply(200,{firebaseAuthorization:true});
  }
  const server=createClient(url,secret,{auth:{persistSession:false}});
  if(body?.type==='competition-ready'){
   const roomId=body?.roomId;
   if(typeof roomId!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(roomId))return reply(400,{error:'Invalid competition'});
   const {data:rows,error:recipientError}=await server.rpc('rafeeq_competition_ready_recipients',{requested_room_id:roomId,requesting_user:user.id});
   if(recipientError)return reply(503,{error:'Competition notification unavailable'});
   if(!rows?.length)return reply(200,{accepted:0,invalid:0,reason:'NO_OPPONENT_DEVICE'});
   const access=await firebaseAccess();
   let accepted=0,invalid=0,failed=0;
   for(let i=0;i<rows.length;i+=5)await Promise.all(rows.slice(i,i+5).map(async(r:{token:string;peer_id:string})=>{
    let sent=false;
    for(let attempt=0;attempt<3&&!sent;attempt++){
     try{
      const response=await fetch('https://fcm.googleapis.com/v1/projects/'+project+'/messages:send',{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+access},body:JSON.stringify({message:{token:r.token,notification:{title:'رفيق • المنافسة جاهزة',body:'انضم منافس إلى تحديك. اضغط للدخول.'},data:{type:'competition-ready',roomId},android:{priority:'HIGH',ttl:'86400s',notification:{channel_id:'competition-messages-v2',sound:'default',tag:'ready-'+roomId,visibility:'PRIVATE'}}}}),signal:AbortSignal.timeout(12000)});
      if(response.ok){accepted++;sent=true;continue;}
      const result=await response.json().catch(()=>null);
      if(result?.error?.details?.some((v:{errorCode?:string})=>v.errorCode==='UNREGISTERED')){
       const removed=await server.rpc('rafeeq_drop_invalid_push',{device_token:r.token});if(removed.error)failed++;else invalid++;sent=true;continue;
      }
      if(response.status<500&&response.status!==429){failed++;sent=true;continue;}
     }catch{/* Retry transient transport errors. */}
     if(attempt<2)await new Promise(resolve=>setTimeout(resolve,500*(attempt+1)));
    }
    if(!sent)failed++;
   }));
   return failed?reply(503,{accepted,invalid,failed,reason:'FCM_ERROR'}):reply(200,{accepted,invalid,reason:accepted?'FCM_ACCEPTED':'NO_REGISTERED_DEVICE'});
  }
  const id=body?.messageId;
  if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return reply(400,{error:'Invalid message'});
  // Derive notification contents from the authenticated sender's stored row only.
  const [profile,message]=await Promise.all([
    server.from('profiles').select('display_name').eq('id',user.id).maybeSingle(),
    server.from('competition_messages').select('kind,content').eq('id',id).eq('sender_id',user.id).maybeSingle()
  ]);
  const title=profile.data?.display_name?.trim().slice(0,60)||'رفيق • المنافسة';
  const preview=message.data?.kind==='text'
    ? message.data.content?.replace(/\s+/g,' ').trim().slice(0,140)
    : ({audio:'رسالة صوتية',image:'صورة',file:'ملف مرفق'} as Record<string,string>)[message.data?.kind];
  // Validate Firebase before claiming so a missing/expired service credential does not
  // leave the queue locked for a minute.
  const access=await firebaseAccess();
  const {data:rows,error:claimError}=await server.rpc('rafeeq_claim_push',{requested_message:id,requesting_user:user.id});
  if(!claimError){
    const probe=async()=>{
      const devices=await server.rpc("receipt_devices45",{mid:id,sender:user.id});
      await Promise.allSettled((devices.data??[]).map(({device}:{device:string})=>fetch("https://fcm.googleapis.com/v1/projects/"+project+"/messages:send",{method:"POST",headers:{"content-type":"application/json",Authorization:"Bearer "+access},body:JSON.stringify({message:{token:device,data:{type:"delivery-probe",peer:user.id,messageId:id},android:{priority:"NORMAL",ttl:"86400s"}}}),signal:AbortSignal.timeout(8000)})));
    };
    EdgeRuntime.waitUntil(probe().catch(()=>undefined));
  }
  if(claimError)return reply(503,{error:'Notification queue unavailable',reason:'QUEUE_UNAVAILABLE'});
  if(!rows?.length)return reply(200,{accepted:0,invalid:0,reason:'NO_REGISTERED_DEVICE'});
  let accepted=0,invalid=0,failed=0;const failureCodes=new Set<string>();
  // Bounded concurrency and retry transient Firebase errors before releasing this
  // message's lease; repeating the same notification uses its stable Android tag.
  for(let i=0;i<rows.length;i+=5)await Promise.all(rows.slice(i,i+5).map(async(r:{token:string;room_id:string;sender_id:string})=>{
   let sent=false;
   for(let attempt=0;attempt<3&&!sent;attempt++){
    try{
     const response=await fetch('https://fcm.googleapis.com/v1/projects/'+project+'/messages:send',{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+access},body:JSON.stringify({message:{token:r.token,notification:{title,body:preview||'لديك رسالة جديدة من أحد منافسيك'},data:{type:'competition-chat',peer:r.sender_id,messageId:id},android:{priority:'HIGH',ttl:'604800s',notification:{channel_id:'competition-messages-v2',sound:'default',tag:id,visibility:'PRIVATE'}}}}),signal:AbortSignal.timeout(12000)});
     if(response.ok){accepted++;sent=true;continue;}
     const result=await response.json().catch(()=>null);
     if(result?.error?.details?.some((v:{errorCode?:string})=>v.errorCode==='UNREGISTERED')){
      const removed=await server.rpc('rafeeq_drop_invalid_push',{device_token:r.token});if(removed.error){failed++;failureCodes.add('TOKEN_CLEANUP_FAILED');}else invalid++;sent=true;continue;
     }
     const rawCode=String(result?.error?.status??(response.status>=500?'TEMPORARY_FCM_ERROR':'FCM_REJECTED')).toUpperCase();
     failureCodes.add(/^[A-Z_]+$/.test(rawCode)?rawCode:'FCM_REJECTED');
     if(response.status<500&&response.status!==429){failed++;sent=true;continue;}
    }catch{failureCodes.add('NETWORK_ERROR');}
    if(attempt<2)await new Promise(resolve=>setTimeout(resolve,400*(attempt+1)));
   }
   if(!sent)failed++;
  }));
  if(failed){
   const {error:releaseError}=await server.rpc('rafeeq_release_push',{requested_message:id});
   return reply(503,{accepted,invalid,failed,reason:[...failureCodes][0]??'FCM_ERROR',retryScheduled:!releaseError});
  }
  const done=await server.rpc('rafeeq_finish_push',{requested_message:id});if(done.error)return reply(503,{error:'Unable to confirm push',accepted});
  return reply(200,{accepted,invalid,reason:accepted>0?'FCM_ACCEPTED':'NO_REGISTERED_DEVICE'});
 }catch(e){
  const reason=e instanceof Error&&/^(FCM[_A-Z]+|FCM configuration (missing|invalid))$/.test(e.message)?e.message:e instanceof Error?('PUSH_'+e.name.replace(/[^a-zA-Z]/g,'').slice(0,30)):'PUSH_UNAVAILABLE';
  console.error('Notification unavailable',reason);
  return reply(503,{error:'Notification service unavailable',reason});
 }
});
