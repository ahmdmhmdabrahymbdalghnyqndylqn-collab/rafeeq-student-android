import {keyboardInset} from '../lib/keyboard-inset';
it('lifts the composer for an overlay keyboard, without double insets on resize',()=>{
 expect(keyboardInset(24,776,480)).toBe(320);
 expect(keyboardInset(24,456,480)).toBe(0);
 expect(keyboardInset(24,460,480)).toBe(4);
 expect(keyboardInset(0,0,0)).toBe(0);
});
