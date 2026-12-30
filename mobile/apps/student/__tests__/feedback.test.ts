import AsyncStorage from '@react-native-async-storage/async-storage';
import { Vibration, Platform } from 'react-native';
import { loadFeedback, setFeedback, tap, memoryEnabled, setMemory } from '../lib/feedback';

test('touch feedback respects the persisted switch across reloads independently of motion', async () => {
  const os = Platform.OS;
  const vibrate = jest.spyOn(Vibration, 'vibrate').mockImplementation(() => undefined);
  try {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: 'android' });
    await setFeedback('haptics', false);
    await loadFeedback();
    tap();
    expect(vibrate).not.toHaveBeenCalled();
    await setFeedback('motion', false);
    await setFeedback('haptics', true);
    await loadFeedback();
    tap();
    tap();
    expect(vibrate).toHaveBeenCalledTimes(1);
    expect(vibrate).toHaveBeenCalledWith(9);
  } finally {
    Object.defineProperty(Platform, 'OS', { configurable: true, value: os });
    vibrate.mockRestore();
    await AsyncStorage.clear();
  }
});
test('long-term recall is opt-in and separated by account', async () => {
  expect(await memoryEnabled('one')).toBe(false);
  await setMemory('one', true);
  expect(await memoryEnabled('one')).toBe(true);
  expect(await memoryEnabled('two')).toBe(false);
  await setMemory('one', false);
  expect(await memoryEnabled('one')).toBe(false);
});
