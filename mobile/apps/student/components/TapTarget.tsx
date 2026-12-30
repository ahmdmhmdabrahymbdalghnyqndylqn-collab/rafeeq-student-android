import {Pressable, type PressableProps} from 'react-native';
import {tap} from '../lib/feedback';

export function TapTarget({onPress,...props}: PressableProps){
  return <Pressable {...props} onPress={onPress ? event=>{tap();onPress(event)} : undefined}/>;
}
