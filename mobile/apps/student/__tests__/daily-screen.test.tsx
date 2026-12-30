import { render, fireEvent } from '@testing-library/react-native';
import DailyScreen from '../app/daily';
import { questionsFor } from '../lib/daily';
import { localDay } from '../lib/daily-history';
import { rewardScore } from '../lib/rewards';
jest.mock('expo-router', () => ({ useLocalSearchParams: () => ({}) }));
jest.mock('../lib/supabase', () => ({ supabase: null }));
jest.mock('../lib/auth', () => ({ useAuth: () => ({ session: { user: { id: 'test-screen' } } }) }));
jest.mock('../lib/locale', () => ({ useLocale: () => ({ locale: 'en', french: true }) }));
jest.mock('../components/AppSurface', () => ({
  AppSurface: jest.requireActual('react-native').View,
  GlassPanel: jest.requireActual('react-native').View,
  GlassSheen: () => null,
  Material: () => null,
  palette: {},
  pearlGlass: {},
  sapphire: {},
}));
jest.mock('../components/AquaHeader', () => ({
  AquaHeader: jest.requireActual('react-native').View,
}));
it('asks for an unknown track, restores a pending selection and locks the completed French challenge', async () => {
  const day = localDay(),
    q = questionsFor('test-screen', 'math', day).fr;
  const first = await render(<DailyScreen />);
  await fireEvent.press(await first.findByText('Mathématiques'));
  await fireEvent.press(first.getByText(q.options[q.correct]));
  await first.unmount();
  expect(await rewardScore('test-screen', [])).toBe(0);
  const next = await render(<DailyScreen />);
  await next.findByText(q.prompt);
  await fireEvent.press(next.getByText('Valider'));
  await next.findByText(/Bonne réponse/);
  await next.unmount();
  const final = await render(<DailyScreen />);
  await final.findByText(/Bonne réponse/);
  expect(final.queryByText('Valider')).toBeNull();
  expect(await rewardScore('test-screen', [])).toBe(20);
});
