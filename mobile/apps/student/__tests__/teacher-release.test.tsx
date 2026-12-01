import {render,fireEvent,waitFor} from '@testing-library/react-native';
import Teacher from '../app/(tabs)/teacher';
import {LocaleProvider} from '../lib/locale';
import {ExpoSpeechRecognitionModule as Mic} from 'expo-speech-recognition';
jest.mock('../lib/auth',()=>({useAuth:()=>({session:{user:{id:'test-student'},access_token:'test-token'}})}));
jest.mock('../lib/library',()=>({fetchLibraryCatalog:async()=>[]}));
jest.mock('expo-router',()=>({useFocusEffect:jest.fn(),router:{navigate:jest.fn()}}));
jest.mock('expo-speech',()=>({stop:jest.fn(async()=>undefined),speak:jest.fn()}));
jest.mock('expo-speech-recognition',()=>({useSpeechRecognitionEvent:jest.fn(),ExpoSpeechRecognitionModule:{abort:jest.fn(),start:jest.fn(),isRecognitionAvailable:()=>true,requestPermissionsAsync:async()=>({granted:true})}}));
it('opens voice input and hides generated answers before the student begins',async()=>{
 const fetchMock=jest.spyOn(globalThis,'fetch').mockImplementation(async()=>({ok:true,json:async()=>({answer:Array.from({length:3},(_,i)=>'سؤال: نموذج '+i+'؟\nأ) خيار أول\nب) خيار ثان\nج) خيار ثالث\nد) خيار رابع\nالإجابة: ب').join('\n'),sources:[]})}) as Response);
 try{const screen=await render(<LocaleProvider><Teacher/></LocaleProvider>);await fireEvent.press(screen.getByLabelText('الميكروفون'));await waitFor(()=>expect(Mic.start).toHaveBeenCalledWith(expect.objectContaining({lang:'ar-JO'})));await fireEvent.press(screen.getByText('امتحان قصير'));expect(await screen.findByText('ابدأ الامتحان')).toBeTruthy();expect(screen.queryByText(/الإجابة الصحيحة:/)).toBeNull();}finally{fetchMock.mockRestore();}
},60000);
