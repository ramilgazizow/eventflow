import {DateTime} from 'luxon';
import {kaiTimes} from './kai-calendar';
import type {KaiLesson, KaiSchedule} from './kai-types';

type Interval = {start: number; end: number};
type Slot = Interval & {subjects: string[]};

const minute = 60_000;
export const minimumKaiWindow = 30;

function daysWithLessons(lessons: KaiLesson[], first: string, last: string) {
  const days = new Map<string, Map<number, Slot>>();
  for (const lesson of lessons) {
    if (lesson.date < first || lesson.date > last) continue;
    const times = kaiTimes(lesson);
    if (!times.start.isValid) continue;
    const start = times.start.toMillis();
    let slots = days.get(lesson.date);
    if (!slots) {
      slots = new Map();
      days.set(lesson.date, slots);
    }
    const slot = slots.get(start);
    if (!slot) slots.set(start, {start, end: times.end.toMillis(), subjects: [lesson.subject]});
    else if (!slot.subjects.includes(lesson.subject)) slot.subjects.push(lesson.subject);
  }
  return days;
}

function mergeBusy(slots: Slot[]) {
  const busy: Interval[] = [];
  for (const {start, end} of slots) {
    const last = busy.at(-1);
    if (last && start <= last.end) last.end = Math.max(last.end, end);
    else busy.push({start, end});
  }
  return busy;
}

function findGaps(teacherBusy: Interval[], groupBusy: Interval[]) {
  const gaps: Interval[] = [];
  const add = (start: number, end: number) => {
    if (end - start >= minimumKaiWindow * minute) gaps.push({start, end});
  };
  for (let index = 1; index < teacherBusy.length; index++) {
    let cursor = teacherBusy[index - 1].end;
    const end = teacherBusy[index].start;
    for (const occupied of groupBusy) {
      if (occupied.end <= cursor) continue;
      if (occupied.start >= end) break;
      add(cursor, occupied.start);
      cursor = Math.max(cursor, occupied.end);
    }
    add(cursor, end);
  }
  return gaps;
}

export function kaiTeacherWeek(week: DateTime, teacher: KaiSchedule, group: KaiSchedule | null) {
  const first = week.toISODate()!;
  const last = week.plus({days: 6}).toISODate()!;
  const teacherDays = daysWithLessons(teacher.lessons, first, last);
  const groupDays = daysWithLessons(group?.lessons ?? [], first, last);
  const firstGroupDate = group?.lessons[0]?.date;
  const lastGroupDate = group?.lessons.at(-1)?.date;
  const sortedSlots = (slots?: Map<number, Slot>) => Array.from(slots?.values() ?? []).sort((a, b) => a.start - b.start);

  return Array.from({length: 7}, (_, index) => {
    const date = week.plus({days: index});
    const key = date.toISODate()!;
    const slots = sortedSlots(teacherDays.get(key));
    const busy = mergeBusy(slots);
    const groupKnown = firstGroupDate && lastGroupDate && key >= firstGroupDate && key <= lastGroupDate;
    return {
      date, key, slots,
      minutes: busy.reduce((sum, interval) => sum + (interval.end - interval.start) / minute, 0),
      gaps: findGaps(busy, []),
      sharedGaps: groupKnown ? findGaps(busy, mergeBusy(sortedSlots(groupDays.get(key)))) : null,
    };
  });
}
