import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';

import { supabase } from './supabase';
import { DeviceEventEmitter, Platform } from 'react-native';
import { randomUUID } from 'expo-crypto';
const CHANNEL_ID = 'study-reminders';

export type StudyTask = {
  id: string;
  subject: string;
  title: string;
  startsAt: string;
  endsAt: string;
  completed: boolean;
  reminderId?: string;
  studiedSeconds?: number;
  timerStarted?: string | null;
};

export type NewStudyTask = Omit<StudyTask, 'id' | 'completed' | 'reminderId'>;

export async function loadStudyTasks(): Promise<StudyTask[]> {
  const { client, user } = await account();
  const tasks: StudyTask[] = [];
  const pageSize = 250;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await client
      .from('study_tasks')
      .select('id,title,starts_at,ends_at,status,subject_label,studied_seconds,timer_started_at')
      .eq('user_id', user)
      .order('starts_at')
      .order('id')
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    if (!data?.length) break;
    const keys = data.map((row) => 'reminder.' + user + '.' + row.id);
    const reminders = new Map(await AsyncStorage.multiGet(keys));
    data.forEach((row, i) =>
      tasks.push({
        id: row.id,
        title: row.title,
        startsAt: row.starts_at,
        endsAt: row.ends_at,
        completed: row.status === 'completed',
        studiedSeconds: row.studied_seconds,
        timerStarted: row.timer_started_at,
        subject: row.subject_label ?? '',
        reminderId: reminders.get(keys[i]) ?? undefined,
      }),
    );
    if (data.length < pageSize) break;
  }
  return tasks;
}

async function account() {
  if (!supabase) throw new Error('Supabase unavailable');
  const { data } = await supabase.auth.getSession();
  if (!data.session) throw new Error('Sign in required');
  return { client: supabase, user: data.session.user.id };
}

export async function timeTask(task: StudyTask, action: 'start' | 'pause' | 'finish') {
  const { client } = await account();
  const { error } = await client.rpc('rafeeq_study_timer', { task: task.id, action });
  if (error) throw error;
  DeviceEventEmitter.emit('rafeeq.tasks.changed');
}

export async function updateTask(task: StudyTask, remove = false) {
  const { client, user } = await account();
  if (!remove && task.completed) return timeTask(task, 'finish');
  const query = remove
    ? client.from('study_tasks').delete()
    : client.from('study_tasks').update({ status: task.completed ? 'completed' : 'planned' });
  const { error } = await query.eq('id', task.id).eq('user_id', user).select('id').single();
  if (error) throw error;
  const reminderId = remove ? undefined : await installReminder(task, user).catch(() => undefined);
  DeviceEventEmitter.emit('rafeeq.tasks.changed');
  return reminderId;
}

export async function createStudyTask(
  input: NewStudyTask,
  studentName?: string,
): Promise<StudyTask> {
  const task: StudyTask = { ...input, id: randomUUID(), completed: false };
  const { client, user } = await account();
  const { error } = await client.rpc('rafeeq_add_study_task', {
    task_id: task.id,
    task_title: task.title,
    task_subject: task.subject,
    starts: task.startsAt,
    ends: task.endsAt,
  });
  if (error) throw error;
  const reminderId = await installReminder(task, user, studentName).catch(() => undefined);
  DeviceEventEmitter.emit('rafeeq.tasks.changed');
  return reminderId ? { ...task, reminderId } : task;
}

export async function removeReminder(task: StudyTask): Promise<void> {
  if (task.reminderId)
    await Notifications.cancelScheduledNotificationAsync(task.reminderId).catch(() => undefined);
}

async function installReminder(task: StudyTask, user: string, studentName?: string) {
  if (!(await remindersEnabled(user))) return;
  const reminderId = await scheduleReminder(task, user, studentName);
  if (reminderId) await AsyncStorage.setItem('reminder.' + user + '.' + task.id, reminderId);
  return reminderId;
}

async function scheduleReminder(
  task: StudyTask,
  user: string,
  studentName?: string,
): Promise<string | undefined> {
  const start = new Date(task.startsAt);
  if (!Number.isFinite(start.getTime()) || start.getTime() <= Date.now()) return undefined;
  if (Platform.OS === 'android') {
    const channel = await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Study reminders',
      importance: AndroidImportance.HIGH,
      vibrationPattern: [0, 200, 150, 200],
      lightColor: '#0B9F7A',
      sound: 'default',
    });
    if (channel && channel.importance === AndroidImportance.NONE) return;
  }
  const existing = await Notifications.getPermissionsAsync();
  const permission = existing.granted ? existing : await Notifications.requestPermissionsAsync();
  if (!permission.granted) return undefined;

  const name = studentName?.trim();
  const english = (await SecureStore.getItemAsync('rafeeq.locale').catch(() => null)) === 'en';
  const greeting = english
    ? name
      ? `Time to study, ${name}`
      : 'Time to study'
    : name
      ? `حان موعدك يا ${name}`
      : 'حان موعد دراستك';
  if (start.getTime() <= Date.now()) return;
  return Notifications.scheduleNotificationAsync({
    identifier: 'study-' + task.id,
    content: {
      title: 'Rafeeq',
      body: `${greeting} — ${task.subject} · ${task.title}`,
      sound: 'default',
      data: { type: 'study-start', userId: user, taskId: task.id, startsAt: task.startsAt },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: start,
      channelId: CHANNEL_ID,
    },
  });
}

export async function remindersEnabled(user: string) {
  return (await AsyncStorage.getItem('rafeeq.reminders.' + user)) !== 'off';
}

export async function configureReminders(enabled: boolean) {
  const { user } = await account();
  const tasks = enabled ? await loadStudyTasks() : [];
  if (enabled) {
    if (Platform.OS === 'android')
      await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
        name: 'Study reminders',
        importance: AndroidImportance.HIGH,
        sound: 'default',
      });
    const permission = await Notifications.requestPermissionsAsync();
    if (!permission.granted) throw new Error('permission');
  }
  await AsyncStorage.setItem('rafeeq.reminders.' + user, enabled ? 'on' : 'off');
  const pending=await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(pending.filter(({content:{data}})=>data?.type==='study-start'&&data.userId===user)
    .map(({identifier})=>Notifications.cancelScheduledNotificationAsync(identifier)));
  for (const task of tasks.filter(
    (item) => !item.completed && Date.parse(item.startsAt) > Date.now(),
  )) {
    await installReminder(task, user);
  }
}
