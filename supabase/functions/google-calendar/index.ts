import {DateTime} from 'npm:luxon@3.7.2';
import {admin,authenticate,check,cors,decrypt,encrypt,env,jsonFor,kaiSiteOrigin,origin} from '../_shared/runtime.ts';
import {kaiSyncWindow,kaiWindowIncludes,reconcileKai} from './kai-sync.ts';

const callback=()=>env('SUPABASE_URL')+'/functions/v1/google-calendar';
async function tokenFor(user:string){const row=check(await admin().from('calendar_tokens').select('*').eq('user_id',user).single());if(!row)throw Error('Сначала подключите Google Calendar');const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({client_id:env('GOOGLE_CLIENT_ID'),client_secret:env('GOOGLE_CLIENT_SECRET'),refresh_token:await decrypt(row.encrypted_refresh_token),grant_type:'refresh_token'})});const data=await response.json();if(!response.ok)throw Error('Google отклонил доступ. Подключите календарь повторно.');if(data.refresh_token)check(await admin().from('calendar_tokens').update({encrypted_refresh_token:await encrypt(data.refresh_token)}).eq('user_id',user));return data.access_token as string;}
class GoogleError extends Error {
 constructor(readonly status:number,message:string){super('Google Calendar: '+message)}
}
async function google(token:string,path:string,method='GET',body?:unknown){const r=await fetch('https://www.googleapis.com/calendar/v3/calendars/primary/events'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});if(method==='DELETE'&&(r.status===404||r.status===410))return null;if(method==='GET'&&path.startsWith('?')&&r.status===410)return {expired:true};if(!r.ok){const e=await r.json().catch(()=>({}));throw new GoogleError(r.status,e.error?.message||String(r.status))}return r.status===204?null:await r.json();}
function isGoogleError(error:unknown,...codes:number[]){
 return error instanceof GoogleError && codes.includes(error.status);
}
async function createGoogleEvent(token:string,id:string,body:Record<string,unknown>){
 try{return await google(token,'','POST',{...body,id})}
 catch(error){if(!isGoogleError(error,409))throw error;return google(token,'/'+encodeURIComponent(id),'PATCH',body)}
}
async function replacementGoogleId(eventId:string,previousId:string){
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(eventId+':'+previousId));
 return 'ef'+Array.from(new Uint8Array(bytes),byte=>byte.toString(16).padStart(2,'0')).join('');
}
async function sync(userId:string,kaiSelection:unknown,kaiPeriod:unknown){
 const kaiWindow=kaiSelection==null?null:kaiSyncWindow(kaiPeriod);
 const db=admin();const integration=check(await db.from('calendar_integrations').select('*').eq('user_id',userId).eq('provider','google').single());if(!integration)throw Error('Календарь не подключён');
 const acquired=check(await db.rpc('claim_calendar_sync',{p_id:integration.id}));if(!acquired)throw Error('Синхронизация уже выполняется. Повторите через несколько минут.');
 let kai: Awaited<ReturnType<typeof reconcileKai>> | null = null;
 try{
  const token=await tokenFor(userId);const user=check(await db.from('users').select('timezone').eq('id',userId).single());
  if(kaiWindow)kai=await reconcileKai(db,userId,kaiSelection,kaiWindow);
  let remote:any[]=[];let page='';let nextSyncToken:string|null=null;let syncToken=integration.sync_token;let pages=0;
  for(;;){const q=new URLSearchParams({showDeleted:'true',singleEvents:'false',maxResults:'2500'});if(syncToken)q.set('syncToken',syncToken);if(page)q.set('pageToken',page);const data=await google(token,'?'+q);if(data.expired){syncToken=null;remote=[];page='';continue;}remote.push(...data.items);page=data.nextPageToken||'';nextSyncToken=data.nextSyncToken||nextSyncToken;if(++pages>100)throw Error('Слишком большой календарь для одного запуска');if(!page)break;}
  // Paginate local records too; Supabase limits each response to 1000 rows by default.
  const local:any[]=[];for(let offset=0;;offset+=1000){const rows=check(await db.from('events').select('*,reminders(reminder_minutes)').eq('user_id',userId).order('id').range(offset,offset+999));local.push(...rows);if(rows.length<1000)break;}
  const mappings:any[]=[];for(let offset=0;;offset+=1000){const rows=check(await db.from('external_events').select('*').eq('integration_id',integration.id).order('id').range(offset,offset+999));mappings.push(...rows);if(rows.length<1000)break;}
  const byId=new Map(local.map(e=>[e.id,e]));const byRemote=new Map(mappings.map(e=>[e.external_event_id,e]));let imported=0,exported=0,skipped=0;
  const kaiRemoteChanges=new Set<string>();
  const byLocal=new Map(mappings.map(e=>[e.event_id,e]));
  for(const r of remote){
   let map=byRemote.get(r.id);const markedId=r.extendedProperties?.private?.eventflowId;const existing=map?byId.get(map.event_id):(markedId?byId.get(markedId):null);
   if(existing?.kai_key){
    if(!map && !byLocal.has(existing.id) && r.status!=='cancelled'){
     // Recover a Google insert that succeeded before the database recorded its mapping.
     map=check(await db.from('external_events').upsert({
      integration_id:integration.id,event_id:existing.id,external_event_id:r.id,last_synced_at:'1970-01-01T00:00:00Z',
     },{onConflict:'integration_id,event_id'}).select().single());
     byLocal.set(existing.id,map);
     byRemote.set(r.id,map);
    }
    // An outdated Google copy cannot overwrite the university schedule.
    if(!existing.deleted_at && map && (r.status==='cancelled' || (r.updated && Date.parse(r.updated)>Date.parse(map.last_synced_at)))) {
     if(kaiWindow&&!kaiWindowIncludes(kaiWindow,DateTime.fromISO(existing.start_time))){
      // Save the pending change before advancing Google's delta token.
      if(Date.parse(map.last_synced_at)>0)check(await db.from('external_events').update({
       last_synced_at:'1970-01-01T00:00:00Z',
      }).eq('id',map.id));
     }else kaiRemoteChanges.add(existing.id);
    }
    continue;
   }
   // Local changes since the last successful sync win a conflict.
   if(map && r.updated && Date.parse(r.updated)<=Date.parse(map.last_synced_at))continue;
   if(existing&&Date.parse(existing.updated_at)>Date.parse(map?.last_synced_at||integration.last_synced_at||'1970-01-01'))continue;
   if(r.status==='cancelled'){if(existing&&map){check(await db.from('events').update({deleted_at:new Date().toISOString()}).eq('id',existing.id).eq('user_id',userId));check(await db.from('external_events').update({last_synced_at:new Date().toISOString()}).eq('id',map.id));existing.deleted_at=new Date().toISOString();existing.updated_at=map.last_synced_at; }continue;}
   if(r.recurringEventId){skipped++;continue;}
   const rules=r.recurrence||[];const rule=rules[0]||'';if(rules.length>1||(rule&&!/^RRULE:FREQ=(DAILY|WEEKLY|MONTHLY)(;INTERVAL=1)?$/.test(rule))){skipped++;continue;}
   const allDay=!!r.start?.date;const zone=r.start?.timeZone||user.timezone;const start=allDay?DateTime.fromISO(r.start.date,{zone}).toISO():r.start?.dateTime;const end=allDay?DateTime.fromISO(r.end.date,{zone}).toISO():r.end?.dateTime;if(!start||!end){skipped++;continue;}
   const row={id:existing?.id||crypto.randomUUID(),user_id:userId,title:(r.summary||'Без названия').slice(0,120),description:r.description||'',location:r.location||'',start_time:start,end_time:end,timezone:zone,all_day:allDay,category:existing?.category||'Другое',status:'active',recurrence_rule:rule.split('FREQ=')[1]?.split(';')[0]||'',deleted_at:null};
   const saved=check(await db.from('events').upsert(row).select().single());check(await db.from('reminders').delete().eq('event_id',saved.id));const reminders=(r.reminders?.overrides||[]).filter((a:any)=>[5,15,30,60,1440].includes(a.minutes)).map((a:any)=>a.minutes);if(reminders.length)check(await db.from('reminders').insert([...new Set(reminders)].map(minutes=>({event_id:saved.id,reminder_minutes:minutes}))));
   check(await db.from('participants').delete().eq('event_id',saved.id));if(r.attendees?.length)check(await db.from('participants').insert([...new Set(r.attendees.map((a:any)=>a.email).filter(Boolean))].map(email=>({event_id:saved.id,email}))));
   const stamp=new Date().toISOString();map=check(await db.from('external_events').upsert({integration_id:integration.id,event_id:saved.id,external_event_id:r.id,last_synced_at:stamp},{onConflict:'integration_id,external_event_id'}).select().single());byRemote.set(r.id,map);byLocal.set(saved.id,map);byId.set(saved.id,{...saved,reminders:reminders.map((m:number)=>({reminder_minutes:m}))});imported++;
  }
  async function exportEvent(e:any){
   const mapping=byLocal.get(e.id);if(mapping&&Date.parse(e.updated_at)<=Date.parse(mapping.last_synced_at)&&!kaiRemoteChanges.has(e.id))return;
   if(e.deleted_at){if(mapping){await google(token,'/'+encodeURIComponent(mapping.external_event_id),'DELETE');check(await db.from('external_events').update({last_synced_at:new Date().toISOString()}).eq('id',mapping.id));}return;}
   if(e.status==='cancelled'&&!mapping)return;
   const body:any={summary:e.title,description:e.description,location:e.location,status:e.status==='cancelled'?'cancelled':'confirmed',start:e.all_day?{date:DateTime.fromISO(e.start_time,{zone:e.timezone}).toISODate()}:{dateTime:e.start_time,timeZone:e.timezone},end:e.all_day?{date:DateTime.fromISO(e.end_time,{zone:e.timezone}).toISODate()}:{dateTime:e.end_time,timeZone:e.timezone},recurrence:e.recurrence_rule?['RRULE:FREQ='+e.recurrence_rule]:[],extendedProperties:{private:{eventflowId:e.id}},reminders:{useDefault:false,overrides:(e.reminders||[]).map((r:any)=>({method:'popup',minutes:r.reminder_minutes}))}};
   // Deterministic Google ID makes retries after partial failures idempotent.
   const remoteId=mapping?.external_event_id||'ef'+e.id.replaceAll('-','');
   let result;
   try{
    result=mapping
     ?await google(token,'/'+encodeURIComponent(remoteId),'PATCH',body)
     :await createGoogleEvent(token,remoteId,body);
   }catch(error){
    if(!e.kai_key||!isGoogleError(error,404,410))throw error;
    result=await createGoogleEvent(token,await replacementGoogleId(e.id,remoteId),body);
   }
   check(await db.from('external_events').upsert({integration_id:integration.id,event_id:e.id,external_event_id:result.id,last_synced_at:new Date().toISOString()},{onConflict:'integration_id,event_id'}));exported++;
  }
  const kaiExports=[];
  for(const e of byId.values()){
   if(e.kai_key){
    if(!kaiWindow||kaiWindowIncludes(kaiWindow,DateTime.fromISO(e.start_time)))kaiExports.push(e);
   }
   else await exportEvent(e);
  }
  for(let offset=0;offset<kaiExports.length;offset+=4){
   const batch=await Promise.allSettled(kaiExports.slice(offset,offset+4).map(exportEvent));
   const failure=batch.find(result=>result.status==='rejected');
   if(failure?.status==='rejected')throw failure.reason;
  }
  check(await db.from('calendar_integrations').update({sync_token:nextSyncToken,last_synced_at:new Date().toISOString(),sync_status:'connected'}).eq('id',integration.id));
  return {kai, message:`Синхронизировано. Из Google: ${imported}, в Google: ${exported}.${skipped?' Пропущено сложных повторений: '+skipped:''}`};
 }catch(error){
  if(kai?.changes)throw new Error('Пары обновились в «Твоих планах». Не удалось завершить синхронизацию с Google. Нажмите «Синхронизировать» ещё раз.',{cause:error});
  throw error;
 }finally{await db.from('calendar_integrations').update({locked_until:null}).eq('id',integration.id)}
}
Deno.serve(async(req:Request)=>{
 const json = jsonFor(req);
 try{
  if(req.method==='OPTIONS')return new Response('ok',{headers:cors(req)});
  const url=new URL(req.url);
  if(req.method==='GET'){
   const state=url.searchParams.get('state');if(!state)throw Error('Нет OAuth state');const db=admin();const claimed=check(await db.from('oauth_states').delete().eq('state',state).gt('expires_at',new Date().toISOString()).select().single());if(!claimed)throw Error('OAuth state истёк');
   const returnOrigin = state.endsWith('.kai') ? kaiSiteOrigin : origin();
   if(url.searchParams.has('error'))return Response.redirect(returnOrigin+'/?calendar=cancelled');
   const code=url.searchParams.get('code');if(!code)throw Error('Нет OAuth code');const response=await fetch('https://oauth2.googleapis.com/token',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({code,client_id:env('GOOGLE_CLIENT_ID'),client_secret:env('GOOGLE_CLIENT_SECRET'),redirect_uri:callback(),grant_type:'authorization_code'})});const data=await response.json();if(!response.ok||!data.refresh_token)throw Error('Не удалось получить offline доступ');
   check(await db.from('calendar_tokens').upsert({user_id:claimed.user_id,encrypted_refresh_token:await encrypt(data.refresh_token)}));check(await db.from('calendar_integrations').upsert({user_id:claimed.user_id,provider:'google',sync_status:'connected'},{onConflict:'user_id,provider'}));return Response.redirect(returnOrigin+'/?calendar=connected');
  }
  if(req.method!=='POST')return json({error:'Method not allowed'},405);
  const user=await authenticate(req);const {action,kaiSelection,kaiGroup,kaiPeriod}=await req.json();const db=admin();
  if(action==='connect'){
   // Bind the choice of return site to the same one-time state stored for the user.
   const siteSuffix = req.headers.get('Origin') === kaiSiteOrigin ? '.kai' : '';
   const state = crypto.randomUUID() + crypto.randomUUID() + siteSuffix;
   check(await db.from('oauth_states').delete().eq('user_id',user.id));
   check(await db.from('oauth_states').insert({state,user_id:user.id,expires_at:new Date(Date.now()+600000).toISOString()}));
   const q=new URLSearchParams({client_id:env('GOOGLE_CLIENT_ID'),redirect_uri:callback(),response_type:'code',scope:'https://www.googleapis.com/auth/calendar.events',access_type:'offline',prompt:'consent',state});
   return json({url:'https://accounts.google.com/o/oauth2/v2/auth?'+q});
  }
  if(action==='disconnect'){const row=check(await db.from('calendar_tokens').select('*').eq('user_id',user.id).maybeSingle());if(row){const r=await fetch('https://oauth2.googleapis.com/revoke',{method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token:await decrypt(row.encrypted_refresh_token)})});if(!r.ok&&r.status!==400)throw Error('Не удалось отозвать доступ Google. Повторите позже.');}check(await db.from('calendar_tokens').delete().eq('user_id',user.id));check(await db.from('calendar_integrations').delete().eq('user_id',user.id));return json({ok:true});}
  if(action==='sync')return json(await sync(user.id,kaiSelection??kaiGroup,kaiPeriod));return json({error:'Неизвестное действие'},400);
 }catch(e){console.error('Calendar request failed:',(e as Error).message);return json({error:(e as Error).message},400)}
});
