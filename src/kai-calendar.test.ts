import {describe, expect, it} from 'vitest';
import {DateTime} from 'luxon';
import {normaliseKaiSchedule} from './kai-source';
import {kaiCalendarPlans} from './kai-calendar';
import type {Plan} from './domain';

const now = new Date('2026-11-27T08:00:00Z');

describe('КАИ', () => {
  it('uses listed dates across the year boundary and combines duplicate lecture groups', () => {
    const row = {dayDate:'22.12 12.01',dayNum:2,dayTime:' 09:40 ',disciplName:'Математика',audNum:'305',disciplType:'лек'};
    const schedule = normaliseKaiSchedule({
      2:[{...row,group:'1101'},{...row,group:'1102'},{...row,dayDate:'по согласованию'}],
    },now);
    expect(schedule.lessons.map(item=>[item.date,item.time,item.groups])).toEqual([
      ['2026-12-22','09:40',['1101','1102']],['2027-01-12','09:40',['1101','1102']],
    ]);
    expect(schedule.undated).toBe(1);
  });

  it('keeps a listed one-off date and skips invalid calendar dates', () => {
    const schedule = normaliseKaiSchedule({
      5:[{dayDate:'27.11; 31.11; 01.12.2026',dayNum:5,dayTime:'13:30',disciplName:'Физика'}],
    },now);
    expect(schedule.lessons.map(item=>item.date)).toEqual(['2026-11-27','2026-12-01']);
  });

  it('marks overlapping active occurrences across time zones and excludes boundary touches', () => {
    const schedule = normaliseKaiSchedule({
      5:[{dayDate:'27.11',dayNum:5,dayTime:'15:10',disciplName:'Физика'}],
    },now);
    const create = (id:string,start_time:string,end_time:string,status:Plan['status']='active'):Plan => ({
      id,title:id,start_time,end_time,status,timezone:'UTC',description:'',location:'',
      category:'Личное',recurrence_rule:'',reminders:[],participants:[],all_day:false,updated_at:now.toISOString(),
    });
    const appointments = [
      create('Тренировка','2026-11-27T13:00:00Z','2026-11-27T14:00:00Z'),
      create('Граница','2026-11-27T13:40:00Z','2026-11-27T14:30:00Z'),
      create('Отменено','2026-11-27T13:00:00Z','2026-11-27T14:00:00Z','cancelled'),
    ];
    const from = DateTime.fromISO('2026-11-27',{zone:'UTC'});
    const pair = kaiCalendarPlans(schedule,appointments,from,from.plus({days:1}))[0];
    expect(pair.end_time).toContain('16:40');
    expect(pair.kai?.conflicts.map(item=>item.title)).toEqual(['Тренировка']);
    expect(appointments).toHaveLength(3);
  });
});
