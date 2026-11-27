export const designOptions = [
  {id: 'planner', label: 'Ежедневник', description: 'Крупная дата и планы по времени'},
  {id: 'grid', label: 'Сетка', description: 'Компактный календарь и карточки событий'},
  {id: 'notebook', label: 'Блокнот', description: 'Широкие поля и событийная лента'},
] as const;

export type Design = (typeof designOptions)[number]['id'];
export const designStorageKey = 'eventflow-design';

export function resolveDesign(value: unknown): Design {
  return designOptions.find(option => option.id === value)?.id ?? 'planner';
}
