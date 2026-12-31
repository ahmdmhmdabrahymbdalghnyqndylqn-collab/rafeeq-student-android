jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

jest.mock('expo-notifications', () => ({
  AndroidImportance: { HIGH: 4 },
  SchedulableTriggerInputTypes: { DATE: 'date' },
  setNotificationHandler: jest.fn(),
  getPermissionsAsync: jest.fn(async () => ({ granted: true })),
  requestPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setNotificationChannelAsync: jest.fn(async () => undefined),
  scheduleNotificationAsync: jest.fn(async () => 'test-reminder'),
  cancelScheduledNotificationAsync: jest.fn(async () => undefined),
}));

jest.mock('expo-print', () => ({ printToFileAsync: jest.fn(async () => ({ uri: 'file:///teacher-answer.pdf' })) }));
jest.mock('expo-sharing', () => ({ isAvailableAsync: jest.fn(async () => true), shareAsync: jest.fn(async () => undefined) }));

// Native audio bindings are not present in the Node/Jest runtime.
jest.mock('expo-audio', () => ({
  RecordingPresets: { HIGH_QUALITY: {} },
  useAudioRecorder: jest.fn(() => ({ prepareToRecordAsync: jest.fn(async () => undefined), record: jest.fn(), stop: jest.fn(async () => undefined), uri: null })),
  useAudioRecorderState: jest.fn(() => ({ isRecording: false, durationMillis: 0 })),
  requestRecordingPermissionsAsync: jest.fn(async () => ({ granted: true })),
  setAudioModeAsync: jest.fn(async () => undefined),
  useAudioPlayer: jest.fn(() => ({ play: jest.fn(), pause: jest.fn(), seekTo: jest.fn(async () => undefined) })),
  useAudioPlayerStatus: jest.fn(() => ({ playing: false, duration: 0, currentTime: 0, didJustFinish: false })),
}));
jest.mock('expo-speech',()=>({stop:jest.fn(async()=>undefined),speak:jest.fn()}));
jest.mock('expo-speech-recognition',()=>({useSpeechRecognitionEvent:jest.fn(),ExpoSpeechRecognitionModule:{abort:jest.fn(),stop:jest.fn(),start:jest.fn(),isRecognitionAvailable:()=>true,requestPermissionsAsync:jest.fn(async()=>({granted:true}))}}));
jest.mock('@sentry/react-native', () => ({ init: jest.fn(), captureMessage: jest.fn() }));
