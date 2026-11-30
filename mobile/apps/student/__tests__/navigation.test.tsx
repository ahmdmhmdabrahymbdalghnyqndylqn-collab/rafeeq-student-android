import {fireEvent,render} from '@testing-library/react-native';
import {router} from 'expo-router';
import HomeScreen from '../app/(tabs)/index';
import Planner from '../app/(tabs)/planner';
import {AuthProvider} from '../lib/auth';
import {LocaleProvider} from '../lib/locale';
jest.mock('expo-router',()=>({router:{navigate:jest.fn()}}));
jest.mock('../lib/library',()=>({fetchLibraryCatalog:async()=>[{subject:'رياضيات'}]}));
jest.mock('../lib/study-plan',()=>({loadStudyTasks:async()=>[]}));
it('opens the dedicated planner from the home schedule',async()=>{
 const home=await render(<LocaleProvider><AuthProvider><HomeScreen/></AuthProvider></LocaleProvider>);
 await fireEvent.press(home.getByLabelText('فتح جدولي'));
 expect(router.navigate).toHaveBeenCalledWith('/planner');
 const planner=await render(<LocaleProvider><Planner/></LocaleProvider>);
 await fireEvent.press(planner.getByText('＋  إضافة مهمة جديدة'));
 expect(await planner.findByText('رياضيات')).toBeTruthy();
 expect(planner.getByText('إضافة إلى جدولي')).toBeTruthy();
});
