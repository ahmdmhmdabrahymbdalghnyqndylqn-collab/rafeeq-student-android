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
 const a=JSON.parse(raw);
 if(a.project_id!==project||typeof a.client_email!=='string'||typeof a.private_key!=='string')throw Error('FCM configuration invalid');
 const pem=a.private_key.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\s/g,'');
 const key=await crypto.subtle.importKey('pkcs8',Uint8Array.from(atob(pem),v=>v.charCodeAt(0)),{name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'},false,['sign']);
 const now=Math.floor(Date.now()/1000),aud='https://oauth2.googleapis.com/token';
 const assertion=json({alg:'RS256',typ:'JWT'})+'.'+json({iss:a.client_email,scope:'https://www.googleapis.com/auth/firebase.messaging',aud,iat:now,exp:now+3600});
 const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',key,text.encode(assertion));
 const res=await fetch(aud,{method:'POST',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({grant_type:'urn:ietf:params:oauth:grant-type:jwt-bearer',assertion:assertion+'.'+encode(new Uint8Array(sig))}),signal:AbortSignal.timeout(12000)});
 if(!res.ok)throw Error('FCM authorization failed');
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
  const id=body?.messageId;
  if(typeof id!=='string'||!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id))return reply(400,{error:'Invalid message'});
  const server=createClient(url,secret,{auth:{persistSession:false}});
  const {data:rows,error:claimError}=await server.rpc('rafeeq_claim_push',{requested_message:id,requesting_user:user.id});
  if(claimError)return reply(503,{error:'Notification queue unavailable'});
  if(!rows?.length)return reply(200,{accepted:0});
  const access=await firebaseAccess();
  let accepted=0,invalid=0,failed=0;
  // Bound concurrent outbound requests and never log tokens or message contents.
  for(let i=0;i<rows.length;i+=5)await Promise.all(rows.slice(i,i+5).map(async(r:{token:string;room_id:string;sender_id:string})=>{
   try{
    const response=await fetch('https://fcm.googleapis.com/v1/projects/'+project+'/messages:send',{method:'POST',headers:{'content-type':'application/json',Authorization:'Bearer '+access},body:JSON.stringify({message:{token:r.token,notification:{title:'رفيق • المنافسة',body:'لديك رسالة جديدة من أحد منافسيك'},data:{type:'competition-chat',peer:r.sender_id,messageId:id},android:{priority:'HIGH',ttl:'604800s',notification:{channel_id:'competition-messages',sound:'default',tag:id,visibility:'PRIVATE'}}}}),signal:AbortSignal.timeout(12000)});
    if(response.ok){accepted++;return;}
    const result=await response.json().catch(()=>null);
    if(result?.error?.details?.some((v:{errorCode?:string})=>v.errorCode==='UNREGISTERED')){
      const removed=await server.rpc('rafeeq_drop_invalid_push',{device_token:r.token});if(removed.error)failed++;else invalid++;return;
    }
    failed++;
   }catch{failed++;}
  }));
  if(failed)return reply(503,{accepted,invalid,failed});
  const done=await server.rpc('rafeeq_finish_push',{requested_message:id});if(done.error)return reply(503,{error:'Unable to confirm push',accepted});
  return reply(200,{accepted,invalid});
 }catch{return reply(503,{error:'Notification service unavailable'});}
});
