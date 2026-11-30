import type {KaiLesson, KaiSelection} from './kai-types.ts';

export function kaiSelectionKey(choice: KaiSelection) {
  return [choice.mode, choice.id, choice.form ?? ''].join(':');
}

export function kaiLessonKey(lesson: KaiLesson) {
  return JSON.stringify([lesson.date, lesson.time, lesson.subject, lesson.kind, lesson.teacher]);
}
