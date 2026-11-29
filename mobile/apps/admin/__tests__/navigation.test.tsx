import { render, waitFor } from '@testing-library/react-native';
import OverviewScreen from '../app/(tabs)/index';
import { AdminAuthProvider } from '../lib/admin-auth';

// The dashboard's network client is exercised by integration tests.  This
// rendering test deliberately uses the no-client state, so it stays fast and
// never opens a realtime connection in Jest.
jest.mock('../lib/supabase', () => ({ supabase: null }));

it('renders the admin shell', async () => {
  const screen = await render(<AdminAuthProvider><OverviewScreen /></AdminAuthProvider>);
  expect(screen.getByText('Rafeeq Admin')).toBeTruthy();
  await waitFor(() => expect(screen.getByText('Supabase is not configured.')).toBeTruthy());
});

