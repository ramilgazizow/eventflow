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

const linkedIcons = ['favicon-32.png', 'favicon-48.png', 'apple-touch-icon.png'] as const;
type DesignIcon = typeof linkedIcons[number] | 'app-192.png';

export function designIconPath(design: Design, file: DesignIcon = 'app-192.png') {
  const name = design === 'planner' ? file : design + '-' + file;
  return '/icons/' + name + '?v=3';
}

export function applyDesignIcons(design: Design) {
  for (const file of linkedIcons) {
    document.head.querySelector<HTMLLinkElement>(`[data-design-icon="${file}"]`)
      ?.setAttribute('href', designIconPath(design, file));
  }
  const manifest = design === 'planner' ? '/manifest.webmanifest?v=3' : `/manifest-${design}.webmanifest?v=3`;
  document.head.querySelector('link[rel="manifest"]')?.setAttribute('href', manifest);
}
