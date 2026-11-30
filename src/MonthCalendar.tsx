import {useMemo} from 'react';
import {DateTime} from 'luxon';
import {colors,type Plan,type Occurrence} from './domain';
import {monthCalendarDays} from './month-calendar';

export function MonthCalendar({events,date,category,loading,onDate,onEvent,onAdd}:{events:Plan[];date:DateTime;category:string;loading:boolean;onDate:(d:DateTime)=>void;onEvent:(e:Occurrence)=>void;onAdd:()=>void}){
 const days=useMemo(()=>monthCalendarDays(events,date,category),[events,date.toISO(),category]);
 const selected=days.find(d=>d.day.hasSame(date,'day'))!;
 const today=DateTime.now().setZone(date.zoneName!);
 return <div className="month-agenda">
  <section className="month-picker" aria-label="Выбрать день месяца">
   <h2>{date.setLocale('ru').toFormat('LLLL yyyy')}</h2>
   <div className="month-weekdays" aria-hidden="true">{['Пн','Вт','Ср','Чт','Пт','Сб','Вс'].map(d=><span key={d}>{d}</span>)}</div>
   <div className="month-dates">{days.map(({day,events:list})=><button type="button" key={day.toISODate()} className={'month-date '+(day.month!==date.month?'outside-month ':'')+(day.hasSame(today,'day')?'is-today':'')} aria-pressed={day.hasSame(date,'day')} aria-current={day.hasSame(today,'day')?'date':undefined} aria-label={day.setLocale('ru').toFormat('d MMMM yyyy')+` · событий: ${list.length}`} onClick={()=>onDate(day)}><span>{day.day}</span><span className="month-marks" aria-hidden="true">{list.slice(0,3).map(e=><i key={e.instance_id} style={{background:colors[e.category]}}/>)}{list.length>3&&<small>+{list.length-3}</small>}</span></button>)}</div>
   <p className="month-help">Выберите дату в календаре</p>
  </section>
  <section className="month-day-agenda" aria-label="События выбранного дня">
   <div className="month-selected-heading"><div><span className="eyebrow">События дня</span><h2>{date.setLocale('ru').toFormat('cccc, d MMMM')}</h2></div><span className="count-badge" aria-label="Количество событий">{selected.events.length}</span></div>
   <div aria-live="polite" className="sr-only">{date.setLocale('ru').toFormat('d MMMM')}, событий: {selected.events.length}</div>
   {loading?<p className="loading">Загружаем события…</p>:selected.events.length?<div className="month-agenda-cards">{selected.events.map(e=>{
    const start=DateTime.fromISO(e.occurrence_start,{zone:date.zoneName!});const end=DateTime.fromISO(e.occurrence_end,{zone:date.zoneName!});
    const time=e.all_day?'Весь день':start.toFormat(start.hasSame(date,'day')?'HH:mm':'dd.LL HH:mm')+' — '+end.toFormat(end.hasSame(date,'day')?'HH:mm':'dd.LL HH:mm');
    return <button type="button" className={'month-agenda-card '+(e.status==='done'?'done':'')} key={e.instance_id} onClick={()=>onEvent(e)} aria-label={'Открыть событие «'+e.title+'», '+time}>
     <span className="month-agenda-time">{time}</span><span className="month-agenda-title">{e.title}</span><span className="month-agenda-category"><i style={{background:colors[e.category]}}/>{e.kai||e.kai_key?'Пара КАИ':e.category}{e.status==='done'?' · Завершено':''}</span>{e.location&&<span className="month-agenda-place">{e.location}</span>}{!!e.kai?.conflicts.length&&<span className="kai-conflict-label">⚠ Пересечение с личным планом</span>}<span className="month-agenda-arrow" aria-hidden="true">›</span>
    </button>;
   })}</div>:<div className="month-no-events"><h3>{category==='Все'?'На этот день планов нет':'Нет событий в этой категории'}</h3><p>{category==='Все'?'Добавьте событие или выберите другую дату.':'Выберите другую дату или измените фильтр.'}</p><button className="secondary" onClick={onAdd}>Добавить событие</button></div>}
   {selected.events.length>0&&<button className="text-btn month-add-event" onClick={onAdd}>+ Добавить событие на этот день</button>}
  </section>
 </div>;
}
