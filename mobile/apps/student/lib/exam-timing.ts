export function examDeadline(count:number, now=Date.now()) {
  return now + count * 60_000;
}
export function examClock(deadline:number, now=Date.now()) {
  const seconds=Math.max(0,Math.ceil((deadline-now)/1000));
  return [Math.floor(seconds/60),seconds%60].map(part=>String(part).padStart(2,'0')).join(':');
}
