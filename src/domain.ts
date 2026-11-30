import {DateTime} from 'luxon';
import ICAL from 'ical.js';
import type {KaiCalendarInfo} from './kai-calendar';

export const categories = ['Работа','Учёба','Личное','Встречи','Другое'] as const;
export const colors: Record<string,string> = {'Работа':'#b7adff','Учёба':'#8dd8ff','Личное':'#E2FF54','Встречи':'#ffbb92','Другое':'#f5a8d9'};
export type Plan = {id:string;title:string;description:string;start_time:string;end_time:string;timezone:string;location:string;category:string;recurrence_rule:''|'DAILY'|'WEEKLY'|'MONTHLY';reminders:number[];participants:string[];status:'active'|'done'|'cancelled';all_day:boolean;updated_at:string;deleted_at?:string|null;kai?:KaiCalendarInfo;kai_group?:string|null;kai_key?:string|null};
export type Occurrence = Plan & {occurrence_start:string;occurrence_end:string;instance_id:string};
export type Settings = {name:string;timezone:string;theme:'dark'|'light'|'system';notifications:boolean};
export const defaultSettings:Settings = {name:'',timezone:Intl.DateTimeFormat().resolvedOptions().timeZone||'Europe/Moscow',theme:'dark',notifications:false};
export const dateKey = (value:DateTime)=>value.toISODate()!;
export function expandEvents(events:Plan[], from:DateTime, to:DateTime):Occurrence[]{
 const result:Occurrence[]=[];
 for(const e of events){
  if(e.deleted_at || e.status==='cancelled')continue;
  const base=DateTime.fromISO(e.start_time,{zone:e.timezone}); const end=DateTime.fromISO(e.end_time,{zone:e.timezone});
  if(!base.isValid||!end.isValid)continue;
  const duration=end.diff(base).toMillis();
  let n=0;
  if(e.recurrence_rule){
   const localFrom=from.setZone(e.timezone).minus({milliseconds:duration});
   const unit=e.recurrence_rule==='DAILY'?'days':e.recurrence_rule==='WEEKLY'?'weeks':'months';
   n=Math.max(0,Math.floor(localFrom.diff(base,unit).as(unit))-1);
  }
  for(let count=0;count<10000;count++,n++){
   const s:DateTime=!e.recurrence_rule?base:e.recurrence_rule==='DAILY'?base.plus({days:n}):e.recurrence_rule==='WEEKLY'?base.plus({weeks:n}):base.plus({months:n});
   if(s>=to)break;
   if(e.recurrence_rule==='MONTHLY'&&s.day!==base.day)continue;
   const f=e.all_day?s.plus({days:Math.round(end.diff(base,'days').days)}):s.plus({milliseconds:duration});
   if(f>from && s<to)result.push({...e,occurrence_start:s.toISO()!,occurrence_end:f.toISO()!,instance_id:e.id+'@'+s.toMillis()});
   if(!e.recurrence_rule)break;
  }
 }
 return result.sort((a,b)=>Date.parse(a.occurrence_start)-Date.parse(b.occurrence_start));
}
export function validatePlan(e:Plan):string|null{
 if(!e.title.trim())return 'Введите название события';
 if(e.title.trim().length>120)return 'Название должно быть короче 120 символов';
 if(!DateTime.now().setZone(e.timezone).isValid)return 'Выберите корректный часовой пояс';
 if(!Number.isFinite(Date.parse(e.start_time))||!Number.isFinite(Date.parse(e.end_time)))return 'Проверьте дату и время';
 if(Date.parse(e.end_time)<=Date.parse(e.start_time))return 'Окончание должно быть позже начала';
 if(e.reminders.some(x=>![5,15,30,60,1440].includes(x)))return 'Некорректное напоминание';
 if(e.participants.some(x=>!/^\S+@\S+\.\S+$/.test(x)))return 'Проверьте адреса участников';
 return null;
}
export function seedEvents(zone:string):Plan[]{
 const day=DateTime.now().setZone(zone).startOf('day');
 return [
  {title:'Обсудить новый проект',hour:10,minute:0,duration:60,category:'Работа',location:'Онлайн · Google Meet',description:'Обсудить идеи, приоритеты и следующие шаги.'},
  {title:'Лекция по дизайну',hour:14,minute:30,duration:90,category:'Учёба',location:'Аудитория 204',description:'Не забыть блокнот и хорошие вопросы.'},
  {title:'Вечер для себя',hour:19,minute:0,duration:60,category:'Личное',location:'Любимое кафе',description:'Немного замедлиться и отдохнуть.'}
 ].map(x=>({id:crypto.randomUUID(),title:x.title,description:x.description,start_time:day.set({hour:x.hour,minute:x.minute}).toISO()!,end_time:day.set({hour:x.hour,minute:x.minute}).plus({minutes:x.duration}).toISO()!,timezone:zone,category:x.category,location:x.location,recurrence_rule:'',reminders:[15],participants:[],status:'active',all_day:false,updated_at:DateTime.now().toISO()!}));
}
export function exportIcs(events:Plan[]):string{
 const cal=new ICAL.Component(['vcalendar',[],[]]);cal.updatePropertyWithValue('version','2.0');cal.updatePropertyWithValue('prodid','-//EventFlow//Твои планы//RU');
 for(const e of events.filter(e=>!e.deleted_at)){
  const c=new ICAL.Component('vevent');const ev=new ICAL.Event(c);ev.uid=e.id+'@eventflow';ev.summary=e.title;ev.description=e.description;ev.location=e.location;
  const time=(s:string)=>ICAL.Time.fromString(e.all_day?DateTime.fromISO(s,{zone:e.timezone}).toISODate()!:DateTime.fromISO(s,{zone:e.timezone}).toFormat("yyyy-MM-dd'T'HH:mm:ss"),undefined);
  ev.startDate=time(e.start_time);ev.endDate=time(e.end_time);if(!e.all_day){c.getFirstProperty('dtstart')!.setParameter('tzid',e.timezone);c.getFirstProperty('dtend')!.setParameter('tzid',e.timezone);}c.updatePropertyWithValue('dtstamp',ICAL.Time.now());c.updatePropertyWithValue('categories',e.category);
  if(e.recurrence_rule)c.updatePropertyWithValue('rrule',ICAL.Recur.fromString('FREQ='+e.recurrence_rule));
  if(e.status==='cancelled')c.updatePropertyWithValue('status','CANCELLED');
  for(const email of e.participants)c.addPropertyWithValue('attendee','mailto:'+email);
  for(const minutes of e.reminders){const a=new ICAL.Component('valarm');a.addPropertyWithValue('action','DISPLAY');a.addPropertyWithValue('description',e.title);a.addPropertyWithValue('trigger',ICAL.Duration.fromSeconds(-minutes*60));c.addSubcomponent(a);}
  cal.addSubcomponent(c);
 }
 return cal.toString();
}
export function importIcs(text:string,zone:string):{events:Plan[];skipped:number}{
 const cal=new ICAL.Component(ICAL.parse(text));let skipped=0;
 const events:Plan[]=[];
 for(const c of cal.getAllSubcomponents('vevent')){
  try{
   const ev=new ICAL.Event(c);const rule=c.getFirstPropertyValue('rrule') as ICAL.Recur|null;
   if(c.hasProperty('recurrence-id')||c.hasProperty('exdate')||c.hasProperty('rdate')||(rule&&(!['DAILY','WEEKLY','MONTHLY'].includes(rule.freq)||rule.interval!==1||rule.count||rule.until||Object.keys(rule.parts).length))){skipped++;continue;}
   const tzid=String(c.getFirstProperty('dtstart')?.getParameter('tzid')||zone);if(!DateTime.now().setZone(tzid).isValid){skipped++;continue;}
   const convert=(t:ICAL.Time)=>t.isDate?DateTime.fromISO(t.toString(),{zone:tzid}).toISO()!:t.zone.tzid==='UTC'?DateTime.fromJSDate(t.toJSDate()).toISO()!:DateTime.fromISO(t.toString(),{zone:tzid}).toISO()!;
   const start=convert(ev.startDate);const end=ev.endDate?convert(ev.endDate):DateTime.fromISO(start).plus(ev.startDate.isDate?{days:1}:{hours:1}).toISO()!;
   const alarms=c.getAllSubcomponents('valarm').map(a=>a.getFirstPropertyValue('trigger')).filter((t):t is ICAL.Duration=>t instanceof ICAL.Duration).map(t=>-t.toSeconds()/60).filter(t=>[5,15,30,60,1440].includes(t));
   const rawCat=String(c.getFirstPropertyValue('categories')||'');const category=categories.find(cat=>cat===rawCat)||'Другое';
   const e:Plan={id:crypto.randomUUID(),title:ev.summary||'Без названия',description:ev.description||'',start_time:start,end_time:end,timezone:tzid,location:ev.location||'',category,recurrence_rule:rule?.freq as Plan['recurrence_rule']||'',reminders:[...new Set(alarms)],participants:c.getAllProperties('attendee').map(a=>String(a.getFirstValue()).replace(/^mailto:/i,'')),status:String(c.getFirstPropertyValue('status'))==='CANCELLED'?'cancelled':'active',all_day:ev.startDate.isDate,updated_at:DateTime.now().toISO()!};
   // Stable UUID from UID lets a repeated import update the same event.
   const uid=ev.uid||e.title+start;let h=2166136261;const bytes=[];for(let i=0;i<16;i++){for(const ch of uid){h^=ch.charCodeAt(0)+i;h=Math.imul(h,16777619);}bytes.push((h>>>0&255).toString(16).padStart(2,'0'));}bytes[6]='4'+bytes[6][1];bytes[8]='a'+bytes[8][1];const b=bytes.join('');e.id=`${b.slice(0,8)}-${b.slice(8,12)}-${b.slice(12,16)}-${b.slice(16,20)}-${b.slice(20)}`;
   if(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}@eventflow$/i.test(uid))e.id=uid.split('@')[0];
   if(validatePlan(e))skipped++;else events.push(e);
  }catch{skipped++;}
 }
 return {events,skipped};
}
