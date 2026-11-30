import {DateTime} from 'npm:luxon@3.7.2';
import {admin, check, kaiSiteOrigin} from '../_shared/runtime.ts';
import {fetchKaiSchedule, validKaiSelection} from '../_shared/kai-source.ts';
import {kaiLessonKey, kaiSelectionKey} from '../_shared/kai-identity.ts';
import {validKaiDates, type KaiPeriod} from '../_shared/kai-period.ts';
import {kaiZone, type KaiSchedule, type KaiSelection} from '../_shared/kai-types.ts';

type Changes = {added: number; updated: number; removed: number};

export function kaiSyncWindow(value: unknown) {
  const today = DateTime.now().setZone(kaiZone).startOf('day');
  if (value == null) return {from: today, until: null};
  if (typeof value !== 'object') throw new Error('Выберите период переноса расписания.');
  const {kind, start, end} = value as Partial<KaiPeriod>;
  switch (kind) {
    case 'all': return {from: today, until: null};
    case 'week': return {from: today, until: today.plus({days: 7})};
    case 'month': return {from: today, until: today.plus({days: 30})};
    case 'custom':
      if (validKaiDates(start, end)) {
        return {
          from: DateTime.fromISO(start!, {zone: kaiZone}),
          until: DateTime.fromISO(end!, {zone: kaiZone}).plus({days: 1}),
        };
      }
      break;
  }
  throw new Error('Проверьте даты периода переноса расписания.');
}

export function kaiWindowIncludes(window: ReturnType<typeof kaiSyncWindow>, start: DateTime) {
  return start.isValid && start >= window.from && (window.until === null || start < window.until);
}

async function loadSchedule(selection: KaiSelection): Promise<KaiSchedule> {
  const {mode, id, form = ''} = selection;
  try {
    return await fetchKaiSchedule(mode, id, form, {cache: 'no-store'});
  } catch {
    const query = new URLSearchParams({mode, id, form, fresh: '1'});
    const response = await fetch(kaiSiteOrigin + '/api/kai/schedule?' + query, {signal: AbortSignal.timeout(9000)});
    if (!response.ok) throw new Error('Не удалось загрузить расписание КАИ');
    return await response.json();
  }
}

export async function reconcileKai(db: ReturnType<typeof admin>, userId: string, pin: unknown, window: ReturnType<typeof kaiSyncWindow>) {
  if (!pin || typeof pin !== 'object') throw new Error('Сначала закрепите расписание КАИ.');
  const {mode, id, form = ''} = pin as Partial<KaiSelection>;
  if ((mode !== 'group' && mode !== 'teacher') || typeof id !== 'string' || typeof form !== 'string' || !validKaiSelection(mode, id, form)) {
    throw new Error('Заново выберите группу или преподавателя в разделе «Расписание КАИ».');
  }

  const selection: KaiSelection = {mode, id, form: mode === 'group' ? form : '', label: ''};
  let schedule: KaiSchedule;
  try {
    schedule = await loadSchedule(selection);
  } catch {
    return {warning: 'Сайт КАИ недоступен. Ранее перенесённые пары сохранены.'};
  }
  if (!schedule.lessons.length) {
    return {warning: 'КАИ вернул пустое расписание. Ранее перенесённые пары сохранены.'};
  }

  // The portal lists the current timetable. An earlier custom range can
  // import available lessons, but absence before the first date proves nothing.
  const today = DateTime.now().setZone(kaiZone).startOf('day');
  const earliest = DateTime.fromISO(schedule.lessons[0].date, {zone: kaiZone});
  const from = window.from < today && earliest > window.from ? earliest : window.from;
  if (window.until && from >= window.until) {
    return {warning: 'На сайте КАИ нет данных за выбранный период. Ранее перенесённые пары сохранены.'};
  }
  const rows = new Map<string, {
    key: string; title: string; description: string; location: string; start_time: string; end_time: string; groups: Set<string>;
  }>();
  for (const lesson of schedule.lessons) {
    const start = DateTime.fromISO(lesson.date + 'T' + lesson.time, {zone: kaiZone});
    if (!kaiWindowIncludes(window, start)) continue;
    const key = kaiLessonKey(lesson);
    const location = [lesson.building && 'Корпус ' + lesson.building, lesson.room && 'ауд. ' + lesson.room].filter(Boolean).join(', ');
    const previous = rows.get(key);
    if (previous) {
      for (const group of lesson.groups) previous.groups.add(group);
      if (location && !previous.location.split(' / ').includes(location)) {
        previous.location = [previous.location, location].filter(Boolean).join(' / ');
      }
      continue;
    }
    rows.set(key, {
      key,
      title: Array.from(lesson.subject).slice(0, 120).join(''),
      description: ['Расписание КАИ', lesson.kind, lesson.teacher].filter(Boolean).join('\n'),
      location,
      start_time: start.toISO()!,
      end_time: start.plus({minutes: 90}).toISO()!,
      groups: new Set(lesson.groups),
    });
  }

  const complete = schedule.undated === 0;
  const changes = check(await db.rpc('reconcile_kai_events_in_period', {
    p_user: userId, p_group: kaiSelectionKey(selection), p_from: from.toISO(), p_until: window.until?.toISO() ?? null,
    p_lessons: [...rows.values()].map(({groups, ...row}) => ({
      ...row,
      description: mode === 'teacher' && groups.size
        ? row.description + '\nГруппы: ' + [...groups].sort().join(', ')
        : row.description,
    })),
    p_remove_missing: complete,
  })) as Changes;
  return {
    changes,
    warning: complete ? '' : 'В части расписания КАИ нет точных дат. Пропавшие пары пока сохранены.',
  };
}
