import type {AnalyticsChoice} from './analytics';
import './analytics.css';

type Props = {
  choice: AnalyticsChoice;
  onChange: (choice: Exclude<AnalyticsChoice, null>) => void;
};

export function AnalyticsNotice({onChange}: Pick<Props, 'onChange'>) {
  return <section className="analytics-notice" aria-label="Разрешение на аналитику">
    <div>
      <h2>Разрешить аналитику?</h2>
      <p>Google Analytics получает статистику посещений и действий с расписанием. <a href="/analytics-privacy.html" target="_blank" rel="noreferrer">Какие данные передаются</a></p>
    </div>
    <div className="inline-actions">
      <button className="secondary" type="button" onClick={()=>onChange('denied')}>Отклонить</button>
      <button className="secondary" type="button" onClick={()=>onChange('granted')}>Разрешить</button>
    </div>
  </section>;
}

export function AnalyticsSettings({choice,onChange}: Props) {
  return <section className="settings-card">
    <h2>Конфиденциальность</h2>
    <div className="setting-row">
      <div>
        <h3>Аналитика использования</h3>
        <p>Статистика посещений и действий в Google Analytics. Настройка действует в этом браузере.</p>
        <p><a href="/analytics-privacy.html" target="_blank" rel="noreferrer">Какие данные передаются</a></p>
      </div>
      <button className={'switch '+(choice==='granted'?'on':'')} type="button" role="switch" aria-label="Аналитика использования"
        aria-checked={choice==='granted'} onClick={()=>onChange(choice==='granted'?'denied':'granted')}><span/></button>
    </div>
  </section>;
}
