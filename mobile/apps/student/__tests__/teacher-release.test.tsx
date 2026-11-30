import {render,fireEvent,waitFor} from '@testing-library/react-native';
import Teacher from '../app/(tabs)/teacher';
import {LocaleProvider} from '../lib/locale';
import * as Speech from 'expo-speech';
import {ExpoSpeechRecognitionModule as Mic} from 'expo-speech-recognition';

jest.mock('../lib/auth',()=>({useAuth:()=>({session:{user:{id:'test-student'},access_token:'test-token'}})}));
jest.mock('../lib/library',()=>({fetchLibraryCatalog:async()=>[]}));
jest.mock('expo-router',()=>({useFocusEffect:jest.fn(),router:{navigate:jest.fn()}}));
jest.mock('expo-speech',()=>({stop:jest.fn(async()=>undefined),speak:jest.fn()}));
jest.mock('expo-speech-recognition',()=>({useSpeechRecognitionEvent:jest.fn(),ExpoSpeechRecognitionModule:{abort:jest.fn(),start:jest.fn(),isRecognitionAvailable:()=>true,requestPermissionsAsync:async()=>({granted:true})}}));

it('opens voice input and displays and reads an exam response',async()=>{
 let calls=0;const fetchMock=jest.spyOn(globalThis,'fetch').mockImplementation(async()=>{calls++;const answer=calls===1?'سؤال: ما ناتج الجمع؟\nالإجابة: أربعة':Array.from({length:3},(_,i)=>'سؤال: نموذج '+calls+'-'+i+'؟\nالإجابة: جواب').join('\n');return {ok:true,json:async()=>({answer,sources:[]})} as Response;});
 try {
   const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);
   await fireEvent.press(screen.getByLabelText('الميكروفون'));
   await waitFor(()=>expect(Mic.start).toHaveBeenCalledWith(expect.objectContaining({lang:'ar-JO'})));
   await fireEvent.press(screen.getByText('امتحان قصير'));
   const listen=await screen.findByText('استمع للإجابة');
   await fireEvent.press(listen);
   await waitFor(()=>expect(Speech.speak).toHaveBeenCalledWith(expect.stringContaining('الإجابة: أربعة'),{language:'ar'}));
   expect(fetchMock).toHaveBeenCalledTimes(1);
   await fireEvent.press(screen.getByText('امتحان طويل'));
   await waitFor(()=>expect(fetchMock).toHaveBeenCalledTimes(6));
   expect(await screen.findByText(/سؤال 15:/u)).toBeTruthy();
 }finally{fetchMock.mockRestore();}
});
