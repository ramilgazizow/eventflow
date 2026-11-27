import {DateTime} from 'luxon';
import {expandEvents,type Plan} from './domain';

export function monthCalendarDays(events:Plan[],selected:DateTime,category:string){
 const first=selected.startOf('month').startOf('week');
 const occurrences=expandEvents(events,first,first.plus({days:42})).filter(e=>category==='Все'||e.category===category);
 return Array.from({length:42},(_,index)=>{
  const day=first.plus({days:index});const end=day.plus({days:1});
  return {day,events:occurrences.filter(e=>Date.parse(e.occurrence_start)<end.toMillis()&&Date.parse(e.occurrence_end)>day.toMillis())};
 });
}
