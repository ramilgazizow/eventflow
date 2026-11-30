import {kaiPages, type KaiLesson, type KaiMode, type KaiSchedule, type KaiSelection} from './kai-types.ts';

const sources = {
  group: {portlet: 'pubStudentSchedule_WAR_publicStudentSchedule10', search: 'getGroupsURL', label: 'group'},
  teacher: {portlet: 'pubLecturerSchedule_WAR_publicLecturerSchedule10', search: 'getLecturersURL', label: 'lecturer'},
} as const;

const text = (value: unknown) => typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '';
const isRecord = (value: unknown): value is Record<string, unknown> => !!value && typeof value === 'object' && !Array.isArray(value);
const validId = /^[a-z0-9_.@-]{1,80}$/i;
const classTime = /^([01]\d|2[0-3]):[0-5]\d$/;

function endpoint(mode: KaiMode, resource: string) {
  const url = new URL(kaiPages[mode]);
  url.search = new URLSearchParams({
    p_p_id: sources[mode].portlet, p_p_lifecycle: '2', p_p_state: 'normal', p_p_mode: 'view',
    p_p_resource_id: resource, p_p_cacheability: 'cacheLevelPage', p_p_col_id: 'column-1', p_p_col_count: '1',
  }).toString();
  return url;
}

async function load(url: URL, options: RequestInit, body?: URLSearchParams): Promise<unknown> {
  // The university uses POST for a read-only timetable lookup.
  const controller = new AbortController();
  const cancel = () => controller.abort();
  if (options.signal?.aborted) cancel();
  options.signal?.addEventListener('abort', cancel, {once: true});
  const timeout = setTimeout(cancel, 8_000);
  try {
    const response = await fetch(url, {
      method: body ? 'POST' : 'GET', body, headers: {accept: 'application/json'},
      cache: options.cache, signal: controller.signal, credentials: 'omit', redirect: 'error',
    });
    if (!response.ok) throw new Error('КАИ HTTP ' + response.status);
    return await response.json();
  } finally {
    clearTimeout(timeout);
    options.signal?.removeEventListener('abort', cancel);
  }
}

function validDate(year: number, month: number, day: number) {
  const value = new Date(Date.UTC(year, month - 1, day));
  return value.getUTCFullYear() === year && value.getUTCMonth() === month - 1 && value.getUTCDate() === day ? value : null;
}

function dateTokens(note: string) {
  return Array.from(note.matchAll(/(?:^|[\s,;])(\d{1,2})\.(\d{1,2})(?:\.(\d{4}))?\.?(?=$|[\s,;])/g), match => ({
    day: Number(match[1]), month: Number(match[2]), year: match[3] ? Number(match[3]) : null,
  }));
}

/** The portal lists DD.MM and weekday, with Monday as 1. Use one academic year for the full response. */
export function normaliseKaiSchedule(raw: unknown, now = new Date()): KaiSchedule {
  if (!isRecord(raw) && !Array.isArray(raw)) throw new Error('Неожиданный формат расписания');
  const buckets = Object.values(raw);
  if (buckets.some(bucket => !Array.isArray(bucket))) throw new Error('Неожиданные данные расписания');
  const rawRows = buckets.flat();
  const rows = rawRows.filter(isRecord).map(row => ({
    dates: dateTokens(text(row.dayDate)),
    weekday: Number(row.dayNum),
    time: text(row.dayTime),
    subject: text(row.disciplName),
    kind: text(row.disciplType),
    teacher: text(row.prepodName),
    building: text(row.buildNum),
    room: text(row.audNum),
    group: text(row.group),
  }));
  const [year, month] = new Intl.DateTimeFormat('sv-SE', {timeZone: 'Europe/Moscow', year: 'numeric', month: '2-digit'})
    .format(now).split('-').map(Number);
  const currentYear = month >= 9 ? year : year - 1;
  const academicDate = (candidate: number, date: ReturnType<typeof dateTokens>[number]) =>
    validDate(date.year ?? (date.month >= 9 ? candidate : candidate + 1), date.month, date.day);
  const score = (candidate: number) => rows.reduce((total, row) => total + row.dates.filter(date => {
    if (date.year) return false;
    const value = academicDate(candidate, date);
    return value && (value.getUTCDay() || 7) === row.weekday;
  }).length, 0);
  const academicYear = [currentYear, currentYear - 1, currentYear + 1]
    .map(candidate => ({candidate, matches: score(candidate)}))
    .sort((a, b) => b.matches - a.matches)[0].candidate;
  const lessons = new Map<string, KaiLesson>();
  let undated = rawRows.length - rows.length;

  for (const row of rows) {
    const dates = row.dates.map(date => academicDate(academicYear, date)).filter(date => date !== null);
    if (!row.subject || !classTime.test(row.time) || !dates.length) {
      undated++;
      continue;
    }
    if (dates.length < row.dates.length) undated++;
    for (const value of dates) {
      const date = value.toISOString().slice(0, 10);
      const key = JSON.stringify([date, row.time, row.subject, row.kind, row.teacher, row.building, row.room]);
      let lesson = lessons.get(key);
      if (!lesson) {
        lesson = {date, time: row.time, subject: row.subject, kind: row.kind, teacher: row.teacher,
          building: row.building, room: row.room, groups: []};
        lessons.set(key, lesson);
      }
      if (row.group && !lesson.groups.includes(row.group)) lesson.groups.push(row.group);
    }
  }
  return {
    lessons: [...lessons.values()].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time) || a.subject.localeCompare(b.subject)),
    fetchedAt: now.toISOString(),
    undated,
  };
}

export const validKaiQuery = (mode: KaiMode, query: string) =>
  (mode === 'group' ? /^\d{2,10}$/ : /^[\p{L}\p{M} .'’\-]{2,60}$/u).test(query);

export const validKaiSelection = (mode: KaiMode, id: string, form: string) =>
  validId.test(id) && (mode !== 'group' || (/^\d+$/.test(id) && validId.test(form)));

export async function fetchKaiMatches(mode: KaiMode, query: string, options: RequestInit = {}): Promise<KaiSelection[]> {
  const source = endpoint(mode, sources[mode].search);
  source.searchParams.set('query', query);
  const raw = await load(source, options);
  if (!Array.isArray(raw)) throw new Error('Неожиданный формат поиска');
  return raw.filter(isRecord).map((row): KaiSelection => ({
    mode, id: text(row.id), label: text(row[sources[mode].label]),
    ...(mode === 'group' ? {form: text(row.forma)} : {}),
  })).filter(result => validKaiSelection(result.mode, result.id, result.form ?? '') && result.label).slice(0, 20);
}

export async function fetchKaiSchedule(mode: KaiMode, id: string, form: string, options: RequestInit = {}): Promise<KaiSchedule> {
  const body = new URLSearchParams(mode === 'group' ? {groupId: id, programForm: form} : {prepodLogin: id});
  return normaliseKaiSchedule(await load(endpoint(mode, 'schedule'), options, body));
}
