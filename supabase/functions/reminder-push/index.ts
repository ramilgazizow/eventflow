import webpush from 'npm:web-push@3.6.7';
import {DateTime} from 'npm:luxon@3.7.2';
import {admin,authenticate,check,cors,origin,serverSecret,jsonFor} from '../_shared/runtime.ts';
import {isAllowedPushEndpoint} from '../_shared/push-endpoint.ts';

async function pushConfig(){let publicKey=await serverSecret('VAPID_PUBLIC_KEY',true);if(!publicKey){const keys=webpush.generateVAPIDKeys();check(await admin().rpc('eventflow_initialize_push',{p_public:keys.publicKey,p_private:keys.privateKey}));publicKey=await serverSecret('VAPID_PUBLIC_KEY');}return {publicKey,privateKey:await serverSecret('VAPID_PRIVATE_KEY'),subject:await serverSecret('VAPID_SUBJECT',true)||origin()};}

Deno.serve(async(req:Request)=>{
 const json = jsonFor(req);
 try{
  if(req.method==='OPTIONS')return new Response('ok',{headers:cors(req)});
  if(req.method!=='POST')return json({error:'Method not allowed'},405);
  const {action}=await req.json();
  if(action==='config'){await authenticate(req);return json({publicKey:(await pushConfig()).publicKey});}
  if(action!=='tick'||req.headers.get('x-cron-secret')!==await serverSecret('CRON_SECRET'))return json({error:'Unauthorized'},401);
  const config=await pushConfig();webpush.setVapidDetails(config.subject,config.publicKey,config.privateKey);
  const db=admin();const now=DateTime.utc();let sent=0;
  const subs=check(await db.from('push_subscriptions').select('*,users(notifications_enabled)'));const subscriptions=subs.filter((s:any)=>s.users.notifications_enabled);
  if(!subscriptions.length)return json({sent:0});
  const owners=[...new Set(subscriptions.map((s:any)=>s.user_id))];
  for(const owner of owners){
   const events:any[]=[];for(let offset=0;;offset+=1000){const rows=check(await db.from('events').select('*,reminders(*)').eq('user_id',owner).eq('status','active').is('deleted_at',null).range(offset,offset+999));events.push(...rows);if(rows.length<1000)break;}
   for(const e of events){
    const base=DateTime.fromISO(e.start_time,{zone:e.timezone});if(!base.isValid)continue;
    for(const reminder of e.reminders.filter((r:any)=>r.notification_enabled)){
     const target=now.plus({minutes:reminder.reminder_minutes}).setZone(e.timezone);const unit=e.recurrence_rule==='DAILY'?'days':e.recurrence_rule==='WEEKLY'?'weeks':'months';const approx=e.recurrence_rule?Math.max(0,Math.floor(target.diff(base,unit).as(unit))-1):0;
     for(let n=approx;n<=approx+(e.recurrence_rule?3:0);n++){
      const start=!e.recurrence_rule?base:e.recurrence_rule==='DAILY'?base.plus({days:n}):e.recurrence_rule==='WEEKLY'?base.plus({weeks:n}):base.plus({months:n});if(e.recurrence_rule==='MONTHLY'&&start.day!==base.day)continue;
      const due=start.minus({minutes:reminder.reminder_minutes});if(due>now||due<now.minus({minutes:2}))continue;
      for(const sub of subscriptions.filter((s:any)=>s.user_id===owner)){
       if(!isAllowedPushEndpoint(sub.endpoint)){console.error('Unsupported push endpoint');continue;}
       const id=[e.id,start.toMillis(),reminder.reminder_minutes,e.updated_at,sub.id].join(':');
       const claim=await db.from('notification_deliveries').insert({id,event_id:e.id});if(claim.error?.code==='23505')continue;if(claim.error)throw claim.error;
       try{await webpush.sendNotification(sub.subscription,JSON.stringify({title:e.title,body:e.all_day?'Событие на весь день':'Начало в '+start.toFormat('HH:mm')+' · '+e.timezone,tag:e.id+'@'+start.toMillis()+':'+reminder.reminder_minutes}));sent++;}
       catch(error){const status=(error as {statusCode?:number}).statusCode;if(status&&[404,410].includes(status))check(await db.from('push_subscriptions').delete().eq('id',sub.id));else{await db.from('notification_deliveries').delete().eq('id',id);console.error('Push delivery failed; status: '+(status||'network'));}}
      }
     }
    }
   }
  }
  await db.from('notification_deliveries').delete().lt('delivered_at',now.minus({days:7}).toISO());return json({sent});
 }catch(e){console.error('Reminder request failed:',(e as Error).message);return json({error:'Не удалось обработать напоминания. Проверьте настройки функции.'},400)}
});
