import {DateTime} from 'luxon';
import {expandEvents, type Occurrence, type Plan} from './domain';
import {kaiZone, type KaiLesson, type KaiSchedule} from './kai-types';

export function kaiTimes(lesson: KaiLesson) {
  const start = DateTime.fromISO(lesson.date + 'T' + lesson.time, {zone: kaiZone});
  // 90-minute university class, per KAI regulation P-8.1-05-2026 §4.6.
  return {start, end: start.plus({minutes: 90})};
}

export function kaiLocation(lesson: KaiLesson) {
  return [lesson.building && `Корпус ${lesson.building}`, lesson.room && `ауд. ${lesson.room}`].filter(Boolean).join(', ');
}

export function kaiKind(kind: string) {
  return ({лек: 'Лекция', пр: 'Практика', лаб: 'Лабораторная'} as Record<string, string>)[kind.toLowerCase().replace(/\.$/, '')] ?? kind;
}

export function kaiCalendarPlans(schedule: KaiSchedule, personal: Plan[], start: DateTime, end: DateTime): Plan[] {
  const appointments = expandEvents(personal, start, end).filter(event => event.status === 'active');
  return schedule.lessons.flatMap(lesson => {
    const times = kaiTimes(lesson);
    if (!times.start.isValid || times.start >= end || times.end <= start) return [];
    const conflicts = appointments.filter(event =>
      Date.parse(event.occurrence_start) < times.end.toMillis() && Date.parse(event.occurrence_end) > times.start.toMillis()
    ).map(event => ({
      title: event.title,
      start: event.occurrence_start,
      end: event.occurrence_end,
      allDay: event.all_day,
    }));
    return [{
      id: 'kai:' + JSON.stringify([lesson.date, lesson.time, lesson.subject, lesson.kind, lesson.teacher, lesson.building, lesson.room]),
      category: 'Учёба', title: lesson.subject, description: '', location: kaiLocation(lesson),
      start_time: times.start.toISO()!, end_time: times.end.toISO()!, timezone: kaiZone,
      status: 'active', recurrence_rule: '', all_day: false, reminders: [], participants: [],
      updated_at: schedule.fetchedAt, kai: {lesson, conflicts},
    }];
  });
}

export type KaiCalendarInfo = {
  lesson: KaiLesson;
  conflicts: Array<{title: Occurrence['title']; start: string; end: string; allDay: boolean}>;
};
