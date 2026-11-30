-- Reconcile only the selected period. Keep the previous RPC during application rollout.
create function public.reconcile_kai_events_in_period(
  p_user uuid, p_group text, p_from timestamptz, p_until timestamptz, p_lessons jsonb, p_remove_missing boolean
) returns jsonb language plpgsql security invoker set search_path = '' as $$
declare
  added integer;
  updated integer;
  removed integer := 0;
begin
  if p_from is null or (p_until is not null and p_until <= p_from) then
    raise exception 'Неверные границы периода';
  end if;
  if jsonb_typeof(p_lessons) <> 'array' or jsonb_array_length(p_lessons) > 2000 then
    raise exception 'Слишком много занятий или неверный формат расписания';
  end if;

  with incoming as (
    select * from jsonb_to_recordset(p_lessons) as lesson(
      key text, title text, description text, location text, start_time timestamptz, end_time timestamptz
    )
  )
  update public.events e set
    title = i.title, description = i.description, location = i.location,
    start_time = i.start_time, end_time = i.end_time, timezone = 'Europe/Moscow',
    status = 'active', category = 'Учёба', all_day = false, recurrence_rule = ''
  from incoming i
  where e.user_id = p_user and e.kai_group = p_group and e.kai_key = i.key and e.deleted_at is null
    and e.start_time >= p_from and (p_until is null or e.start_time < p_until)
    and i.start_time >= p_from and (p_until is null or i.start_time < p_until)
    and (e.title,e.description,e.location,e.start_time,e.end_time,e.timezone,e.status,e.category,e.all_day,e.recurrence_rule)
      is distinct from (i.title,i.description,i.location,i.start_time,i.end_time,'Europe/Moscow','active','Учёба',false,'');
  get diagnostics updated = row_count;

  insert into public.events (
    user_id, kai_group, kai_key, title, description, location, start_time, end_time, timezone, category
  )
  select p_user, p_group, i.key, i.title, i.description, i.location, i.start_time, i.end_time, 'Europe/Moscow', 'Учёба'
  from jsonb_to_recordset(p_lessons) as i(
    key text, title text, description text, location text, start_time timestamptz, end_time timestamptz
  )
  where i.start_time >= p_from and (p_until is null or i.start_time < p_until)
  on conflict (user_id,kai_group,kai_key) where kai_key is not null and deleted_at is null do nothing;
  get diagnostics added = row_count;

  if p_remove_missing then
    update public.events e set deleted_at = now()
    where e.user_id = p_user and e.kai_key is not null and e.deleted_at is null and e.start_time >= p_from
      and (p_until is null or e.start_time < p_until)
      and (e.kai_group <> p_group or not exists (
        select 1 from jsonb_array_elements(p_lessons) as lesson(value)
        where lesson.value->>'key' = e.kai_key
      ));
    get diagnostics removed = row_count;
  end if;

  return jsonb_build_object('added', added, 'updated', updated, 'removed', removed);
end;
$$;

revoke execute on function public.reconcile_kai_events_in_period(uuid,text,timestamptz,timestamptz,jsonb,boolean) from public,anon,authenticated;
grant execute on function public.reconcile_kai_events_in_period(uuid,text,timestamptz,timestamptz,jsonb,boolean) to service_role;
