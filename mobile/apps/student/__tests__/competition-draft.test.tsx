import {render,fireEvent} from '@testing-library/react-native';
import {QuestionCard} from '../app/(tabs)/competition';
jest.mock('../lib/supabase',()=>({supabase:null}));
it('changes or clears a selection before committing one answer',async()=>{
 const submit=jest.fn();
 const q={id:'q1',ordinal:1,prompt:'اختيار',options:['أ','ب','ج','د']};
 const screen=await render(<QuestionCard answer={undefined} disabled={false} direction="rtl" locale="ar" onAnswer={submit} question={q} submitting={false}/>);
 await fireEvent.press(screen.getByText('أ'));
 await fireEvent.press(screen.getByText('ب'));
 expect(submit).not.toHaveBeenCalled();
 await fireEvent.press(screen.getByText('حذف الاختيار'));
 expect(screen.queryByText('تأكيد الإجابة')).toBeNull();
 await fireEvent.press(screen.getByText('ج'));
 await fireEvent.press(screen.getByText('تأكيد الإجابة'));
 expect(submit).toHaveBeenCalledWith(q,2);
});
