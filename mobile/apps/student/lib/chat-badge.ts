import {useSyncExternalStore} from 'react';
const pending=new Map<string,string>();
const seen=new Set<string>();
const listeners=new Set<()=>void>();
function notify(){listeners.forEach(fn=>fn())}
export function badgeReceived(id:string,peer:string){
 if(seen.has(id)||pending.has(id))return;
 pending.set(id,peer);
 notify()
}
export function badgeRead(ids:string[]){
 let changed=false;
 for(const id of ids){
  if(pending.delete(id))changed=true;
  seen.add(id);
  if(seen.size>500)seen.delete(seen.values().next().value!);
 }
 if(changed)notify()
}
export function resetBadge(){pending.clear();seen.clear();notify()}
function subscribe(fn:()=>void){listeners.add(fn);return ()=>{listeners.delete(fn)}}
export function useChatBadge(){return useSyncExternalStore(subscribe,()=>pending.size,()=>0)}
