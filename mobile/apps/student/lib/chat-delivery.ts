export function mergeMessages<T extends { id: string; delivered?: boolean }>(old: T[], fresh: T[]) {
  const all = new Map(old.map((m) => [m.id, m]));
  for (const item of fresh)
    all.set(item.id, { ...item, delivered: !!(item.delivered || all.get(item.id)?.delivered) });
  return Array.from(all.values());
}
