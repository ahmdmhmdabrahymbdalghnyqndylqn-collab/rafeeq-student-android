import {render,fireEvent} from '@testing-library/react-native';
import SignIn from '../app/sign-in';
import {LocaleProvider} from '../lib/locale';
jest.mock('expo-router',()=>({useFocusEffect:jest.fn(),router:{replace:jest.fn()}}));
jest.mock('../lib/supabase',()=>({supabase:null}));
it('hides the password initially and lets the student reveal and hide it',async()=>{
 const screen=await render(<LocaleProvider><SignIn/></LocaleProvider>);
 expect(screen.getByLabelText('كلمة المرور').props.secureTextEntry).toBe(true);
 await fireEvent.changeText(screen.getByLabelText('كلمة المرور'),'Sample123');
 await fireEvent.press(screen.getByLabelText('إظهار كلمة المرور'));
 expect(screen.getByLabelText('كلمة المرور').props.secureTextEntry).toBe(false);
 expect(screen.getByLabelText('كلمة المرور').props.value).toBe('Sample123');
 await fireEvent.press(screen.getByLabelText('إخفاء كلمة المرور'));
 expect(screen.getByLabelText('كلمة المرور').props.secureTextEntry).toBe(true);
});
