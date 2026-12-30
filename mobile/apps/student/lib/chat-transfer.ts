import { File, Paths } from 'expo-file-system';
import { supabase } from './supabase';
import { TEACHER_API_URL } from './assistant';
import * as Crypto from 'expo-crypto';
let handoff:
  | {
      user: string;
      nonce: string;
      q: string;
      photo?: { uri: string; name: string; mimeType: string };
    }
  | undefined;
export function shareQuestion(
  user: string,
  q: string,
  photo?: { uri: string; name: string; mimeType: string },
) {
  const nonce = Crypto.randomUUID();
  handoff = { user, nonce, q, photo };
  return nonce;
}
export function takeQuestion(user: string, nonce: string) {
  if (!handoff || handoff.user !== user || handoff.nonce !== nonce) return;
  const copy = handoff;
  handoff = undefined;
  return copy;
}
export async function fetchMedia(path: string) {
  const { data, error } = await supabase!.storage.from('rafeeq-chat').createSignedUrl(path, 300);
  if (error || !data) throw Error();
  const ext = path.split('.').pop() || 'bin';
  if (!/^[a-z0-9]{1,6}$/i.test(ext)) throw Error();
  return File.downloadFileAsync(
    data.signedUrl,
    new File(Paths.cache, Crypto.randomUUID() + '.' + ext),
  );
}
export async function transcribeNote(path: string, ar: boolean) {
  const token = (await supabase!.auth.getSession()).data.session?.access_token;
  if (!token) throw Error();
  const file = await fetchMedia(path);
  try {
    const response = await fetch(TEACHER_API_URL + '/transcribe', {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      body: JSON.stringify({ audio: await file.base64(), locale: ar ? 'ar' : 'en' }),
    });
    const data = await response.json();
    if (!response.ok || !data.transcript) throw Error();
    return String(data.transcript);
  } finally {
    if (file.exists) file.delete();
  }
}
