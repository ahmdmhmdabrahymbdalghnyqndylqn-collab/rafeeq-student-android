import {AppState} from 'react-native';
import {supabase} from './supabase';
import {badgeReceived} from './chat-badge';

type Incoming={id:string;peer:string;sender:string;preview:string;created_at:string};

// Reconcile missed events after reconnect, including messages sent while offline.
// Only database-confirmed incoming messages get a delivery receipt. Reading is
// handled separately by the visible conversation.
export function watchInbox(userId:string){
 const client=supabase;
 if(!client)return ()=>{};
 const received=new Set<string>();
 let active=true,busy=false,pending=false;
 async function sync(){
  if(!client||!active||AppState.currentState!=='active')return;
  if(busy){pending=true;return;}
  busy=true;
  try{
   const {data,error}=await client.rpc('rafeeq_inbox');
   if(error||!active||!Array.isArray(data))return;
   if((await client.auth.getSession()).data.session?.user.id!==userId||!active)return;
   const peers=new Map<string,string[]>();
   for(const m of data as Incoming[]){
    if(received.has(m.id))continue;
    badgeReceived(m.id,m.peer);
    const ids=peers.get(m.peer)??[];
    ids.push(m.id);peers.set(m.peer,ids);
   }
   for(const [peer,ids] of peers){
    if(!active)return;
    const result=await client.rpc('rafeeq_receipts',{peer,ids});
    if(!result.error)for(const id of ids)received.add(id);
   }
   if(received.size>500)received.clear();
  }catch{/* Reconcile on the next tick. */}
  finally{busy=false;if(pending){pending=false;void sync();}}
 }
 const ch=client.channel('inbox:'+userId).on('postgres_changes',
  {event:'INSERT',schema:'public',table:'competition_messages'},
  payload=>{if(payload.new.sender_id!==userId)void sync()})
  .subscribe(status=>{if(status==='SUBSCRIBED')void sync()});
 const resume=AppState.addEventListener('change',state=>{if(state==='active')void sync()});
 const timer=setInterval(()=>void sync(),20000);
 void sync();
 return ()=>{active=false;clearInterval(timer);resume.remove();void client.removeChannel(ch)};
}
