import {describe,it,expect} from 'vitest';
import {DateTime} from 'luxon';
import type {Plan} from './domain';
import {monthCalendarDays} from './month-calendar';

const date=DateTime.fromISO('2026-11-01',{zone:'Europe/Moscow'});
const plan:Plan={id:'test',title:'Встреча',description:'',start_time:'2026-11-01T10:00:00+03:00',end_time:'2026-11-01T11:00:00+03:00',timezone:'Europe/Moscow',location:'',category:'Работа',recurrence_rule:'',reminders:[],participants:[],status:'active',all_day:false,updated_at:''};
const eventsOn=(list:ReturnType<typeof monthCalendarDays>,day:string)=>list.find(d=>d.day.toISODate()===day)!.events;

describe('month calendar events',()=>{
 it('includes the final day of a six-row month and adjacent dates',()=>{
  const days=monthCalendarDays([],date,'Все');
  expect(days).toHaveLength(42);
  expect(days[0].day.toISODate()).toBe('2026-10-26');
  expect(days.at(-1)!.day.toISODate()).toBe('2026-12-06');
  expect(days.some(d=>d.day.toISODate()==='2026-11-30')).toBe(true);
 });
 it('shows a multi-day all-day event on each covered day, excluding the end date',()=>{
  const days=monthCalendarDays([{...plan,all_day:true,start_time:'2026-10-31T00:00:00+03:00',end_time:'2026-11-02T00:00:00+03:00'}],date,'Все');
  expect(eventsOn(days,'2026-10-31')).toHaveLength(1);
  expect(eventsOn(days,'2026-11-01')).toHaveLength(1);
  expect(eventsOn(days,'2026-11-02')).toHaveLength(0);
 });
 it('assigns events to the viewing timezone, rather than their original date',()=>{
  const days=monthCalendarDays([{...plan,start_time:'2026-11-01T00:30:00+03:00',end_time:'2026-11-01T01:30:00+03:00'}],date.setZone('America/New_York'),'Все');
  expect(eventsOn(days,'2026-10-31')).toHaveLength(1);
  expect(eventsOn(days,'2026-11-01')).toHaveLength(0);
 });
 it('expands recurring instances and applies the category filter to counts and cards together',()=>{
  const weekly={...plan,recurrence_rule:'WEEKLY' as const,start_time:'2026-10-26T10:00:00+03:00',end_time:'2026-10-26T11:00:00+03:00'};
  const days=monthCalendarDays([weekly,{...plan,id:'personal',category:'Личное',start_time:'2026-11-02T12:00:00+03:00',end_time:'2026-11-02T13:00:00+03:00'}],date,'Работа');
  expect(eventsOn(days,'2026-11-02')).toHaveLength(1);
  expect(eventsOn(days,'2026-11-09')).toHaveLength(1);
  expect(eventsOn(days,'2026-11-03')).toHaveLength(0);
  expect(eventsOn(days,'2026-11-02')[0].id).toBe('test');
 });
 it('does not display cancelled or deleted events',()=>{
  const days=monthCalendarDays([{...plan,status:'cancelled'},{...plan,id:'deleted',deleted_at:'2026-10-31T12:00:00Z'}],date,'Все');
  expect(eventsOn(days,'2026-11-01')).toHaveLength(0);
 });
});
