import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState} from 'react';
import {DateTime} from 'luxon';
import type {User} from '@supabase/supabase-js';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import luxonPlugin from '@fullcalendar/luxon3';
import ruLocale from '@fullcalendar/core/locales/ru';
import {ArrowUpRight,Bell,CalendarDays,Check,ChevronLeft,ChevronRight,Clock3,Cloud,Download,GraduationCap,Home,Menu,Plus,Search,Settings,Upload,X,MapPin,Users,Repeat2} from 'lucide-react';
import {colors,categories,dateKey,expandEvents,exportIcs,importIcs,type Plan,type Occurrence,type Settings as Preferences} from './domain';
import {db,fetchEvents,saveCloud,deleteCloud,initialSettings,localEvents,writeLocal,readLocal,download} from './data';
import {Modal,EventEditor,EventCard,Empty,MiniMonth} from './components';
import SettingsPage,{AuthModal,SetupModal} from './Settings';
import {parseEmailLink} from './email-link';
import {EmailLinkModal} from './EmailLinkModal';
import {MonthCalendar} from './MonthCalendar';
import {KaiLessonDetail,KaiPage,KaiScheduleStatus} from './KaiPage';
import {kaiCalendarPlans} from './kai-calendar';
import {kaiSelectionKey,useKaiSchedule} from './useKaiSchedule';
import type {KaiSelection} from './kai-types';
import {applyDesignIcons,designIconPath,designStorageKey,resolveDesign,type Design} from './design-options';
import {AnalyticsNotice} from './AnalyticsPreference';
import {analyticsConfigured,analyticsPreferenceKey,applyAnalyticsPreference,readAnalyticsPreference,recordAnalyticsPage,recordSchedulePin,saveAnalyticsPreference,type AnalyticsChoice} from './analytics';
const initialEmailLink=parseEmailLink(location.hash);

type Page='home'|'calendar'|'search'|'upcoming'|'notifications'|'settings'|'kai';
const nav=[{id:'home',label:'Мой день',icon:Home},{id:'calendar',label:'Календарь',icon:CalendarDays},{id:'kai',label:'Расписание КАИ',icon:GraduationCap},{id:'upcoming',label:'Предстоящие',icon:Clock3},{id:'search',label:'Поиск событий',icon:Search}] as const;

function occursOnDay(event:Occurrence, day:DateTime){
 return Date.parse(event.occurrence_start)<day.plus({days:1}).toMillis()&&Date.parse(event.occurrence_end)>day.toMillis();
}

export default function App(){
 const [design,setDesign]=useState(()=>resolveDesign(readLocal<unknown>(designStorageKey,null)));
 useLayoutEffect(()=>{document.documentElement.dataset.design=design;applyDesignIcons(design)},[design]);
 const [clock,setClock]=useState(Date.now());const [settings,setSettings]=useState(initialSettings);const [events,setEvents]=useState<Plan[]>(()=>db?[]:localEvents());const [user,setUser]=useState<User|null>(null);const [loading,setLoading]=useState(!!db);const [loadError,setLoadError]=useState('');const [page,setPage]=useState<Page>('home');
 const [analyticsChoice,setAnalyticsChoice]=useState(readAnalyticsPreference);
 const accountKey=user?.id??'local';
 const pinnedKey='eventflow-kai-pinned:'+accountKey;
 const storedPin=useMemo(()=>{
  const pin=readLocal<{value:KaiSelection|null}|null>(pinnedKey,null);
  return pin?pin.value:readLocal<KaiSelection|null>('eventflow-kai-group:'+accountKey,null);
 },[pinnedKey,accountKey]);
 const [pinChoice,setPinChoice]=useState<{key:string;value:KaiSelection|null}>();
 const [showKai,setShowKai]=useState(true);
 const pinnedSchedule=pinChoice?.key===pinnedKey?pinChoice.value:storedPin;
 const kaiSchedule=useKaiSchedule(pinnedSchedule);
 const [date,setDate]=useState<DateTime>(()=>DateTime.now().setZone(settings.timezone).startOf('day'));const [calendarView,setCalendarView]=useState('dayGridMonth');const [calendarRange,setCalendarRange]=useState<{start:DateTime;end:DateTime}|null>(null);
 const [editor,setEditor]=useState<{event?:Plan;date:string}|null>(null);const [detail,setDetail]=useState<Occurrence|null>(null);const [deleting,setDeleting]=useState<Plan|null>(null);const [clear,setClear]=useState(false);const [auth,setAuth]=useState(false);const [recovery,setRecovery]=useState(false);const [setup,setSetup]=useState(false);const [mobileNav,setMobileNav]=useState(false);const [query,setQuery]=useState('');const [filter,setFilter]=useState('Все');const [toast,setToast]=useState('');const [pending,setPending]=useState(false);
 const [emailLink,setEmailLink]=useState(initialEmailLink);const [authStart,setAuthStart]=useState<'login'|'forgot'>('login');
 useEffect(()=>{const clear=()=>history.replaceState(null,'',location.pathname+location.search);const open=()=>{const next=parseEmailLink(location.hash);if(next){setEmailLink(next);clear()}};if(initialEmailLink)clear();window.addEventListener('hashchange',open);return()=>window.removeEventListener('hashchange',open)},[]);
 const calendar=useRef<FullCalendar>(null);const file=useRef<HTMLInputElement>(null);const toastTimer=useRef<ReturnType<typeof setTimeout>|null>(null);const owner=useRef<string|null>(null);
 const notify=useCallback((message:string)=>{setToast(message);if(toastTimer.current)clearTimeout(toastTimer.current);toastTimer.current=setTimeout(()=>setToast(''),5000)},[]);
 function chooseDesign(next:Design){
  setDesign(next);
  try{writeLocal(designStorageKey,next)}catch{notify('Браузер не сохранил выбранный дизайн. Он действует до обновления страницы.')}
 }
 function chooseKaiSchedule(next:KaiSelection|null){
  setPinChoice({key:pinnedKey,value:next});
  if(next){setShowKai(true);recordSchedulePin(next.mode);}
  try{writeLocal(pinnedKey,{value:next})}catch{notify('Не удалось сохранить расписание в браузере.')}
 }
 useEffect(()=>{if('serviceWorker'in navigator&&location.protocol!=='file:')navigator.serviceWorker.register('/sw.js').catch(()=>{});const timer=setInterval(()=>setClock(Date.now()),30000);return()=>{clearInterval(timer);if(toastTimer.current)clearTimeout(toastTimer.current)}},[]);
 useEffect(()=>{const media=matchMedia('(prefers-color-scheme: light)');const apply=()=>{document.documentElement.dataset.theme=settings.theme==='system'?(media.matches?'light':'dark'):settings.theme};apply();media.addEventListener('change',apply);return()=>media.removeEventListener('change',apply)},[settings.theme]);
 useEffect(()=>{setDate(d=>DateTime.fromISO(d.toISODate()!,{zone:settings.timezone}))},[settings.timezone]);
 const refresh=useCallback(async()=>{if(!db||!owner.current)return;const id=owner.current;setLoading(true);setLoadError('');try{const data=await fetchEvents(id);if(owner.current===id)setEvents(data)}catch(e){setLoadError((e as Error).message)}finally{if(owner.current===id)setLoading(false)}},[]);
 useEffect(()=>{
  if(!db)return;
  const {data:{subscription}}=db.auth.onAuthStateChange((event,session)=>{const nextOwner=session?.user.id||null;const changed=owner.current!==nextOwner;owner.current=nextOwner;setUser(session?.user||null);setLoadError('');if(event==='PASSWORD_RECOVERY'){setRecovery(true);setAuth(true)}if(!session){setEvents(localEvents());setLoading(false)}else if(changed||event==='INITIAL_SESSION'){setEvents([]);setLoading(true)}});
  return()=>subscription.unsubscribe();
 },[]);
 useEffect(()=>{if(!user||!db)return;refresh();let alive=true;db.from('users').select('name,timezone').eq('id',user.id).single().then(({data})=>{if(alive&&data)setSettings(s=>({...s,name:data.name||'',timezone:data.timezone||s.timezone}))});const channel=db.channel('plans-'+user.id).on('postgres_changes',{event:'*',schema:'public',table:'events',filter:'user_id=eq.'+user.id},()=>refresh()).subscribe();const timer=setInterval(refresh,60000);window.addEventListener('eventflow-refresh',refresh);return()=>{alive=false;db!.removeChannel(channel);clearInterval(timer);window.removeEventListener('eventflow-refresh',refresh)}},[user?.id,refresh]);
 useEffect(()=>{const params=new URLSearchParams(location.search);if(params.has('calendar')){setPage('settings');notify(params.get('calendar')==='connected'?'Google Calendar подключён. Нажмите «Синхронизировать».':'Подключение календаря не завершено. Проверьте настройки.');history.replaceState(null,'',location.pathname)}},[]);
 useEffect(()=>{
  const onStorage=(event:StorageEvent)=>{
   if(event.key!==analyticsPreferenceKey&&event.key!==null)return;
   const choice=readAnalyticsPreference();
   applyAnalyticsPreference(choice);
   setAnalyticsChoice(choice);
  };
  if(!analyticsConfigured)return;
  window.addEventListener('storage',onStorage);
  return()=>window.removeEventListener('storage',onStorage);
 },[]);
 useEffect(()=>{
  applyAnalyticsPreference(analyticsChoice);
  recordAnalyticsPage(page);
 },[analyticsChoice,page]);
 function chooseAnalytics(choice:Exclude<AnalyticsChoice,null>){
  if(choice==='denied')applyAnalyticsPreference(choice);
  saveAnalyticsPreference(choice);
  setAnalyticsChoice(choice);
 }
 async function save(e:Plan){if(user){await saveCloud(e);await refresh()}else{const next=[...events.filter(x=>x.id!==e.id),e];writeLocal('eventflow-events',next);setEvents(next)}notify('Событие сохранено');}
 async function remove(){if(!deleting)return;setPending(true);try{if(user){await deleteCloud(deleting.id);await refresh()}else{const next=events.filter(x=>x.id!==deleting.id);writeLocal('eventflow-events',next);setEvents(next)}setDeleting(null);notify('Событие удалено')}catch(e){notify((e as Error).message)}finally{setPending(false)}}
 async function saveSettings(next:Preferences){if(user&&db){const {error}=await db.from('users').update({name:next.name,timezone:next.timezone,notifications_enabled:next.notifications}).eq('id',user.id);if(error)throw error;}writeLocal('eventflow-settings',next);setSettings(next)}
 const now=DateTime.fromMillis(clock).setZone(settings.timezone);
 const savedSelection=pinnedSchedule?kaiSelectionKey(pinnedSchedule):null;
 const previewSchedule=savedSelection&&!events.some(event=>event.kai_group===savedSelection)?kaiSchedule.data:null;
 const weekStart=date.startOf('week');
 const weekEvents=useMemo(()=>{
  const end=weekStart.plus({days:7});
  const pairs=previewSchedule?kaiCalendarPlans(previewSchedule,events.filter(event=>!event.kai_key),weekStart,end):[];
  return expandEvents([...events,...pairs],weekStart,end);
 },[events,previewSchedule,weekStart.toISO(),settings.timezone]);
 const dayEvents=weekEvents.filter(event=>occursOnDay(event,date)).sort((a,b)=>Number(b.all_day)-Number(a.all_day));
 const upcoming=useMemo(()=>expandEvents(events,now,now.plus({months:3})).filter(e=>e.status==='active'),[events,Math.floor(clock/60000),settings.timezone]);
 const nextPreview=useMemo(()=>{
  if(page!=='home'||!previewSchedule)return undefined;
  const end=now.plus({months:3});
  const pairs=kaiCalendarPlans(previewSchedule,events.filter(event=>!event.kai_key),now,end);
  return expandEvents(pairs,now,end).find(event=>Date.parse(event.occurrence_start)>now.toMillis());
 },[page,previewSchedule,events,Math.floor(clock/60000),settings.timezone]);
 const nextSaved=upcoming.find(e=>Date.parse(e.occurrence_start)>now.toMillis());
 const nextEvent=nextPreview&&(!nextSaved||Date.parse(nextPreview.occurrence_start)<Date.parse(nextSaved.occurrence_start))?nextPreview:nextSaved;
 const filtered=(list:Occurrence[])=>list.filter(e=>(filter==='Все'||e.category===filter)&&(!query||[e.title,e.description,e.location,...e.participants].join(' ').toLowerCase().includes(query.toLowerCase())));
 const openAdd=()=>setEditor({date:dateKey(date)});
 const goto=(p:Page)=>{setPage(p);setQuery('');setFilter('Все');setMobileNav(false)};
 const card=(e:Occurrence,timeline=false)=><EventCard event={e} zone={settings.timezone} timeline={timeline} onEdit={()=>setEditor({event:e,date:dateKey(date)})} onDelete={()=>setDeleting(e)} onDetail={()=>setDetail(e)} onComplete={()=>save({...e,status:e.status==='done'?'active':'done',updated_at:DateTime.now().toISO()!}).catch(e=>notify(e.message))}/>;
 const cards=(list:Occurrence[],showDate=false)=>list.map(e=><div key={e.instance_id}>{showDate&&<p className="date-separator">{DateTime.fromISO(e.occurrence_start,{zone:settings.timezone}).setLocale('ru').toFormat('cccc, d LLLL')}</p>}{card(e)}</div>);
 useEffect(()=>{
  if(!settings.notifications)return;
  async function check(){const current=DateTime.now().setZone(settings.timezone);const instances=expandEvents(events,current.minus({minutes:5}),current.plus({days:2})).filter(e=>e.status==='active');const fired=readLocal<Record<string,number>>('eventflow-fired',{});let changed=false;
   for(const e of instances)for(const m of e.reminders){const due=Date.parse(e.occurrence_start)-m*60000;const key=(user?.id||'local')+':'+e.instance_id+':'+e.updated_at+':'+m;if(due<=Date.now()&&due>Date.now()-60000&&!fired[key]){fired[key]=Date.now();changed=true;notify(e.title+' · '+(e.all_day?'Сегодня':DateTime.fromISO(e.occurrence_start,{zone:settings.timezone}).toFormat('HH:mm')));if('Notification'in window&&Notification.permission==='granted'){try{const reg=await navigator.serviceWorker.ready;await reg.showNotification(e.title,{body:e.all_day?'Событие на весь день':'Начало в '+DateTime.fromISO(e.occurrence_start,{zone:settings.timezone}).toFormat('HH:mm'),tag:e.instance_id+':'+m})}catch{/* in-app notification remains visible */}}}}
   if(changed)writeLocal('eventflow-fired',Object.fromEntries(Object.entries(fired).filter(([,t])=>t>Date.now()-86400000*7)));
  }check();const timer=setInterval(check,15000);return()=>clearInterval(timer);
 },[events,settings.notifications,settings.timezone,user?.id,notify]);
 async function importFile(f:File){try{if(f.size>2_000_000)throw Error('Выберите файл меньше 2 МБ');const result=importIcs(await f.text(),settings.timezone);if(!result.events.length)throw Error('Нет поддерживаемых событий. Поддерживаются простые ежедневные, еженедельные и ежемесячные повторения без исключений.');if(!window.confirm(`Импортировать ${result.events.length} событий? Совпадающие события из предыдущего импорта будут обновлены.${result.skipped?' Пропущено неподдерживаемых: '+result.skipped:''}`))return;setPending(true);if(user){const {error}=await db!.rpc('import_events',{p_events:result.events});if(error)throw error;await refresh()}else{const map=new Map(events.map(e=>[e.id,e]));result.events.forEach(e=>map.set(e.id,e));const next=[...map.values()];writeLocal('eventflow-events',next);setEvents(next)}notify(`Импортировано: ${result.events.length}${result.skipped?'. Пропущено: '+result.skipped:''}`)}catch(e){notify((e as Error).message)}finally{setPending(false);if(file.current)file.current.value=''}}
 const calendarMonthStart=date.startOf('month').startOf('week');
 const calendarStart=calendarView==='dayGridMonth'?calendarMonthStart:(calendarRange?.start??date.startOf('week'));
 const calendarEnd=calendarView==='dayGridMonth'?calendarMonthStart.plus({days:42}):(calendarRange?.end??date.startOf('week').plus({weeks:1}));
 const calendarPlans=useMemo(()=>{
  if(page!=='calendar')return events;
  const personal=events.filter(event=>!event.kai_key);
  if(!showKai)return personal;
  return previewSchedule?[...events,...kaiCalendarPlans(previewSchedule,personal,calendarStart,calendarEnd)]:events;
 },[page,showKai,previewSchedule,events,calendarStart.toISO(),calendarEnd.toISO()]);
 const calendarOccurrences=calendarView==='dayGridMonth'||page!=='calendar'?[]:
  expandEvents(calendarPlans,calendarStart,calendarEnd).filter(e=>filter==='Все'||filter===e.category);
 const reminders=upcoming.flatMap(e=>e.reminders.map(m=>({event:e,minutes:m,due:DateTime.fromISO(e.occurrence_start).minus({minutes:m})}))).filter(r=>r.due.toMillis()>Date.now()).sort((a,b)=>a.due.toMillis()-b.due.toMillis()).slice(0,40);
 return <div className="app-shell">
  <aside className={'sidebar '+(mobileNav?'visible':'')}><a className="brand" href="#" onClick={e=>{e.preventDefault();goto('home')}}><img className="brand-icon app-brand-icon" src={designIconPath(design)} alt="" width="42" height="42"/><span>Твои планы<small>EventFlow</small></span></a><button className="primary create-desktop" onClick={openAdd}><Plus size={18}/>Новое событие</button><span className="nav-caption">Разделы</span><div className="side-nav">{nav.map(({id,label,icon:Icon})=><button key={id} className={page===id?'active':''} onClick={()=>goto(id)}><Icon size={19}/>{label}{id==='home'&&<span className="nav-count">{dayEvents.length}</span>}</button>)}</div><div className="sidebar-bottom"><button className={page==='notifications'?'active':''} onClick={()=>goto('notifications')}><Bell size={19}/>Напоминания {settings.notifications&&<span className="status-dot"/>}</button><button className={page==='settings'?'active':''} onClick={()=>goto('settings')}><Settings size={19}/>Настройки</button><div className="storage-note"><span className="status-dot"/><span>{user?'Облачное хранение':'На этом устройстве'}<small>{user?'Ваш личный календарь':'Планы сохраняются в браузере'}</small></span></div><button className="profile" onClick={()=>goto('settings')}><span className="avatar">{(settings.name||'Я').slice(0,1).toUpperCase()}</span><span>{settings.name||'Мой профиль'}<small>{user?'Аккаунт подключён':'Личное пространство'}</small></span><ChevronRight size={16}/></button></div></aside>
  {mobileNav&&<button className="nav-scrim" aria-label="Закрыть меню" onClick={()=>setMobileNav(false)}/>}
  <div className="workspace"><header className="topbar"><div className="mobile-brand"><img className="brand-icon app-brand-icon" src={designIconPath(design)} alt="" width="42" height="42"/><div><h2>Твои планы</h2></div></div><div className="breadcrumb">Личное пространство <span>/</span> <strong>{page==='home'?'Мой день':page==='calendar'?'Календарь':page==='upcoming'?'Предстоящие':page==='search'?'Поиск':page==='notifications'?'Напоминания':page==='kai'?'Расписание КАИ':'Настройки'}</strong></div><div className="top-actions"><span className="timezone-label">{settings.timezone.replaceAll('_',' ')}</span><button className="icon-btn" onClick={()=>goto('search')} aria-label="Поиск"><Search size={19}/></button><button className={'icon-btn bell '+(page==='notifications'?'active':'')} onClick={()=>goto('notifications')} aria-label="Напоминания"><Bell size={19}/>{settings.notifications&&<i/>}</button><button className="icon-btn mobile-menu" aria-label="Меню" onClick={()=>setMobileNav(true)}><Menu size={21}/></button></div></header>
  <main className={'main-content '+(page==='calendar'?'calendar-content':'')}>
   {analyticsConfigured&&analyticsChoice===null&&page!=='settings'&&<AnalyticsNotice onChange={chooseAnalytics}/>}
   {loadError&&<div className="error load-error" role="alert">Не удалось загрузить события: {loadError}<button onClick={refresh}>Повторить</button></div>}
   {page==='kai'?<KaiPage key={pinnedKey} pinned={pinnedSchedule} pinnedState={kaiSchedule} onPin={chooseKaiSchedule} onCalendar={()=>goto('calendar')}/>:page==='settings'?<SettingsPage key={user?.id||'local'} settings={settings} onSave={saveSettings} design={design} onDesignChange={chooseDesign} user={user} pinnedSchedule={pinnedSchedule} analyticsChoice={analyticsChoice} onAnalyticsChange={chooseAnalytics} onKai={()=>goto('kai')} onAuth={()=>setAuth(true)} onSetup={()=>setSetup(true)} onExport={()=>{download(exportIcs(events),'Твои планы.ics');notify('Календарь экспортирован')}} onImport={()=>file.current?.click()} onClear={()=>setClear(true)} notify={notify}/>:
      <>
   <header className={page === "home" ? "page-heading day-heading" : "page-heading"}>
    {page === "home" ? <>
     <p className="day-weekday">{date.setLocale("ru").toFormat("cccc")}</p>
     <h1><time dateTime={date.toISODate() || undefined}>{date.setLocale("ru").toFormat("d MMMM")}</time></h1>
    </> : <>
     <h1>{page === "calendar" ? "Календарь" : page === "upcoming" ? "Предстоящие события" : page === "search" ? "Поиск событий" : "Напоминания"}</h1>
     {page === "upcoming" && <p>Планы на ближайшие три месяца</p>}
    </>}
   </header>
   {page === "home" && <div className="dashboard">
    <section className="day-section">
     <div className="week-panel">
      <div className="row month-row">
       <h2>{date.setLocale("ru").toFormat("LLLL yyyy")}</h2>
       <div className="inline-actions week-actions">
        <button className="text-btn today-btn" onClick={() => setDate(now.startOf("day"))}>Сегодня</button>
        <button className="icon-btn" aria-label="Предыдущая неделя" onClick={() => setDate(date.minus({weeks:1}))}><ChevronLeft size={18}/></button>
        <button className="icon-btn" aria-label="Следующая неделя" onClick={() => setDate(date.plus({weeks:1}))}><ChevronRight size={18}/></button>
       </div>
      </div>
      <div className="week-strip" role="group" aria-label="Дни недели">
       {Array.from({length:7}, (_, i) => weekStart.plus({days:i})).map(d => {
        const selected = date.hasSame(d, "day");
        const hasEvents = weekEvents.some(event=>occursOnDay(event,d));
        return <button key={d.toISODate()} className={"day-chip " + (selected ? "selected" : "")} aria-pressed={selected} aria-current={now.hasSame(d,"day") ? "date" : undefined} onClick={() => setDate(d)}>
         <small>{d.setLocale("ru").toFormat("ccc")}</small><b>{d.day}</b><span className={"dot " + (!hasEvents ? "invisible" : "")}/>
        </button>;
       })}
      </div>
     </div>
     <div className="row section-heading">
      <h2 id="day-timeline-heading">Лента дня <span className="count-badge" aria-label={"Количество событий: " + dayEvents.length}>{dayEvents.length}</span></h2>
      <button className="icon-btn" onClick={() => goto("calendar")} aria-label="Открыть календарь"><CalendarDays size={18}/></button>
     </div>
     {dayEvents.length > 0 ? <ol className="day-timeline" aria-labelledby="day-timeline-heading">
       {dayEvents.map(event=><li key={event.instance_id}>{card(event,true)}</li>)}
     </ol> : loading || pinnedSchedule&&kaiSchedule.loading&&!kaiSchedule.data
       ? <div className="loading" role="status">Загружаем планы…</div> : <Empty action={openAdd}/>}
     {dayEvents.length > 0 && <button className="add-outline" onClick={openAdd}><Plus size={18}/>Добавить событие</button>}
     {!user && <p className="local-caption"><Cloud size={16}/>Планы на этом устройстве<button onClick={() => goto("settings")}>Подключить облако <ArrowUpRight size={16}/></button></p>}
    </section>
    <aside className="right-rail">
     <MiniMonth date={date} onChange={setDate}/>
     <section className="next-panel">
      <div className="row"><h2>Ближайшее событие</h2><Clock3 size={18}/></div>
      {nextEvent ? <>
       <time className="next-date" dateTime={nextEvent.occurrence_start}>{DateTime.fromISO(nextEvent.occurrence_start,{zone:settings.timezone}).setLocale("ru").toFormat("d MMMM · HH:mm")}</time>
       <h3>{nextEvent.title}</h3>
       {nextEvent.location && <p>{nextEvent.location}</p>}
       <button className="text-btn" onClick={() => setDetail(nextEvent)}>Открыть событие <ArrowUpRight size={16}/></button>
      </> : <>
       <p>Больше событий в расписании нет</p>
       <button className="text-btn" onClick={openAdd}>Создать событие <Plus size={16}/></button>
      </>}
     </section>
    </aside>
   </div>}
   {page==='calendar'&&<><div className="calendar-toolbar"><div className="inline-actions"><button className="icon-btn" aria-label="Назад" onClick={()=>calendarView==='dayGridMonth'?setDate(date.minus({months:1})):calendar.current?.getApi().prev()}><ChevronLeft size={18}/></button><button className="icon-btn" aria-label="Вперёд" onClick={()=>calendarView==='dayGridMonth'?setDate(date.plus({months:1})):calendar.current?.getApi().next()}><ChevronRight size={18}/></button><button className="secondary" onClick={()=>{setDate(now.startOf('day'));calendar.current?.getApi().today()}}>Сегодня</button></div><div className="segmented">{[['timeGridDay','День'],['timeGridWeek','Неделя'],['dayGridMonth','Месяц']].map(([v,label])=><button key={v} className={calendarView===v?'selected':''} onClick={()=>{setCalendarView(v);calendar.current?.getApi().changeView(v)}}>{label}</button>)}</div><button className="primary" onClick={openAdd}><Plus size={17}/><span>Событие</span></button></div><div className="category-filters">{['Все',...categories].map(c=><button key={c} className={filter===c?'selected':''} onClick={()=>setFilter(c)}>{c!=='Все'&&<span style={{background:colors[c]}}/>}{c}</button>)}</div><div className="kai-calendar-toolbar">
    <button className="secondary" type="button" onClick={()=>goto('kai')}><GraduationCap size={17}/><span>{pinnedSchedule?'КАИ · '+pinnedSchedule.label:'Расписание КАИ'}</span></button>
    {(pinnedSchedule||events.some(event=>event.kai_key))&&<><button className="secondary kai-layer-toggle" type="button" aria-pressed={showKai} onClick={()=>setShowKai(!showKai)}>{showKai?'Пары показаны':'Пары скрыты'}</button>{showKai&&pinnedSchedule&&<KaiScheduleStatus state={kaiSchedule}/>}</>}
   </div><div className="calendar-view-region">{calendarView==='dayGridMonth'?<MonthCalendar events={calendarPlans} date={date} category={filter} loading={loading} onDate={setDate} onEvent={setDetail} onAdd={openAdd}/>:<div className="full-calendar"><FullCalendar ref={calendar} plugins={[dayGridPlugin,timeGridPlugin,interactionPlugin,luxonPlugin]} initialView={calendarView} initialDate={date.toJSDate()} locale={ruLocale} timeZone={settings.timezone} firstDay={1} height="auto" headerToolbar={{left:'title',center:'',right:''}} nowIndicator dayMaxEvents={3} slotMinTime="06:00:00" slotMaxTime="24:00:00" selectable selectMirror select={arg=>{setEditor({date:dateKey(DateTime.fromJSDate(arg.start,{zone:settings.timezone}))});calendar.current?.getApi().unselect()}} dateClick={arg=>setEditor({date:arg.dateStr.slice(0,10)})} datesSet={arg=>{const start=DateTime.fromJSDate(arg.start,{zone:settings.timezone});const end=DateTime.fromJSDate(arg.end,{zone:settings.timezone});setCalendarRange({start,end});setDate(d=>d<start||d>=end?start:d)}} events={calendarOccurrences.map(e=>({id:e.instance_id,title:e.kai?.conflicts.length?'⚠ '+e.title:e.title,classNames:e.kai?.conflicts.length?['kai-conflict-event']:[],start:e.occurrence_start,end:e.occurrence_end,allDay:e.all_day,backgroundColor:colors[e.category],borderColor:'transparent',textColor:'#121212',extendedProps:{event:e}}))} eventClick={arg=>setDetail(arg.event.extendedProps.event)} eventTimeFormat={{hour:'2-digit',minute:'2-digit',hour12:false}}/></div>}</div></>}
   {(page==='search'||page==='upcoming')&&<><div className="searchbar"><Search size={20}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Название, место, участник…" aria-label="Поиск событий"/>{query&&<button className="icon-btn" onClick={()=>setQuery('')} aria-label="Очистить поиск"><X size={16}/></button>}</div><div className="category-filters">{['Все',...categories].map(c=><button key={c} className={filter===c?'selected':''} onClick={()=>setFilter(c)}>{c!=='Все'&&<span style={{background:colors[c]}}/>}{c}</button>)}</div>{page==='search'&&<p className="hint">Поиск по всем сохранённым событиям. Для повторяющихся показана исходная дата серии.</p>}<div className="search-results">{(()=>{const list=filtered(page==='upcoming'?upcoming:events.filter(e=>!e.deleted_at).map(e=>({...e,occurrence_start:e.start_time,occurrence_end:e.end_time,instance_id:e.id})).sort((a,b)=>Date.parse(a.start_time)-Date.parse(b.start_time)));return loading?<div className="loading">Загружаем…</div>:list.length?cards(list,true):<Empty title={query?'Ничего не найдено':'Событий пока нет'} text={query?'Попробуйте другой запрос или измените категорию.':'Добавьте событие, и оно появится здесь.'} action={query?undefined:openAdd}/>})()}</div></>}
   {page==='notifications'&&<><div className="notice"><Bell size={20}/><div><h3>{settings.notifications?'Напоминания включены':'Напоминания выключены'}</h3><p>{settings.notifications?'Браузерные уведомления работают, пока приложение открыто. Фоновые Web Push подключаются в настройках.':'Разрешите уведомления в настройках, чтобы получать напоминания.'}</p></div><button className="secondary" onClick={()=>goto('settings')}>Настроить</button></div><div className="reminder-list">{reminders.length?reminders.map(r=><button key={r.event.instance_id+':'+r.minutes} className="reminder-row" onClick={()=>setDetail(r.event)}><span className="reminder-icon"><Bell size={18}/></span><div><h3>{r.event.title}</h3><p>{r.due.setZone(settings.timezone).setLocale('ru').toFormat('d LLLL · HH:mm')} · за {r.minutes<60?r.minutes+' мин':r.minutes===60?'час':'день'}</p></div><ArrowUpRight size={18}/></button>):<Empty title="Нет ближайших напоминаний" text="Напоминания появятся, когда вы настроите их в будущих событиях." action={openAdd}/>}</div></>}
   </>}
  </main><footer className="desktop-footer"><span>Твои планы <span>© {now.year}</span></span></footer></div>
  <nav className="bottom-nav"><div className="bottom-bar"><button className={page==='home'?'active':''} onClick={()=>goto('home')} aria-label="Мой день"><Home size={23}/></button><button className={page==='search'?'active':''} onClick={()=>goto('search')} aria-label="Поиск"><Search size={23}/></button><button className="fab" onClick={openAdd} aria-label="Добавить событие"><Plus size={27}/></button><button className={page==='calendar'?'active':''} onClick={()=>goto('calendar')} aria-label="Календарь"><CalendarDays size={23}/></button><button className={page==='upcoming'?'active':''} onClick={()=>goto('upcoming')} aria-label="Предстоящие"><Clock3 size={23}/></button></div></nav>
  <input ref={file} type="file" hidden accept=".ics,text/calendar" onChange={e=>{if(e.target.files?.[0])importFile(e.target.files[0])}}/>
  {editor&&<EventEditor event={editor.event} date={editor.date} zone={settings.timezone} onSave={save} onClose={()=>setEditor(null)}/>}
  {emailLink&&<EmailLinkModal link={emailLink} onClose={()=>setEmailLink(null)} onVerified={isRecovery=>{setEmailLink(null);if(isRecovery){setRecovery(true);setAuth(true)}else notify('Почта подтверждена')}} onNewLink={()=>{setEmailLink(null);setRecovery(false);setAuthStart('forgot');setAuth(true)}}/>}
  {auth&&!emailLink&&<AuthModal initialMode={authStart} recovery={recovery} onClose={()=>{setAuth(false);setRecovery(false);setAuthStart('login')}}/>}{setup&&<SetupModal onClose={()=>setSetup(false)}/>}
  {detail?.kai&&<Modal title="Учебное занятие" onClose={()=>setDetail(null)}><KaiLessonDetail info={detail.kai} zone={settings.timezone}/></Modal>}
  {detail&&!detail.kai&&<Modal title="Детали события" onClose={()=>setDetail(null)}><span className="category" style={{color:colors[detail.category]}}>{detail.kai_key?'Расписание КАИ':detail.category}{detail.status==='done'?' · Завершено':detail.status==='cancelled'?' · Отменено':''}</span><h2 className="detail-title">{detail.title}</h2><div className="detail-meta"><CalendarDays size={18}/>{DateTime.fromISO(detail.occurrence_start,{zone:settings.timezone}).setLocale('ru').toFormat('cccc, d LLLL yyyy')}</div><div className="detail-meta"><Clock3 size={18}/>{detail.all_day?'Весь день':DateTime.fromISO(detail.occurrence_start,{zone:settings.timezone}).toFormat('HH:mm')+' — '+DateTime.fromISO(detail.occurrence_end,{zone:settings.timezone}).toFormat('dd.LL HH:mm')}<small>{settings.timezone}</small></div>{detail.location&&<div className="detail-meta"><MapPin size={18}/>{/^https?:\/\//.test(detail.location)?<a target="_blank" rel="noreferrer" href={detail.location}>{detail.location}</a>:detail.location}</div>}{detail.recurrence_rule&&<div className="detail-meta"><Repeat2 size={18}/>{{DAILY:'Каждый день',WEEKLY:'Каждую неделю',MONTHLY:'Каждый месяц'}[detail.recurrence_rule]}</div>}{detail.participants.length>0&&<div className="detail-meta"><Users size={18}/><span>{detail.participants.join(', ')}</span></div>}{detail.description&&<p className="detail-description">{detail.description}</p>}{detail.kai_key&&<p className="hint">Пара обновляется по расписанию КАИ при синхронизации с Google Calendar.</p>}<div className="detail-actions">{!detail.kai_key&&<button className="primary" onClick={()=>{setEditor({event:detail,date:dateKey(date)});setDetail(null)}}>Редактировать <ArrowUpRight size={17}/></button>}<button className="secondary" onClick={()=>download(exportIcs([detail]),detail.title.replace(/[<>:"/\\|?*]/g,'_')+'.ics')}><Download size={16}/>.ics</button></div>{!detail.kai_key&&<button className="danger-text" onClick={()=>{setDeleting(detail);setDetail(null)}}>Удалить событие</button>}</Modal>}
  {deleting&&<Modal title="Удалить событие?" onClose={()=>!pending&&setDeleting(null)}><p className="hint">«{deleting.title}» будет удалено{deleting.recurrence_rule?' вместе со всей серией повторений':''}. Это действие нельзя отменить.</p><button className="danger full" disabled={pending} onClick={remove}>{pending?'Удаляем…':'Удалить событие'}</button><button className="secondary full" disabled={pending} onClick={()=>setDeleting(null)}>Оставить в планах</button></Modal>}
  {clear&&<Modal title="Очистить локальный календарь?" onClose={()=>setClear(false)}><p className="hint">Все события на этом устройстве будут удалены. При необходимости сначала экспортируйте календарь.</p><button className="danger full" onClick={()=>{try{writeLocal('eventflow-events',[]);setEvents([]);setClear(false);notify('Локальный календарь очищен')}catch(e){notify((e as Error).message)}}}>Очистить календарь</button><button className="secondary full" onClick={()=>setClear(false)}>Отмена</button></Modal>}
  {pending&&<div className="progress-indicator" role="status">Сохраняем изменения…</div>}{toast&&<div className="toast" role="status"><Check size={18}/><span>{toast}</span><button onClick={()=>setToast('')} aria-label="Скрыть сообщение"><X size={17}/></button></div>}
 </div>;
}
