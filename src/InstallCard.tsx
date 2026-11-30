import {designIconPath, type Design} from './design-options';

export function InstallCard({design}: {design: Design}){
 const installed=window.matchMedia('(display-mode: standalone)').matches||(navigator as Navigator&{standalone?:boolean}).standalone===true;
 return <section className="settings-card install-card">
  <div className="install-heading"><img src={designIconPath(design)} alt="" width="48" height="48"/><div><h2>{installed?'Твои планы на вашем устройстве':'Приложение на iPhone'}</h2><p className="hint">{installed?'Открыто с домашнего экрана.':'Ваш календарь — одним нажатием с домашнего экрана.'}</p></div></div>
  {installed?<p className="hint">Для облачных событий войдите в свой аккаунт. Напоминания настраиваются отдельно на каждом устройстве в разделе ниже.</p>:<><ol className="install-steps"><li>Откройте этот сайт в <strong>Safari</strong> на iPhone.</li><li>Нажмите <strong>«Поделиться»</strong> и выберите <strong>«На экран „Домой“»</strong>.</li><li>Если есть переключатель <strong>«Открывать как веб-приложение»</strong>, включите его и нажмите <strong>«Добавить»</strong>.</li></ol><p className="hint small">Откройте «Твои планы» с новой иконки и войдите в свой аккаунт. Для облачной синхронизации нужен интернет. Напоминания включите в настройках установленного приложения.</p></>}
 </section>;
}
