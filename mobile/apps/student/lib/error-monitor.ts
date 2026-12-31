import * as Sentry from '@sentry/react-native';
import { studentDsn, privateReport, type Area } from './error-policy';

if (!__DEV__) {
  Sentry.init({
    dsn: studentDsn,
    enableNative: false,
    sendDefaultPii: false,
    maxBreadcrumbs: 0,
    enableAutoSessionTracking: false,
    enableLogs: false,
    beforeSend: privateReport,
  });
}
const lastReport = new Map<Area,number>();
export function reportFailure(area: Area) {
  const now = Date.now();
  if (__DEV__ || now - (lastReport.get(area) ?? 0) < 300000) return;
  lastReport.set(area,now);
  Sentry.captureMessage(area,'error');
}
