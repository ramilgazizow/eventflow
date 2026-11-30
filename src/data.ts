import {createClient, FunctionsHttpError, type SupabaseClient} from '@supabase/supabase-js';
import {defaultSettings,seedEvents,type Plan,type Settings} from './domain';
import projectConfig from './project-config.json';
export function readLocal<T>(key:string,fallback:T):T{try{return JSON.parse(localStorage.getItem(key)||'null')??fallback}catch{return fallback}}
export function writeLocal(key:string,value:unknown){localStorage.setItem(key,JSON.stringify(value));}
const deployedConfig={url:import.meta.env.VITE_SUPABASE_URL||projectConfig.url,key:import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY||import.meta.env.VITE_SUPABASE_ANON_KEY||projectConfig.key};
export const config=import.meta.env.VITE_LOCAL_ONLY==='true'?{url:'',key:''}:deployedConfig.url&&deployedConfig.key?deployedConfig:readLocal('eventflow-config',deployedConfig);
export const db:SupabaseClient|null=config.url&&config.key?createClient(config.url,config.key,{auth:{flowType:'pkce'}}):null;
export const initialSettings=readLocal<Settings>('eventflow-settings',defaultSettings);
export function localEvents(){const saved=readLocal<Plan[]|null>('eventflow-events',null);if(saved)return saved;const events=seedEvents(initialSettings.timezone);writeLocal('eventflow-events',events);return events;}
export async function fetchEvents(userId:string):Promise<Plan[]>{
 const rows:Plan[]=[];for(let offset=0;;offset+=1000){const {data,error}=await db!.from('events').select('*,reminders(reminder_minutes),participants(email)').eq('user_id',userId).is('deleted_at',null).order('id').range(offset,offset+999);if(error)throw error;
 rows.push(...(data||[]).map(e=>({...e,reminders:e.reminders.map((r:{reminder_minutes:number})=>r.reminder_minutes),participants:e.participants.map((p:{email:string})=>p.email)})));if(!data||data.length<1000)break;}return rows;
}
export async function saveCloud(e:Plan){const {error}=await db!.rpc('save_event',{p_event:e});if(error)throw error;}
export async function deleteCloud(id:string){const {error}=await db!.rpc('delete_event',{p_id:id});if(error)throw error;}
export async function calendarAction(action:string,extra:Record<string,unknown>={}){
 if(!db)throw Error('Подключение календаря сейчас недоступно.');
 const {data,error}=await db.functions.invoke('google-calendar',{body:{action,...extra}});
 if(error){
  const detail=error instanceof FunctionsHttpError ? await error.context.json().catch(()=>null) : null;
  if(typeof detail?.error==='string'&&!detail.error.startsWith('Ошибка базы данных:'))throw Error(detail.error);
  throw Error('Не удалось выполнить действие с Google Calendar. Попробуйте ещё раз.');
 }
 if(data.error)throw Error(data.error);
 return data;
}
export function download(content:string,name:string,type='text/calendar;charset=utf-8'){const url=URL.createObjectURL(new Blob([content],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
