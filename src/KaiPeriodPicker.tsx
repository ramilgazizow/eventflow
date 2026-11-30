import {DateTime} from 'luxon';
import {kaiZone} from './kai-types';
import {kaiPeriodKinds, validKaiDates, type KaiPeriod, type KaiPeriodKind} from '../supabase/functions/_shared/kai-period.ts';

const labels: Record<KaiPeriodKind, string> = {
  all: 'Все предстоящие пары',
  week: 'Ближайшие 7 дней',
  month: 'Ближайшие 30 дней',
  custom: 'Выбрать даты',
};

export function initialKaiPeriod(): KaiPeriod {
  const today = DateTime.now().setZone(kaiZone);
  return {kind: 'all', start: today.toISODate()!, end: today.plus({days: 6}).toISODate()!};
}

export function KaiPeriodPicker({period, disabled, onChange}: {
  period: KaiPeriod; disabled: boolean; onChange: (period: KaiPeriod) => void;
}) {
  const invalid = !validKaiDates(period.start, period.end);
  const reversed = !!period.start && !!period.end && period.start > period.end;
  return <fieldset className="kai-sync-period" disabled={disabled}>
    <label>Период переноса пар КАИ
      <select value={period.kind} aria-describedby="kai-period-hint"
        onChange={e => onChange({...period, kind: e.currentTarget.value as KaiPeriodKind})}>
        {kaiPeriodKinds.map(kind => <option value={kind} key={kind}>{labels[kind]}</option>)}
      </select>
    </label>
    {period.kind === 'custom' && <div className="kai-sync-dates">
      <label>С даты<input type="date" value={period.start} required aria-invalid={reversed}
        onChange={e => onChange({...period, start: e.currentTarget.value})}/></label>
      <label>По дату<input type="date" value={period.end} min={period.start || undefined} required aria-invalid={reversed}
        onChange={e => onChange({...period, end: e.currentTarget.value})}/></label>
      {invalid && <p className="hint small" role="status">{reversed ? 'Конец периода должен быть не раньше начала.' : 'Выберите обе даты.'}</p>}
    </div>}
    <p id="kai-period-hint" className="hint small">
      {period.kind === 'custom' ? 'Обе даты включены. ' : period.kind === 'all' ? 'Начиная с сегодняшнего дня. ' : 'Считая с сегодняшнего дня. '}
      Период применяется только к парам. Личные события синхронизируются как обычно.
    </p>
  </fieldset>;
}
