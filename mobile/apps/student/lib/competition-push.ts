import {useEffect} from 'react';
import {AppState,Platform} from 'react-native';
import * as Notifications from 'expo-notifications';
import {AndroidImportance} from 'expo-notifications';
import {router} from 'expo-router';
import {supabase} from './supabase';

const projectId=process.env.EXPO_PUBLIC_RAFEEQ_EXPO_PROJECT_ID||'dd5c74de-028a-4b81-ba78-5ce22af66ca8';
let registeredToken:string|undefined;
let lastResponse:string|undefined;
export async function clearCompetitionPush(){
 const token=registeredToken;if(!supabase||!token)return;
 const {error}=await supabase.rpc('rafeeq_unregister_push',{device_token:token});
 if(!error)registeredToken=undefined;
}
export function notifyCompetitionMessage(messageId:string){
 if(!projectId||!supabase)return;
 void supabase.functions.invoke('competition-chat-push',{body:{messageId}}).catch(()=>undefined);
}
export function useCompetitionPush(userId?:string){
 useEffect(()=>{
  const client=supabase;if(!client||!userId||!projectId||Platform.OS!=='android')return;
  let active=true,busy=false;
  const register=async()=>{
   if(busy||!active)return;busy=true;
   try{
    await Notifications.setNotificationChannelAsync('competition-messages',{name:'رسائل المنافسة',importance:AndroidImportance.HIGH,sound:'default',vibrationPattern:[0,180,100,180]});
    let {status}=await Notifications.getPermissionsAsync();
    if(status!=='granted')status=(await Notifications.requestPermissionsAsync()).status;
    if(status!=='granted'||!active)return;
    const token=(await Notifications.getExpoPushTokenAsync({projectId})).data;
    if(!active)return;const {error}=await client.rpc('rafeeq_register_push',{device_token:token});
    if(!error&&active)registeredToken=token;
   }catch{/* Native Firebase configuration is required; do not block sign-in. */}finally{busy=false;}
  };
  const open=(r:Notifications.NotificationResponse|null)=>{
   if(!active||!r)return;const data=r.notification.request.content.data;
   if(data?.type!=='competition-chat'||typeof data.peer!=='string'||!/^[0-9a-f-]{36}$/i.test(data.peer))return;
   const key=r.notification.request.identifier;if(lastResponse===key)return;lastResponse=key;
   router.navigate({pathname:'/competition',params:{peer:data.peer}});
  };
  void register();void Notifications.getLastNotificationResponseAsync().then(open).catch(()=>undefined);
  const response=Notifications.addNotificationResponseReceivedListener(open);
  const state=AppState.addEventListener('change',next=>{if(next==='active'&&!registeredToken)void register();});
  return()=>{active=false;state.remove();response.remove();};
 },[userId]);
}
