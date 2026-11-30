export const kaiPeriodKinds = ['all', 'week', 'month', 'custom'] as const;
export type KaiPeriodKind = typeof kaiPeriodKinds[number];

export type KaiPeriod = {
  kind: KaiPeriodKind;
  start: string;
  end: string;
};

export function isKaiDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(+date) && date.toISOString().slice(0, 10) === value;
}

export function validKaiDates(start: unknown, end: unknown) {
  return isKaiDate(start) && isKaiDate(end) && start <= end;
}
