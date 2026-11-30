import {useEffect, useState} from 'react';
import {DateTime} from 'luxon';
import {ArrowUpRight, CalendarDays, Check, ChevronLeft, ChevronRight, Clock3, GraduationCap, MapPin, RefreshCw, Search} from 'lucide-react';
import {kaiKind, kaiLocation, kaiTimes, type KaiCalendarInfo} from './kai-calendar';
import {kaiPages, kaiZone, type KaiMode, type KaiSelection} from './kai-types';
import {kaiSelectionKey, sameKaiSelection, searchKai, useKaiSchedule, type KaiScheduleState} from './useKaiSchedule';
import {KaiTeacherLoad} from './KaiTeacherLoad';
import './kai.css';

function ScheduleSearch({mode, onSelect}: {mode: KaiMode; onSelect: (choice: KaiSelection) => void}) {
  const [query, setQuery] = useState('');
  const [result, setResult] = useState<{query: string; items: KaiSelection[]; error?: string}>();
  const term = query.trim();
  useEffect(() => {
    if (term.length < 2) return;
    const control = new AbortController();
    const timer = window.setTimeout(() => {
      searchKai(mode, term, control.signal).then(items => {
        if (!control.signal.aborted) setResult({query: term, items});
      }).catch(reason => {
        if (!control.signal.aborted) setResult({query: term, items: [], error: (reason as Error).message});
      });
    }, 300);
    return () => {window.clearTimeout(timer); control.abort();};
  }, [mode, term]);
  const matches = result?.query === term ? result : null;
  return <div className="kai-search">
    <label htmlFor="kai-search">{mode === 'group' ? 'Номер группы' : 'Фамилия преподавателя'}</label>
    <div className="searchbar kai-search-field">
      <Search size={18}/>
      <input id="kai-search" type="search" inputMode={mode === 'group' ? 'numeric' : 'search'}
        placeholder={mode === 'group' ? 'Например, 1101' : 'Например, Аникин'} value={query}
        onChange={e => {setQuery(e.target.value); setResult(undefined);}} maxLength={mode === 'group' ? 10 : 60}/>
    </div>
    {term.length >= 2 && (
      !matches ? <p className="hint" role="status">Ищем в расписании КАИ…</p>
        : matches.error ? <p className="hint" role="status">{matches.error}</p>
        : matches.items.length === 0 ? <p className="hint" role="status">Совпадений нет</p>
        : <ul className="kai-matches" aria-label="Результаты поиска">{matches.items.map(choice =>
          <li key={kaiSelectionKey(choice)}><button type="button" onClick={() => {onSelect(choice); setQuery(''); setResult(undefined);}}>
            <span>{choice.label}</span><ChevronRight size={16}/>
          </button></li>
        )}</ul>
    )}
  </div>;
}

export function KaiScheduleStatus({state}: {state: KaiScheduleState}) {
  const updated = state.data && DateTime.fromISO(state.data.fetchedAt).setZone(kaiZone).setLocale('ru').toFormat('d MMMM, HH:mm');
  return <div className="kai-status">
    <p className="hint" role="status">
      {state.loading ? 'Обновляем расписание…' : state.error
        ? (state.data ? 'КАИ недоступен. Показана сохранённая копия.' : state.error)
        : null}
      {updated && <span>Обновлено {updated} (МСК)</span>}
    </p>
    <button className="icon-btn" type="button" onClick={state.refresh} disabled={state.loading}
      aria-label="Обновить расписание" title="Обновить расписание"><RefreshCw size={16}/></button>
  </div>;
}

export function KaiPage({pinned, pinnedState, onPin, onCalendar}: {
  pinned: KaiSelection | null; pinnedState: KaiScheduleState;
  onPin: (choice: KaiSelection | null) => void; onCalendar: () => void;
}) {
  const [mode, setMode] = useState<KaiMode>(pinned?.mode ?? 'group');
  const [selected, setSelected] = useState<Partial<Record<KaiMode, KaiSelection>>>({});
  const [week, setWeek] = useState(() => DateTime.now().setZone(kaiZone).startOf('week'));
  const [justPinned, setJustPinned] = useState(false);
  const pinnedInMode = pinned?.mode === mode ? pinned : null;
  const choice = selected[mode] ?? pinnedInMode;
  const isPinned = sameKaiSelection(choice, pinned);
  const lookedUp = useKaiSchedule(isPinned ? null : choice);
  const state = isPinned ? pinnedState : lookedUp;
  const myGroup = pinned?.mode === 'group' ? pinned : null;
  const pinLabel = pinned ? 'Закрепить вместо текущего' : mode === 'teacher' ? 'Закрепить моё расписание' : 'Сделать моей группой';
  const weekEnd = week.plus({days: 6});
  const start = week.toISODate()!;
  const end = weekEnd.toISODate()!;
  const lessons = state.data?.lessons ?? [];
  const visible = lessons.filter(lesson => lesson.date >= start && lesson.date <= end);
  const visibleDates = [...new Set(visible.map(lesson => lesson.date))];
  const nearest = lessons.find(lesson => lesson.date > end);
  const last = lessons.at(-1);
  const jumpDate = nearest ?? last;

  return <div className="kai-page">
    <div className="page-heading"><h1>Расписание КАИ</h1><p>Найдите пары своей группы или преподавателя.</p></div>
    <section className="kai-panel" aria-label="Поиск по расписанию">
      <div className="segmented kai-modes" role="group" aria-label="Вид расписания">
        {(['group','teacher'] as const).map(value => <button key={value} type="button" aria-pressed={mode === value}
          className={mode === value ? 'selected' : ''} onClick={() => {setMode(value); setJustPinned(false);}}>
          {value === 'group' ? 'По группе' : 'По преподавателю'}
        </button>)}
      </div>
      <ScheduleSearch key={mode} mode={mode} onSelect={item => {setSelected(previous => ({...previous, [mode]: item})); setJustPinned(false);}}/>
      {pinnedInMode && !isPinned && <button className="text-btn" type="button"
        onClick={() => {setSelected(previous => ({...previous, [mode]: pinnedInMode})); setJustPinned(false);}}>
        {mode === 'group' ? 'Моя группа ' : 'Моё расписание · '}{pinnedInMode.label}
      </button>}
    </section>
    {choice && <section className="kai-panel kai-results" aria-label="Занятия">
      <div className="kai-result-head">
        <div><h2>{mode === 'group' ? 'Группа ' : ''}{choice.label}</h2><span className="hint">Время КАИ (МСК)</span></div>
        {isPinned
          ? <div className="kai-group-actions"><span className="kai-saved"><Check size={15}/>{mode === 'group' ? 'Моя группа' : 'Моё расписание'}</span>
            <button className="text-btn" onClick={onCalendar} type="button">В календарь <ArrowUpRight size={15}/></button>
            <button className="text-btn kai-remove" type="button" onClick={() => {setSelected(previous => ({...previous, [mode]: choice})); onPin(null); setJustPinned(false);}}>Открепить</button></div>
          : <button className="secondary" type="button" disabled={!state.data}
            onClick={() => {onPin(choice); setJustPinned(true);}}>{pinLabel}</button>}
      </div>
      {justPinned && isPinned && <p className="hint" role="status">Закреплённое расписание видно в календаре на этом устройстве.</p>}
      <KaiScheduleStatus state={state}/>
      {state.data && <>
        <div className="kai-weekbar">
          <button className="icon-btn" type="button" aria-label="Предыдущая неделя" onClick={() => setWeek(week.minus({weeks: 1}))}><ChevronLeft size={18}/></button>
          <b>{week.setLocale('ru').toFormat('d MMM')} — {weekEnd.setLocale('ru').toFormat('d MMM yyyy')}</b>
          <button className="icon-btn" type="button" aria-label="Следующая неделя" onClick={() => setWeek(week.plus({weeks: 1}))}><ChevronRight size={18}/></button>
          <button className="text-btn" type="button" onClick={() => setWeek(DateTime.now().setZone(kaiZone).startOf('week'))}>Эта неделя</button>
        </div>
        {mode === 'teacher' && <KaiTeacherLoad key={kaiSelectionKey(choice) + ':' + start} week={week}
          schedule={state.data} group={myGroup} groupSchedule={pinnedState} onFindGroup={pinned ? undefined : () => setMode('group')}/>}
        {visibleDates.length ? visibleDates.map(date => <section key={date} className="kai-day">
          <h3>{DateTime.fromISO(date, {zone: kaiZone}).setLocale('ru').toFormat('cccc, d MMMM')}</h3>
          <ul>{visible.filter(lesson => lesson.date === date).map(lesson => <li key={JSON.stringify(lesson)}>
            <div className="kai-time">{lesson.time}–{kaiTimes(lesson).end.toFormat('HH:mm')}</div>
            <div className="kai-lesson"><b>{lesson.subject}</b>
              <p>{[kaiKind(lesson.kind), lesson.teacher, lesson.groups.length > 0 && 'гр. '+lesson.groups.join(', ')].filter(Boolean).join(' · ')}</p>
              {kaiLocation(lesson) && <p>{kaiLocation(lesson)}</p>}
            </div>
          </li>)}</ul>
        </section>) : <div className="kai-empty"><p>На эту неделю пар в расписании нет.</p>{jumpDate &&
          <button className="text-btn" type="button" onClick={() => setWeek(DateTime.fromISO(jumpDate.date, {zone: kaiZone}).startOf('week'))}>Перейти к неделе с парами <ArrowUpRight size={15}/></button>}</div>}
        {state.data.undated > 0 && <p className="hint">Часть записей КАИ не содержит точных дат или времени. Их можно сверить на сайте вуза.</p>}
      </>}
      <a className="kai-source" href={kaiPages[mode]} target="_blank" rel="noreferrer">Источник — сайт КАИ <ArrowUpRight size={14}/></a>
    </section>}
  </div>;
}

export function KaiLessonDetail({info, zone}: {info: KaiCalendarInfo; zone: string}) {
  const {lesson, conflicts} = info;
  const {start, end} = kaiTimes(lesson);
  return <>
    <span className="category kai-saved"><GraduationCap size={16}/>Пара КАИ{lesson.kind && ' · '+kaiKind(lesson.kind)}</span>
    <h2 className="detail-title">{lesson.subject}</h2>
    <div className="detail-meta"><CalendarDays size={18}/>{start.setZone(zone).setLocale('ru').toFormat('cccc, d MMMM yyyy')}</div>
    <div className="detail-meta"><Clock3 size={18}/>{start.setZone(zone).toFormat('HH:mm')} — {end.setZone(zone).toFormat('HH:mm')}<small>{zone}</small></div>
    {lesson.teacher && <p className="detail-meta">{lesson.teacher}</p>}
    {lesson.groups.length > 0 && <p className="detail-meta">Группы: {lesson.groups.join(', ')}</p>}
    {kaiLocation(lesson) && <div className="detail-meta"><MapPin size={18}/>{kaiLocation(lesson)}</div>}
    {conflicts.length > 0 && <section className="kai-conflicts">
      <h3>Пересечения с личными планами</h3>
      <ul>{conflicts.map((item, index) => <li key={index}>
        <b>{item.title}</b> · {item.allDay ? 'Весь день' : DateTime.fromISO(item.start).setZone(zone).toFormat('HH:mm') + '–' + DateTime.fromISO(item.end).setZone(zone).toFormat('HH:mm')}
      </li>)}</ul>
    </section>}
    <a className="kai-source" href={kaiPages.group} target="_blank" rel="noreferrer">Источник — сайт КАИ <ArrowUpRight size={14}/></a>
  </>;
}
