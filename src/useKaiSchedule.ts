import {useCallback, useEffect, useMemo, useState} from 'react';
import {readLocal, writeLocal} from './data';
import {fetchKaiMatches, fetchKaiSchedule, validKaiQuery, validKaiSelection} from './kai-source';
import type {KaiMode, KaiSchedule, KaiSelection} from './kai-types';

const cacheKey = 'eventflow-kai-timetables-v1';
const refreshInterval = 15 * 60_000;
type Cache = Record<string, KaiSchedule>;
type ScheduleState = {key: string; data: KaiSchedule | null; loading: boolean; error: string};

export const kaiSelectionKey = (choice: KaiSelection) => [choice.mode, choice.id, choice.form ?? ''].join(':');
export const sameKaiSelection = (a: KaiSelection | null, b: KaiSelection | null) =>
  !!a && !!b && kaiSelectionKey(a) === kaiSelectionKey(b);

async function request<T>(route: string, params: URLSearchParams, signal: AbortSignal, cache: RequestCache = 'default'): Promise<T> {
  const response = await fetch(`/api/kai/${route}?${params}`, {signal, cache});
  if (!response.headers.get('content-type')?.includes('application/json')) {
    throw new Error('Расписание КАИ недоступно. Попробуйте ещё раз.');
  }
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || 'Не удалось загрузить расписание');
  return result as T;
}

async function withKaiFallback<T>(direct: () => Promise<T>, proxy: () => Promise<T>, signal: AbortSignal) {
  try {
    return await direct();
  } catch {
    signal.throwIfAborted();
    return proxy();
  }
}

export async function searchKai(mode: KaiMode, query: string, signal: AbortSignal) {
  query = query.trim().normalize('NFC');
  if (!validKaiQuery(mode, query)) throw new Error(mode === 'group' ? 'Введите номер группы' : 'Введите фамилию преподавателя');
  return withKaiFallback(
    () => fetchKaiMatches(mode, query, {signal}),
    () => request<KaiSelection[]>('search', new URLSearchParams({mode, q: query}), signal),
    signal,
  );
}

export function useKaiSchedule(choice: KaiSelection | null) {
  const key = choice ? kaiSelectionKey(choice) : '';
  const mode = choice?.mode;
  const id = choice?.id;
  const form = choice?.form;
  const cached = useMemo(() => key ? readLocal<Cache>(cacheKey, {})[key] ?? null : null, [key]);
  const [state, setState] = useState<ScheduleState | null>(null);
  const [attempt, setAttempt] = useState(0);
  const refresh = useCallback(() => setAttempt(value => value + 1), []);

  useEffect(() => {
    if (!key || !mode || !id) return;
    const controller = new AbortController();
    const params = new URLSearchParams({mode, id});
    if (form) params.set('form', form);
    const fetchSchedule = (force: boolean) => {
      setState(previous => ({key, data: previous?.key === key ? previous.data : cached, loading: true, error: ''}));
      const {signal} = controller;
      const cache = force ? 'reload' : 'default';
      const load = () => {
        if (!validKaiSelection(mode, id, form ?? '')) throw new Error('Выберите результат поиска');
        return fetchKaiSchedule(mode, id, form ?? '', {signal, cache});
      };
      withKaiFallback(load, () => request<KaiSchedule>('schedule', params, signal, cache), signal).then(data => {
        if (controller.signal.aborted) return;
        setState({key, data, loading: false, error: ''});
        try {
          const old = Object.entries(readLocal<Cache>(cacheKey, {})).filter(([saved]) => saved !== key);
          old.sort((a, b) => Date.parse(b[1].fetchedAt) - Date.parse(a[1].fetchedAt));
          writeLocal(cacheKey, Object.fromEntries([[key, data], ...old.slice(0, 7)]));
        } catch {
          // In-session data still works if browser storage is full or disabled.
        }
      }).catch(reason => {
        if (controller.signal.aborted) return;
        setState(previous => ({key, data: previous?.key === key ? previous.data : cached, loading: false,
          error: reason instanceof Error ? reason.message : 'Сайт КАИ недоступен.'}));
      });
    };
    fetchSchedule(attempt > 0);
    const timer = window.setInterval(() => fetchSchedule(true), refreshInterval);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [key, mode, id, form, cached, attempt]);

  return {...(state?.key === key ? state : {data: cached, loading: !!key, error: ''}), refresh};
}

export type KaiScheduleState = ReturnType<typeof useKaiSchedule>;
