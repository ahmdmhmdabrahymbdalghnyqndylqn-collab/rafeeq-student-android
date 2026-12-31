export const studentDsn = 'https://1865dcec1c733923b8ddf32e020db6e3@o4512668348907520.ingest.us.sentry.io/4512697641336832';
export const areas = ['chat.refresh', 'teacher.answer', 'teacher.exam'] as const;
export type Area = typeof areas[number];

// Build a new event rather than scrubbing arbitrary student-provided strings.
export function privateReport(event: {
  event_id?: string;
  timestamp?: number;
  message?: string;
  exception?: { values?: { type?: string; stacktrace?: {frames?: {lineno?:number;colno?:number}[]} }[] };
}) {
  const area = areas.find(name => name === event.message);
  const last = event.exception?.values?.slice(-1)[0];
  const type = ['TypeError','RangeError','ReferenceError','SyntaxError'].find(t=>t===last?.type) ?? 'Error';
  const frames = last?.stacktrace?.frames?.slice(-25).map(({lineno,colno})=>({
    filename:'app:///index.android.bundle',lineno,colno
  }));
  return {
    type:undefined, event_id:event.event_id, timestamp:event.timestamp, platform:'javascript',
    ...(area ? {message:area} : {exception:{values:[{type,value:'Student app exception',stacktrace:{frames}}]}})
  };
}
