import {useState} from 'react';
import {DateTime} from 'luxon';
import {kaiTeacherWeek, minimumKaiWindow} from './kai-teacher-load';
import {kaiZone, type KaiSchedule, type KaiSelection} from './kai-types';
import type {KaiScheduleState} from './useKaiSchedule';

const plurals = new Intl.PluralRules('ru');
const pairWord = (count: number) => {
  const form = plurals.select(count);
  return form === 'one' ? 'пара' : form === 'few' ? 'пары' : 'пар';
};

function duration(total: number) {
  const hours = Math.floor(total / 60);
  const minutes = total % 60;
  return [hours && hours + ' ч', minutes && minutes + ' мин'].filter(Boolean).join(' ');
}

const time = (value: number) => DateTime.fromMillis(value, {zone: kaiZone}).toFormat('HH:mm');

export function KaiTeacherLoad({week, schedule, group, groupSchedule, onFindGroup}: {
  week: DateTime;
  schedule: KaiSchedule;
  group: KaiSelection | null;
  groupSchedule: KaiScheduleState;
  onFindGroup?: () => void;
}) {
  const days = kaiTeacherWeek(week, schedule, group ? groupSchedule.data : null);
  const busiest = days.reduce((highest, day) => day.slots.length > highest.slots.length ? day : highest, days[0]);
  const [selectedDay, setSelectedDay] = useState(busiest.key);
  const active = days.find(day => day.key === selectedDay) ?? busiest;
  const total = days.reduce((sum, day) => sum + day.slots.length, 0);
  const peak = busiest.slots.length || 1;
  const daysWithSharedGaps = days.filter(day => day.sharedGaps?.length);
  const gaps = group ? active.sharedGaps : active.gaps;
  const stale = group && groupSchedule.error && groupSchedule.data;
  const incomplete = group && groupSchedule.data && (schedule.undated > 0 || groupSchedule.data.undated > 0);
  const gapStatus = group && active.sharedGaps === null
    ? groupSchedule.loading && !groupSchedule.data
      ? 'Загружаем расписание группы…'
      : 'Для этого дня нет данных по группе.'
    : 'На этот день подходящих окон нет.';

  return <section className="kai-teacher-load" aria-labelledby="kai-load-title">
    <div className="kai-load-heading">
      <div>
        <h3 id="kai-load-title">Учебная нагрузка</h3>
        <p className="hint">{total} {pairWord(total)} за неделю</p>
      </div>
      <span>Пар в день</span>
    </div>
    <div className="kai-load-chart" role="group" aria-label="Количество пар по дням недели">
      {days.map(day => {
        const count = day.slots.length;
        const fullDate = day.date.setLocale('ru').toFormat('cccc, d MMMM');
        return <button type="button" key={day.key} aria-pressed={day.key === active.key}
          aria-label={fullDate + ', ' + count + ' ' + pairWord(count)} onClick={() => setSelectedDay(day.key)}>
          <span className="kai-load-count">{count}</span>
          <span className="kai-load-track" aria-hidden="true"><span style={{'--kai-load-fill': (count / peak * 100) + '%'} as React.CSSProperties}/></span>
          <span className="kai-load-label">{day.date.setLocale('ru').toFormat('ccc')}</span>
        </button>;
      })}
    </div>
    {daysWithSharedGaps.length > 0 && <p className="kai-load-overview hint">
      Общие окна на неделе: {daysWithSharedGaps.map(day => day.date.setLocale('ru').toFormat('ccc')).join(', ')}.
    </p>}
    <div className="kai-load-detail">
      <header className="kai-load-heading" aria-live="polite">
        <h4>{active.date.setLocale('ru').toFormat('cccc, d MMMM')}</h4>
        <span>{active.slots.length ? duration(active.minutes) + ' занятий' : 'Пар в расписании нет'}</span>
      </header>
      {active.slots.length > 0 && <ul className="kai-load-classes">
        {active.slots.map(slot => <li key={slot.start}><span>{time(slot.start)}–{time(slot.end)}</span><span>{slot.subjects.join(' / ')}</span></li>)}
      </ul>}
      <div className="kai-load-windows">
        <h4>{group ? 'Общие окна с группой ' + group.label : 'Окна преподавателя'}</h4>
        <p className="hint">Промежутки от {minimumKaiWindow} мин между занятиями преподавателя.</p>
        {gaps?.length ? <>
          <ul className="kai-load-gaps" aria-label="Время по Москве">
            {gaps.map(gap => <li key={gap.start}><b>{time(gap.start)}–{time(gap.end)}</b><span>{duration((gap.end - gap.start) / 60_000)}</span></li>)}
          </ul>
          <p className="hint">Время по МСК. О встрече договоритесь отдельно.</p>
        </> : <p className="hint">{gapStatus}</p>}
        {stale && <p className="hint">Используем сохранённое расписание группы.</p>}
        {incomplete && <p className="hint">В расписании КАИ есть записи без точных дат.</p>}
        {!group && onFindGroup && <button className="text-btn" type="button" onClick={onFindGroup}>Закрепить группу для сравнения</button>}
      </div>
    </div>
  </section>;
}
