import {useEffect,useRef,useState,type ReactNode} from 'react';
import {DateTime} from 'luxon';
import {X,Check,Clock3,MapPin,Pencil,Trash2,Repeat2,Bell,CalendarDays,ArrowUpRight} from 'lucide-react';
import {categories,colors,validatePlan,type Plan,type Occurrence} from './domain';

export function Modal({title,children,onClose,wide=false}:{title:string;children:ReactNode;onClose:()=>void;wide?:boolean}){
 const ref=useRef<HTMLDialogElement>(null);
 useEffect(()=>{
  const d=ref.current!;const body=document.body;const scrollY=window.scrollY;
  const previous={position:body.style.position,top:body.style.top,left:body.style.left,right:body.style.right,width:body.style.width,overflow:body.style.overflow};
  // Safari needs a fixed body to keep a bottom sheet from dragging the page beneath it.
  Object.assign(body.style,{position:'fixed',top:`-${scrollY}px`,left:'0',right:'0',width:'100%',overflow:'hidden'});
  d.showModal();
  return()=>{d.close();Object.assign(body.style,previous);window.scrollTo(0,scrollY)};
 },[]);
 return <dialog ref={ref} className={'modal '+(wide?'wide':'')} onCancel={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose()}}><div className="sheet"><div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose} aria-label="Закрыть"><X size={20}/></button></div>{children}</div></dialog>;
}
export function EventEditor({event,date,zone,onSave,onClose}:{event?:Plan;date:string;zone:string;onSave:(e:Plan)=>Promise<void>;onClose:()=>void}){
 const start=event?DateTime.fromISO(event.start_time,{zone:event.timezone}):DateTime.fromISO(date,{zone}).set({hour:10});
 const end=event?DateTime.fromISO(event.end_time,{zone:event.timezone}):start.plus({hours:1});
 const [draft,setDraft]=useState<Plan>(event||{id:crypto.randomUUID(),title:'',description:'',start_time:start.toISO()!,end_time:end.toISO()!,timezone:zone,location:'',category:'Личное',recurrence_rule:'',reminders:[15],participants:[],status:'active',all_day:false,updated_at:''});
 const [sd,setSD]=useState(start.toISODate()!);const [ed,setED]=useState(end.toISODate()!);const [st,setST]=useState(start.toFormat('HH:mm'));const [et,setET]=useState(end.toFormat('HH:mm'));const [emails,setEmails]=useState(draft.participants.join(', '));
 const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 function set<K extends keyof Plan>(key:K,value:Plan[K]){setDraft(d=>({...d,[key]:value}))}
 async function submit(e:React.FormEvent){e.preventDefault();const from=DateTime.fromISO(sd+'T'+(draft.all_day?'00:00':st),{zone:draft.timezone});const to=DateTime.fromISO(ed+'T'+(draft.all_day?'00:00':et),{zone:draft.timezone});
  const p={...draft,title:draft.title.trim(),start_time:from.toISO()||'',end_time:(draft.all_day?to.plus({days:1}):to).toISO()||'',participants:[...new Set(emails.split(/[,;\n]/).map(x=>x.trim()).filter(Boolean))],updated_at:DateTime.now().toISO()!};
  const invalid=validatePlan(p);if(invalid){setError(invalid);return;}if(!draft.all_day&&(from.toFormat('HH:mm')!==st||to.toFormat('HH:mm')!==et)){setError('Это время не существует из-за перехода на летнее время. Выберите другое.');return;}
  setBusy(true);try{await onSave(p);onClose()}catch(err){setError((err as Error).message)}finally{setBusy(false)}
 }
 // All-day end is exclusive in storage, inclusive in the editor.
 useEffect(()=>{if(event?.all_day)setED(end.minus({days:1}).toISODate()!)},[]);
 return <Modal title={event?'Редактировать событие':'Новое событие'} onClose={onClose}><form onSubmit={submit} className="event-form">
  {event?.recurrence_rule&&<p className="hint">Изменения применятся ко всей серии повторений.</p>}
  <label>Название<input autoFocus value={draft.title} maxLength={120} required placeholder="Что запланируем?" onChange={e=>set('title',e.target.value)}/></label>
  <div className="form-grid schedule-grid"><label>Дата начала<input type="date" required value={sd} onChange={e=>{if(ed===sd)setED(e.target.value);setSD(e.target.value)}}/></label><label>Дата окончания<input type="date" required value={ed} onChange={e=>setED(e.target.value)}/></label></div>
  <label className="check-label"><input type="checkbox" checked={draft.all_day} onChange={e=>set('all_day',e.target.checked)}/>Весь день</label>
  {!draft.all_day&&<div className="form-grid schedule-grid"><label>Начало<input type="time" required value={st} onChange={e=>setST(e.target.value)}/></label><label>Конец<input type="time" required value={et} onChange={e=>setET(e.target.value)}/></label></div>}
  <div className="form-grid"><label>Категория<select value={draft.category} onChange={e=>set('category',e.target.value)}>{categories.map(c=><option key={c}>{c}</option>)}</select></label><label>Повторение<select value={draft.recurrence_rule} onChange={e=>set('recurrence_rule',e.target.value as Plan['recurrence_rule'])}><option value="">Не повторять</option><option value="DAILY">Каждый день</option><option value="WEEKLY">Каждую неделю</option><option value="MONTHLY">Каждый месяц</option></select></label></div>
  <label>Часовой пояс<ZoneSelect value={draft.timezone} onChange={x=>set('timezone',x)}/></label>
  <label>Место или ссылка<input value={draft.location} maxLength={300} placeholder="Аудитория, кафе, ссылка на встречу" onChange={e=>set('location',e.target.value)}/></label>
  <label>Описание<textarea value={draft.description} maxLength={5000} rows={3} placeholder="Детали, которые хочется запомнить" onChange={e=>set('description',e.target.value)}/></label>
  <fieldset><legend>Напомнить заранее</legend><div className="reminder-chips">{[5,15,30,60,1440].map(n=><label key={n} className={draft.reminders.includes(n)?'selected':''}><input type="checkbox" checked={draft.reminders.includes(n)} onChange={e=>set('reminders',e.target.checked?[...draft.reminders,n]:draft.reminders.filter(x=>x!==n))}/>{n<60?n+' мин':n===60?'1 час':'1 день'}</label>)}</div></fieldset>
  <label>Участники<input type="text" value={emails} onChange={e=>setEmails(e.target.value)} placeholder="email@example.com, через запятую"/><small>Список участников. Приглашения по почте не отправляются.</small></label>
  {event&&<label>Статус<select value={draft.status} onChange={e=>set('status',e.target.value as Plan['status'])}><option value="active">Запланировано</option><option value="done">Завершено</option><option value="cancelled">Отменено</option></select></label>}
  {error&&<p role="alert" className="error">{error}</p>}<button className="primary full" disabled={busy}>{busy?'Сохраняем…':event?'Сохранить изменения':'Создать событие'}<ArrowUpRight size={18}/></button>
 </form></Modal>;
}
export function ZoneSelect({value,onChange}:{value:string;onChange:(s:string)=>void}){const zones=[...new Set([value,...Intl.supportedValuesOf('timeZone')])];return <select value={value} onChange={e=>onChange(e.target.value)}>{zones.map(z=><option key={z} value={z}>{z.replaceAll('_',' ')}</option>)}</select>}
export function EventCard({event,zone,onEdit,onDelete,onComplete,onDetail,compact=false,timeline=false}:{event:Occurrence;zone:string;onEdit:()=>void;onDelete:()=>void;onComplete:()=>void;onDetail:()=>void;compact?:boolean;timeline?:boolean}){
 const startsAt = DateTime.fromISO(event.occurrence_start, {zone});
 const endsAt = DateTime.fromISO(event.occurrence_end, {zone});
 const reminder = event.reminders.length ? Math.min(...event.reminders) : null;
 const reminderText = reminder === null ? "Без напоминания" : "За " + (reminder < 60 ? reminder + " мин" : reminder === 60 ? "1 час" : "1 день");
 const done = event.status === "done";
 const kaiLesson=!!(event.kai||event.kai_key);
 return <article className={["event-card", done && "done", compact && "compact", timeline && "timeline", kaiLesson && "kai-timeline-event"].filter(Boolean).join(" ")} style={{"--category": colors[event.category] ?? colors["Другое"]} as React.CSSProperties}>
  <div className="event-time">
   {event.all_day ? <strong>Весь день</strong> : <>
    <time dateTime={event.occurrence_start}>{startsAt.toFormat("HH:mm")}</time>
    <time className="event-end" dateTime={event.occurrence_end}>{endsAt.toFormat("HH:mm")}</time>
   </>}
  </div>
  <div className="event-body">
   <span className="category"><span/>{kaiLesson?(timeline?'Пара КАИ':'Расписание КАИ'):event.category}{event.recurrence_rule && <Repeat2 size={16} aria-label="Повторяется"/>}</span>
   <button className="event-title" onClick={onDetail}>{event.title}</button>
   {event.location && <div className="meta"><MapPin size={16}/><span>{event.location}</span></div>}
   {!compact && !kaiLesson && (!timeline || reminder !== null) && <div className="meta reminder-note">{reminder !== null && <Bell size={16}/>}<span>{reminderText}</span></div>}
   {timeline && !!event.kai?.conflicts.length && <p className="meta kai-conflict-label">Пересечение с личным планом</p>}
  </div>
  {!kaiLesson && <div className="event-actions">
   {!compact && <>
    <button className="mini" onClick={onEdit} aria-label={"Редактировать " + event.title}><Pencil size={16}/></button>
    <button className={"mini " + (done ? "checked" : "")} onClick={onComplete} aria-label={done ? "Вернуть в планы" : "Завершить " + event.title}><Check size={16}/></button>
   </>}
   <button className="mini delete" onClick={onDelete} aria-label={"Удалить " + event.title}><Trash2 size={16}/></button>
  </div>}
 </article>;
}
export function Empty({title='На этот день планов нет',text='Добавьте событие или выберите другую дату.',action}:{title?:string;text?:string;action?:()=>void}){return <div className="empty"><span className="empty-icon"><CalendarDays size={26}/></span><h3>{title}</h3><p>{text}</p>{action&&<button className="text-btn" onClick={action}>Добавить событие <ArrowUpRight size={16}/></button>}</div>}
export function MiniMonth({date,onChange}:{date:DateTime;onChange:(d:DateTime)=>void}){const [month,setMonth]=useState(date.startOf('month'));useEffect(()=>setMonth(date.startOf('month')),[date.month,date.year]);const first=month.startOf('week');return <div className="mini-month"><div className="row"><h3>{month.setLocale('ru').toFormat('LLLL yyyy')}</h3><div><button className="tiny" aria-label="Предыдущий месяц" onClick={()=>setMonth(month.minus({months:1}))}>‹</button><button className="tiny" aria-label="Следующий месяц" onClick={()=>setMonth(month.plus({months:1}))}>›</button></div></div><div className="month-grid">{['П','В','С','Ч','П','С','В'].map((x,i)=><small key={i}>{x}</small>)}{Array.from({length:42},(_,i)=>first.plus({days:i})).map(d=><button key={d.toISODate()} className={(d.month!==month.month?'muted ':'')+(d.hasSame(date,'day')?'selected':'')} onClick={()=>onChange(d)} aria-label={d.setLocale('ru').toLocaleString(DateTime.DATE_FULL)}>{d.day}</button>)}</div></div>}
