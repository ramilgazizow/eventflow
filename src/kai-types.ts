export type KaiMode = 'group' | 'teacher';

export type KaiSelection = {
  mode: KaiMode;
  id: string;
  label: string;
  form?: string;
};

export type KaiLesson = {
  date: string;
  time: string;
  subject: string;
  kind: string;
  teacher: string;
  building: string;
  room: string;
  groups: string[];
};

export type KaiSchedule = {
  lessons: KaiLesson[];
  fetchedAt: string;
  undated: number;
};

export const kaiZone = 'Europe/Moscow';
export const kaiPages = {
  group: 'https://kai.ru/web/studentu/raspisanie1',
  teacher: 'https://kai.ru/web/sotrudniku/raspisanie',
};
