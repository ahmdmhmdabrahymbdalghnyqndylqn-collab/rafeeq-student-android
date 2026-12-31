import '../lib/error-monitor';
import '../lib/receipt-task';
import {useEffect} from 'react';
import {loadFeedback} from '../lib/feedback';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { AuthProvider } from '../lib/auth';
import { AppearanceProvider,useAppearance } from '../lib/appearance';
import { LocaleProvider } from '../lib/locale';

Notifications.setNotificationHandler({
  handleNotification: async n => ['daily-challenge','delivery-probe'].includes(String(n.request.content.data?.type))?{shouldShowBanner:false,shouldShowList:false,shouldPlaySound:false,shouldSetBadge:false}:({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

function RootStack(){useEffect(()=>{void loadFeedback()},[]);const {dark}=useAppearance();return <><StatusBar style={dark?"light":"dark"}/><Stack screenOptions={{animation:"fade",headerShown:false,contentStyle:{backgroundColor:dark?'#2A1C0D':'#FFFFFF'}}}/></>;}
export default function RootLayout() {
  return (
    <LocaleProvider>
      <AuthProvider>
        <AppearanceProvider><RootStack/></AppearanceProvider>
      </AuthProvider>
    </LocaleProvider>
  );
}
