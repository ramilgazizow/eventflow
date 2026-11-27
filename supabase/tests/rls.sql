begin;
select set_config('eventflow.test_owner',gen_random_uuid()::text,true),set_config('eventflow.test_other',gen_random_uuid()::text,true),set_config('eventflow.test_event',gen_random_uuid()::text,true);
insert into auth.users(id,email,raw_user_meta_data,raw_app_meta_data,aud,role) values
(current_setting('eventflow.test_owner')::uuid,'eventflow-test-owner@example.invalid','{"name":"Test Owner"}','{}','authenticated','authenticated'),
(current_setting('eventflow.test_other')::uuid,'eventflow-test-other@example.invalid','{"name":"Test Other"}','{}','authenticated','authenticated');
set local role authenticated;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('eventflow.test_owner'),'role','authenticated')::text,true);
select public.save_event(jsonb_build_object('id',current_setting('eventflow.test_event'),'title','RLS test','start_time',now()+interval '1 hour','end_time',now()+interval '2 hours','timezone','UTC','reminders',jsonb_build_array(5,15),'participants',jsonb_build_array('invitee@example.invalid')));
do $$begin
 if (select count(*) from public.events where id=current_setting('eventflow.test_event')::uuid)<>1 then raise exception 'Owner cannot see own event';end if;
 if (select count(*) from public.reminders where event_id=current_setting('eventflow.test_event')::uuid)<>2 then raise exception 'Reminders failed';end if;
 if (select count(*) from public.participants where event_id=current_setting('eventflow.test_event')::uuid)<>1 then raise exception 'Participants failed';end if;
end$$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('eventflow.test_other'),'role','authenticated')::text,true);
do $$declare n integer;begin
 if exists(select 1 from public.events where id=current_setting('eventflow.test_event')::uuid) then raise exception 'Cross-user event leak';end if;
 if exists(select 1 from public.reminders where event_id=current_setting('eventflow.test_event')::uuid) then raise exception 'Cross-user reminder leak';end if;
 if exists(select 1 from public.participants where event_id=current_setting('eventflow.test_event')::uuid) then raise exception 'Cross-user participant leak';end if;
 update public.events set title='Intruder' where id=current_setting('eventflow.test_event')::uuid;get diagnostics n=row_count;if n<>0 then raise exception 'Cross-user update succeeded';end if;
 begin
 perform public.save_event(jsonb_build_object('id',current_setting('eventflow.test_event'),'title','Intruder','start_time',now()+interval '1 hour','end_time',now()+interval '2 hours','timezone','UTC'));
 raise exception 'Cross-user RPC succeeded';
 exception when insufficient_privilege then null;when raise_exception then if sqlerrm<>'Нет доступа' then raise;end if;end;
 perform public.delete_event(current_setting('eventflow.test_event')::uuid);
 if has_table_privilege('authenticated','public.calendar_tokens','select') then raise exception 'Token table exposed';end if;
 if has_function_privilege('anon','public.save_event(jsonb)','execute') then raise exception 'Anonymous RPC exposed';end if;
end$$;
select set_config('request.jwt.claims',jsonb_build_object('sub',current_setting('eventflow.test_owner'),'role','authenticated')::text,true);
select public.save_event(jsonb_build_object('id',current_setting('eventflow.test_event'),'title','Updated','start_time',now()+interval '1 hour','end_time',now()+interval '2 hours','timezone','UTC','reminders',jsonb_build_array(30),'participants',jsonb_build_array('new@example.invalid')));
do $$begin
 if not exists(select 1 from public.events where title='Updated' and deleted_at is null) then raise exception 'Update failed or foreign delete worked';end if;
 if (select count(*) from public.reminders where event_id=current_setting('eventflow.test_event')::uuid)<>1 then raise exception 'Child update not atomic';end if;
 begin
 perform public.save_event(jsonb_build_object('id',gen_random_uuid(),'title','Invalid','start_time',now()+interval '2 hours','end_time',now()+interval '1 hour','timezone','UTC'));raise exception 'Bad interval accepted';
 exception when check_violation then null;end;
end$$;
select public.delete_event(current_setting('eventflow.test_event')::uuid);
do $$begin if not exists(select 1 from public.events where id=current_setting('eventflow.test_event')::uuid and deleted_at is not null) then raise exception 'Soft delete failed';end if;end$$;
reset role;
rollback;
select 'PASS: owner CRUD, child records, cross-user isolation, token privacy, anon denial, interval validation, soft delete; test data rolled back' as result;
