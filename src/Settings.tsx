import {useEffect,useState,type FormEvent} from 'react';
import type {User} from '@supabase/supabase-js';
import {ArrowUpRight,Bell,Cloud,Download,Upload,Link2,LogOut,Sun,Moon,Monitor,Check} from 'lucide-react';
import {db,config,calendarAction,readLocal,writeLocal} from './data';
import type {Settings} from './domain';
import {Modal,ZoneSelect} from './components';
import {InstallCard} from './InstallCard';
import {DesignPicker} from './DesignPicker';
import type {Design} from './design-options';
import type {KaiSelection} from './kai-types';
import {KaiPeriodPicker,initialKaiPeriod} from './KaiPeriodPicker';
import {AnalyticsSettings} from './AnalyticsPreference';
import {analyticsConfigured,recordCalendarSync,type AnalyticsChoice} from './analytics';
import {kaiPeriodKinds,validKaiDates,type KaiPeriod} from '../supabase/functions/_shared/kai-period.ts';

const googlePrivacyUrl = import.meta.env.VITE_GOOGLE_PRIVACY_URL;


export function AuthModal({onClose,recovery=false,initialMode='login'}:{onClose:()=>void;recovery?:boolean;initialMode?:'login'|'forgot'}){
 const [mode,setMode]=useState(recovery?'reset':initialMode);const [email,setEmail]=useState('');const [password,setPassword]=useState('');const [name,setName]=useState('');const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');const [error,setError]=useState('');
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setError('');setMessage('');try{
  if(!db)throw Error('Вход сейчас недоступен. Попробуйте позже.');
  if(mode==='reset'){const {error}=await db.auth.updateUser({password});if(error)throw error;onClose();return;}
  if(mode==='forgot'){const {error}=await db.auth.resetPasswordForEmail(email,{redirectTo:location.origin});if(error)throw error;setMessage('Если аккаунт существует, письмо для сброса пароля отправлено.');return;}
  if(mode==='signup'){const {data,error}=await db.auth.signUp({email,password,options:{data:{name},emailRedirectTo:location.origin}});if(error)throw error;if(data.session)onClose();else setMessage('Проверьте почту и подтвердите регистрацию.');}
  else{const {error}=await db.auth.signInWithPassword({email,password});if(error)throw error;onClose();}
 }catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <Modal title={mode==='signup'?'Создать аккаунт':mode==='forgot'?'Восстановить пароль':mode==='reset'?'Новый пароль':'С возвращением'} onClose={onClose}><p className="hint">{mode==='reset'?'Задайте новый пароль для вашего аккаунта.':mode==='forgot'?'Введите адрес аккаунта — мы отправим новое письмо восстановления.':'Войдите, чтобы ваши планы были доступны на разных устройствах. Локальные события можно перенести через экспорт и импорт.'}</p><form onSubmit={submit} className="event-form">{mode==='signup'&&<label>Ваше имя<input autoComplete="name" required value={name} onChange={e=>setName(e.target.value)}/></label>}{mode!=='reset'&&<label>Электронная почта<input type="email" autoComplete="email" required value={email} onChange={e=>setEmail(e.target.value)}/></label>}{mode!=='forgot'&&<label>Пароль<input type="password" minLength={8} autoComplete={mode==='login'?'current-password':'new-password'} required value={password} onChange={e=>setPassword(e.target.value)}/><small>Не менее 8 символов</small></label>}{error&&<p className="error" role="alert">{error}</p>}{message&&<p className="success" role="status">{message}</p>}<button className="primary full" disabled={busy}>{busy?'Подождите…':mode==='signup'?'Зарегистрироваться':mode==='forgot'?'Отправить письмо':mode==='reset'?'Сохранить пароль':'Войти'}<ArrowUpRight size={18}/></button></form>{!recovery&&<div className="auth-links"><button onClick={()=>{setMode(mode==='signup'?'login':'signup');setMessage('');setError('')}}>{mode==='signup'?'Уже есть аккаунт? Войти':'Нет аккаунта? Зарегистрироваться'}</button>{mode==='login'&&<button onClick={()=>setMode('forgot')}>Забыли пароль?</button>}</div>}</Modal>;
}
export function SetupModal({onClose}:{onClose:()=>void}){
 const [url,setUrl]=useState(config.url);const [key,setKey]=useState(config.key);const [error,setError]=useState('');const [busy,setBusy]=useState(false);
 async function connect(e:FormEvent){e.preventDefault();setBusy(true);setError('');try{const u=new URL(url);if(u.protocol!=='https:')throw Error('Введите адрес подключения, который начинается с https://');const response=await fetch(u.origin+'/auth/v1/settings',{headers:{apikey:key}});if(!response.ok)throw Error('Не удалось проверить подключение. Проверьте URL и публичный ключ.');writeLocal('eventflow-config',{url:u.origin,key:key.trim()});location.reload()}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 return <Modal title="Подключить облако" onClose={onClose}><form onSubmit={connect} className="event-form"><label>Адрес облачного подключения<input type="url" required placeholder="https://example.com" value={url} onChange={e=>setUrl(e.target.value)}/></label><label>Публичный ключ<input required value={key} onChange={e=>setKey(e.target.value)} placeholder="sb_publishable_… или eyJ…"/></label>{error&&<p className="error">{error}</p>}<button className="primary full" disabled={busy}>{busy?'Проверяем…':'Подключить'}<Cloud size={18}/></button></form></Modal>;
}
export default function SettingsPage({settings,onSave,design,onDesignChange,user,pinnedSchedule,analyticsChoice,onAnalyticsChange,onKai,onAuth,onSetup,onExport,onImport,onClear,notify}:{settings:Settings;onSave:(s:Settings)=>Promise<void>;design:Design;onDesignChange:(design:Design)=>void;user:User|null;pinnedSchedule:KaiSelection|null;analyticsChoice:AnalyticsChoice;onAnalyticsChange:(choice:Exclude<AnalyticsChoice,null>)=>void;onKai:()=>void;onAuth:()=>void;onSetup:()=>void;onExport:()=>void;onImport:()=>void;onClear:()=>void;notify:(s:string)=>void}){
 const [draft,setDraft]=useState(settings);const [busy,setBusy]=useState(false);const [busyAction,setBusyAction]=useState('');const [error,setError]=useState('');const [push,setPush]=useState(false);const [connected,setConnected]=useState<string|null>(null);const [calendarLoading,setCalendarLoading]=useState(false);
 const kaiPeriodKey='eventflow-kai-sync-period:'+(user?.id??'local');
 const [kaiPeriod,setKaiPeriod]=useState(()=>{
  const stored=readLocal<KaiPeriod|null>(kaiPeriodKey,null);
  if(stored&&kaiPeriodKinds.includes(stored.kind)&&typeof stored.start==='string'&&typeof stored.end==='string')return stored;
  return initialKaiPeriod();
 });
 const periodValid=!pinnedSchedule||kaiPeriod.kind!=='custom'||validKaiDates(kaiPeriod.start,kaiPeriod.end);
 function changeKaiPeriod(next:KaiPeriod){
  setKaiPeriod(next);
  try{writeLocal(kaiPeriodKey,next)}catch{/* The current choice is still usable. */}
 }
 useEffect(()=>{setDraft(d=>({...d,name:settings.name,timezone:settings.timezone}))},[settings.name,settings.timezone]);
 useEffect(()=>{setConnected(null);if(!user||!db){setCalendarLoading(false);return}let alive=true;setCalendarLoading(true);db.from('calendar_integrations').select('last_synced_at').eq('user_id',user.id).eq('provider','google').maybeSingle().then(({data,error})=>{if(!alive)return;if(error)setError('Не удалось проверить подключение Google Calendar. Обновите страницу.');else if(data)setConnected(data.last_synced_at?'Синхронизировано '+new Date(data.last_synced_at).toLocaleString('ru',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}):'Google Calendar подключён');setCalendarLoading(false)});return()=>{alive=false}},[user?.id]);
 useEffect(()=>{setPush(false);if(!user||!db||!settings.notifications||!('serviceWorker'in navigator)||!('PushManager'in window))return;let alive=true;navigator.serviceWorker.getRegistration().then(async reg=>{const sub=await reg?.pushManager.getSubscription();if(!sub)return;const {data,error}=await db!.from('push_subscriptions').select('id').eq('user_id',user.id).eq('endpoint',sub.endpoint).maybeSingle();if(alive&&!error)setPush(!!data)}).catch(()=>{});return()=>{alive=false}},[user?.id,settings.notifications]);
 async function run(fn:()=>Promise<void>,action=''){setBusy(true);setBusyAction(action);setError('');try{await fn()}catch(e){setError((e as Error).message)}finally{setBusy(false);setBusyAction('')}}
 async function syncCalendar(){
  try{
   if(!periodValid)throw Error('Проверьте даты периода переноса пар.');
   const result=await calendarAction('sync',{kaiSelection:pinnedSchedule,kaiPeriod:pinnedSchedule?kaiPeriod:null});
   if(pinnedSchedule&&!result.kai)throw Error('Обновление расписания КАИ ещё недоступно.');
   setConnected('Синхронизировано '+new Date().toLocaleTimeString('ru',{hour:'2-digit',minute:'2-digit'}));
   const changes=result.kai?.changes;
   recordCalendarSync(changes?pinnedSchedule?.mode:undefined);
   const summary=changes
    ? `КАИ · добавлено: ${changes.added}, обновлено: ${changes.updated}, убрано: ${changes.removed}.`
    : result.message||'Календари синхронизированы.';
   notify(summary);
   if(result.kai?.warning)setError(result.kai.warning);
  }finally{
   window.dispatchEvent(new Event('eventflow-refresh'));
  }
 }
 async function enableNotifications(){if(!('Notification'in window))throw Error('Этот браузер не поддерживает уведомления.');const permission=await Notification.requestPermission();if(permission!=='granted')throw Error('Уведомления не разрешены. Разрешите их в настройках сайта.');await onSave({...settings,notifications:true});notify('Напоминания включены, пока приложение открыто.');}
 async function background(){if(!user||!db)throw Error('Для фоновых уведомлений войдите в аккаунт.');if(!('serviceWorker'in navigator)||!('PushManager'in window))throw Error('Этот браузер не поддерживает фоновые уведомления.');const {data,error}=await db.functions.invoke('reminder-push',{body:{action:'config'}});if(error||!data?.publicKey)throw Error('Не удалось подключить уведомления. Попробуйте ещё раз.');const reg=await navigator.serviceWorker.getRegistration();if(!reg?.active)throw Error('Не удалось подготовить уведомления. Обновите страницу и повторите попытку.');const raw=atob(data.publicKey.replace(/-/g,'+').replace(/_/g,'/'));const applicationServerKey=Uint8Array.from(raw,c=>c.charCodeAt(0));const sub=await reg.pushManager.getSubscription()||await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey});const {error:saveError}=await db.from('push_subscriptions').upsert({user_id:user.id,endpoint:sub.endpoint,subscription:sub.toJSON()},{onConflict:'user_id,endpoint'});if(saveError)throw saveError;setPush(true);notify('Фоновые уведомления подключены.');}
 return <div className="settings-page"><div className="page-heading"><h1>Настройки</h1></div>
 <section className="settings-card"><div className="section-title"><span className="avatar">{(draft.name||'Я').slice(0,1).toUpperCase()}</span><div><h2>{user?'Ваш профиль':'Личный профиль'}</h2><p>{user?.email||'Планы сохраняются в этом браузере'}</p></div></div><form onSubmit={e=>{e.preventDefault();run(async()=>{await onSave({...settings,name:draft.name,timezone:draft.timezone});notify('Настройки сохранены')})}}><label>Как к вам обращаться?<input maxLength={80} value={draft.name} placeholder="Ваше имя" onChange={e=>setDraft({...draft,name:e.target.value})}/></label><label>Часовой пояс<ZoneSelect value={draft.timezone} onChange={timezone=>setDraft({...draft,timezone})}/></label><button className="secondary" disabled={busy}>Сохранить профиль <Check size={15}/></button></form><div className="setting-row"><div><h3>{user?'Вы вошли в аккаунт':db?'Аккаунт':'События на этом устройстве'}</h3><p>{user?'Ваши события доступны на устройствах, где вы вошли в этот аккаунт.':db?'Войдите, чтобы видеть свои события на других устройствах.':'События сохраняются в этом браузере.'}</p></div>{user?<button className="icon-btn" aria-label="Выйти" onClick={()=>run(async()=>{const {error}=await db!.auth.signOut();if(error)throw error;notify('Вы вышли из аккаунта')})}><LogOut size={20}/></button>:<button className="secondary" onClick={db?onAuth:onSetup}>{db?'Войти':'Подключить'}</button>}</div></section>
 <section className="settings-card appearance-settings">
  <h2>Оформление</h2>
  <DesignPicker design={design} onDesignChange={onDesignChange}/>
  <fieldset className="theme-options">
   <legend>Цветовая тема</legend>
   <div className="theme-picker">{(['dark','light','system'] as const).map((theme,i)=>{const Icon=[Moon,Sun,Monitor][i];return <button key={theme} type="button" aria-pressed={settings.theme===theme} className={settings.theme===theme?'selected':''} onClick={()=>run(async()=>{await onSave({...settings,theme})})}><Icon size={18}/>{['Тёмная','Светлая','Как в системе'][i]}</button>})}</div>
  </fieldset>
 </section>
 <InstallCard design={design}/>
 {analyticsConfigured&&<AnalyticsSettings choice={analyticsChoice} onChange={onAnalyticsChange}/>}
 <section className="settings-card"><h2>Напоминания</h2><div className="setting-row"><div><h3>Уведомления в браузере</h3><p>Пока приложение открыто. Время — в настройках события.</p></div><button className={'switch '+(settings.notifications?'on':'')} role="switch" aria-checked={settings.notifications} aria-label="Уведомления в браузере" onClick={()=>run(async()=>{if(!settings.notifications)await enableNotifications();else{await onSave({...settings,notifications:false});if(user&&db){const {error}=await db.from('push_subscriptions').delete().eq('user_id',user.id);if(error)throw error;}setPush(false)}})}><span/></button></div><div className="setting-row"><div><h3>Фоновые Web Push</h3><p>{user?'Напоминания, даже когда приложение закрыто.':'Войдите в аккаунт, чтобы подключить фоновые напоминания.'}</p></div><button className="secondary" disabled={busy||!user||!settings.notifications||push} aria-busy={busyAction==='push'} onClick={()=>run(background,'push')}>{push?'Подключены':busyAction==='push'?'Подключаем…':'Подключить'}</button></div></section>
 <section className="settings-card"><h2>Подключённые календари</h2><div className="setting-row"><div className="integration-label"><span className="provider google">G</span><div><h3>Google Calendar</h3><p>{calendarLoading?'Проверяем подключение…':connected||'Подключение через OAuth 2.0'}</p></div></div><button className="secondary" disabled={busy||calendarLoading} onClick={()=>run(async()=>{if(!user)throw Error('Сначала войдите в аккаунт.');const r=await calendarAction('connect');location.assign(r.url)})}>{connected?'Переподключить':'Подключить'} <Link2 size={14}/></button></div>
 {pinnedSchedule&&<KaiPeriodPicker period={kaiPeriod} disabled={busy} onChange={changeKaiPeriod}/>}
 <div className="inline-actions"><button className="text-btn" disabled={busy||calendarLoading||!connected||!periodValid} aria-busy={busyAction==='calendar-sync'} onClick={()=>run(syncCalendar,'calendar-sync')}>{busyAction==='calendar-sync'?'Синхронизируем…':'Синхронизировать'}</button><button className="text-btn muted" disabled={busy||calendarLoading||!connected} onClick={()=>run(async()=>{await calendarAction('disconnect');setConnected(null);notify('Google Calendar отключён')})}>Отключить</button></div><p className="hint small">Обмен с основным календарём Google в обе стороны. Изменения передаются при нажатии «Синхронизировать».{googlePrivacyUrl && <> <a href={googlePrivacyUrl} target="_blank" rel="noreferrer">Как используются данные календаря</a>.</>}</p><p className="hint small">{pinnedSchedule?<>Расписание КАИ · {pinnedSchedule.label}. Пары за выбранный период обновятся в «Твоих планах» и в Google Calendar.</>:<>Чтобы переносить пары в Google Calendar, <button className="text-btn" type="button" onClick={onKai}>закрепите своё расписание</button> в расписании КАИ.</>}</p><div className="setting-row"><div className="integration-label"><span className="provider outlook">O</span><div><h3>Outlook и календарь устройства</h3><p>Обмен событиями через файл .ics</p></div></div></div><div className="inline-actions"><button className="secondary" onClick={onExport}><Download size={16}/>Экспорт .ics</button><button className="secondary" onClick={onImport}><Upload size={16}/>Импорт .ics</button></div><p className="hint small">Автоматическое подключение Outlook не настроено. Экспортированный файл можно открыть в Apple Calendar, Outlook и других календарях.</p></section>
 {error&&<p className="error" role="alert">{error}</p>}{!user&&<button className="danger-text" onClick={onClear}>Очистить события на этом устройстве</button>}
 </div>;
}
