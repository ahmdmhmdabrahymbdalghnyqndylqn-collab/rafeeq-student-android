import { useEffect,useState } from 'react';
import {useAuth} from './auth';
import {supabase} from './supabase';

export function useAvatar() {
  const {session}=useAuth();
  const id=session?.user.id;
  const revision=session?.user.user_metadata?.avatar_revision;
  const [avatar,setAvatar]=useState<{id:string;uri:string}>();
  useEffect(()=>{
    let active=true;
    if(id && revision && supabase) void supabase.storage.from('rafeeq-avatars').createSignedUrl(id+'.jpg',86400).then(({data})=>{
      if(active && data) setAvatar({id,uri:data.signedUrl});
    });
    return ()=>{active=false;};
  },[id,revision]);
  return avatar && avatar.id===id ? avatar.uri : undefined;
}
