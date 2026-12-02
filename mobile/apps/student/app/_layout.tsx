import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { AuthProvider } from '../lib/auth';
import { AppearanceProvider,useAppearance } from '../lib/appearance';
import { LocaleProvider } from '../lib/locale';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

function RootStack(){const {dark}=useAppearance();return <><StatusBar style={dark?"light":"dark"}/><Stack screenOptions={{headerShown:false,contentStyle:{backgroundColor:dark?'#070D10':'#FFFFFF'}}}/></>;}
export default function RootLayout() {
  return (
    <LocaleProvider>
      <AuthProvider>
        <AppearanceProvider><RootStack/></AppearanceProvider>
      </AuthProvider>
    </LocaleProvider>
  );
}
