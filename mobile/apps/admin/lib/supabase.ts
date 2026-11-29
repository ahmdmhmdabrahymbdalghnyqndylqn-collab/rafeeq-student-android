import 'react-native-url-polyfill/auto';
import * as SecureStore from 'expo-secure-store';
import { AppState, Platform } from 'react-native';
import { createRafeeqSupabaseClient, rafeeqPublicConfig } from '@rafeeq/core';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL || rafeeqPublicConfig.supabaseUrl;
const publishableKey =
  process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || rafeeqPublicConfig.supabasePublishableKey;

export const supabase = url && publishableKey
  ? createRafeeqSupabaseClient(
    { EXPO_PUBLIC_SUPABASE_URL: url, EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publishableKey, EXPO_PUBLIC_TEACHER_API_URL: process.env.EXPO_PUBLIC_TEACHER_API_URL ?? 'https://rafeeq-private-teacher.ahmdmhmdabrahymbdalghnyqndylqn.workers.dev' },
    { getItem: SecureStore.getItemAsync, setItem: SecureStore.setItemAsync, removeItem: SecureStore.deleteItemAsync },
  )
  : null;

if (supabase && Platform.OS !== 'web') {
  if (AppState.currentState === 'active') supabase.auth.startAutoRefresh();
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

