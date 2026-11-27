import {useRef,useState} from 'react';
import {db} from './data';
import {Modal} from './components';
import type {EmailLink} from './email-link';

export function EmailLinkModal({link,onClose,onVerified,onNewLink}:{link:EmailLink;onClose:()=>void;onVerified:(recovery:boolean)=>void;onNewLink:()=>void}){
 const [busy,setBusy]=useState(false);const [failed,setFailed]=useState(link.expired);const lock=useRef(false);
 async function confirm(){
  if(lock.current)return;lock.current=true;setBusy(true);
  try{
   if(!db)throw Error('Cloud unavailable');
   // Deliberately run only on the user's click. Opening or previewing email cannot consume the token.
   const {error}=await db.auth.verifyOtp({token_hash:link.tokenHash,type:link.type});
   if(error)throw error;
   onVerified(link.type==='recovery');
  }catch{setFailed(true)}finally{lock.current=false;setBusy(false)}
 }
 return <Modal title={failed?'Ссылка больше не действует':link.type==='recovery'?'Восстановление пароля':'Подтверждение почты'} onClose={()=>{if(!busy)onClose()}}>
  <p className="hint">{failed?'Ссылка уже использована, заменена новым письмом или срок её действия истёк. Запросите новое письмо и используйте самую последнюю ссылку.':link.type==='recovery'?'Нажмите «Продолжить», чтобы подтвердить запрос и задать новый пароль.':'Нажмите «Продолжить», чтобы подтвердить вашу электронную почту.'}</p>
  {failed?<button className="primary full" onClick={onNewLink}>Запросить новое письмо</button>:<button className="primary full" disabled={busy} onClick={confirm}>{busy?'Проверяем…':'Продолжить'}</button>}
 </Modal>;
}
