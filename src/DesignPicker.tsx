import {Check} from 'lucide-react';
import {designOptions, type Design} from './design-options';

export function DesignPicker({design, onDesignChange}: {design: Design; onDesignChange: (design: Design) => void}) {
  return <fieldset className="design-picker">
    <legend>Дизайн</legend>
    <div className="design-options">
      {designOptions.map(option => <label className="design-option" key={option.id}>
        <input type="radio" name="site-design" value={option.id} checked={design === option.id}
          onChange={() => onDesignChange(option.id)} aria-label={option.label} aria-describedby={`design-${option.id}-help`}/>
        <span className="design-option-card">
          <span className="design-preview" data-preview={option.id} aria-hidden="true">
            <span className="design-preview-rail"><i/><i/><i/></span>
            <span className="design-preview-page">
              <i className="design-preview-date"/>
              <span className="design-preview-week"><i/><i/><i/><i/><i/></span>
              <span className="design-preview-agenda"><i/><i/><i/><i/></span>
            </span>
          </span>
          <span className="design-option-text">
            <strong>{option.label}</strong>
            <small id={`design-${option.id}-help`}>{option.description}</small>
          </span>
          <Check className="design-option-check" size={16} aria-hidden="true"/>
        </span>
      </label>)}
    </div>
    <p className="design-picker-note">Выбор сохраняется в этом браузере</p>
  </fieldset>;
}
