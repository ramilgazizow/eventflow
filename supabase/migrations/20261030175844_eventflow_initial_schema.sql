-- Run once in a new Supabase project. No secrets are stored in this migration.
create extension if not exists pgcrypto;
create schema if not exists private;
revoke all on schema private from public,anon,authenticated;
create table public.users(id uuid primary key references auth.users(id) on delete cascade,name text not null default '',email text,avatar_url text,timezone text not null default 'Europe/Moscow',notifications_enabled boolean not null default true,created_at timestamptz not null default now());
create table public.events(id uuid primary key default gen_random_uuid(),user_id uuid not null references public.users on delete cascade,title text not null check(length(trim(title)) between 1 and 120),description text not null default '',start_time timestamptz not null,end_time timestamptz not null,timezone text not null default 'Europe/Moscow',location text not null default '',category text not null default 'Личное',color text,recurrence_rule text not null default '' check(recurrence_rule in ('','DAILY','WEEKLY','MONTHLY')),status text not null default 'active' check(status in ('active','done','cancelled')),all_day boolean not null default false,created_at timestamptz not null default now(),updated_at timestamptz not null default now(),deleted_at timestamptz,check(end_time>start_time));
create index events_owner_start on public.events(user_id,start_time);
create table public.reminders(id uuid primary key default gen_random_uuid(),event_id uuid not null references public.events on delete cascade,reminder_minutes integer not null check(reminder_minutes in (5,15,30,60,1440)),notification_enabled boolean not null default true,unique(event_id,reminder_minutes));
create table public.participants(id uuid primary key default gen_random_uuid(),event_id uuid not null references public.events on delete cascade,email text not null,unique(event_id,email));
create table public.calendar_integrations(id uuid primary key default gen_random_uuid(),user_id uuid not null references public.users on delete cascade,provider text not null check(provider='google'),external_calendar_id text not null default 'primary',sync_status text not null default 'connected',sync_token text,last_synced_at timestamptz,locked_until timestamptz,unique(user_id,provider));
create table public.external_events(id uuid primary key default gen_random_uuid(),integration_id uuid not null references public.calendar_integrations on delete cascade,event_id uuid not null references public.events on delete cascade,external_event_id text not null,last_synced_at timestamptz not null default now(),unique(integration_id,external_event_id),unique(integration_id,event_id));
-- Server-only tables: no anon/authenticated policies or grants.
create table public.calendar_tokens(user_id uuid primary key references public.users on delete cascade,encrypted_refresh_token text not null);
create table public.oauth_states(state text primary key,user_id uuid not null references public.users on delete cascade,expires_at timestamptz not null);
create table public.push_subscriptions(id uuid primary key default gen_random_uuid(),user_id uuid not null references public.users on delete cascade,endpoint text not null,subscription jsonb not null,unique(user_id,endpoint));
create table public.notification_deliveries(id text primary key,event_id uuid references public.events on delete cascade,delivered_at timestamptz not null default now());
create index external_events_event_idx on public.external_events(event_id);
create index oauth_states_owner_idx on public.oauth_states(user_id);
create index notification_deliveries_event_idx on public.notification_deliveries(event_id);

alter table public.users enable row level security;
alter table public.events enable row level security;
alter table public.reminders enable row level security;
alter table public.participants enable row level security;
alter table public.calendar_integrations enable row level security;
alter table public.external_events enable row level security;
alter table public.calendar_tokens enable row level security;
alter table public.oauth_states enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_deliveries enable row level security;
revoke all on public.calendar_tokens,public.oauth_states,public.notification_deliveries from anon,authenticated;
grant all on public.calendar_tokens,public.oauth_states,public.notification_deliveries to service_role;
create policy own_profile_read on public.users for select to authenticated using(id=(select auth.uid()));
create policy own_profile_update on public.users for update to authenticated using(id=(select auth.uid())) with check(id=(select auth.uid()));
create policy own_events on public.events for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create policy own_reminders on public.reminders for all to authenticated using(exists(select 1 from public.events e where e.id=event_id and e.user_id=(select auth.uid()))) with check(exists(select 1 from public.events e where e.id=event_id and e.user_id=(select auth.uid())));
create policy own_participants on public.participants for all to authenticated using(exists(select 1 from public.events e where e.id=event_id and e.user_id=(select auth.uid()))) with check(exists(select 1 from public.events e where e.id=event_id and e.user_id=(select auth.uid())));
create policy own_integrations_read on public.calendar_integrations for select to authenticated using(user_id=(select auth.uid()));
create policy own_external_read on public.external_events for select to authenticated using(exists(select 1 from public.calendar_integrations i where i.id=integration_id and i.user_id=(select auth.uid())));
create policy own_push on public.push_subscriptions for all to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
grant select,update on public.users to authenticated;
grant select,insert,update on public.events to authenticated;
revoke delete on public.events from authenticated;
grant select,insert,update,delete on public.push_subscriptions,public.reminders,public.participants to authenticated;
grant select on public.calendar_integrations,public.external_events to authenticated;

create function private.handle_new_user() returns trigger language plpgsql security definer set search_path='' as $$begin insert into public.users(id,name,email) values(new.id,coalesce(new.raw_user_meta_data->>'name',''),new.email);return new;end;$$;
revoke execute on function private.handle_new_user() from public,anon,authenticated;
create trigger auth_user_created after insert on auth.users for each row execute function private.handle_new_user();
insert into public.users(id,name,email) select id,coalesce(raw_user_meta_data->>'name',''),email from auth.users on conflict(id) do nothing;
create function public.touch_event() returns trigger language plpgsql set search_path=public as $$begin new.updated_at=now();return new;end;$$;
create trigger event_updated before update on public.events for each row execute function public.touch_event();

create function public.save_event(p_event jsonb) returns uuid language plpgsql security invoker set search_path='' as $$
declare v_id uuid:=(p_event->>'id')::uuid; v_owner uuid:=(select auth.uid());
begin
 if v_owner is null then raise exception 'Требуется вход'; end if;
 if exists(select 1 from public.events where id=v_id and user_id<>v_owner) then raise exception 'Нет доступа';end if;
 if not exists(select 1 from pg_catalog.pg_timezone_names where name=p_event->>'timezone') then raise exception 'Некорректный часовой пояс';end if;
 insert into public.events(id,user_id,title,description,start_time,end_time,timezone,location,category,recurrence_rule,status,all_day)
 values(v_id,v_owner,p_event->>'title',coalesce(p_event->>'description',''),(p_event->>'start_time')::timestamptz,(p_event->>'end_time')::timestamptz,p_event->>'timezone',coalesce(p_event->>'location',''),coalesce(p_event->>'category','Другое'),coalesce(p_event->>'recurrence_rule',''),coalesce(p_event->>'status','active'),coalesce((p_event->>'all_day')::boolean,false))
 on conflict(id) do update set title=excluded.title,description=excluded.description,start_time=excluded.start_time,end_time=excluded.end_time,timezone=excluded.timezone,location=excluded.location,category=excluded.category,recurrence_rule=excluded.recurrence_rule,status=excluded.status,all_day=excluded.all_day,deleted_at=null where public.events.user_id=v_owner;
 if not found then raise exception 'Нет доступа';end if;
 delete from public.reminders where event_id=v_id;
 insert into public.reminders(event_id,reminder_minutes) select distinct v_id,value::integer from jsonb_array_elements_text(coalesce(p_event->'reminders','[]'::jsonb));
 delete from public.participants where event_id=v_id;
 insert into public.participants(event_id,email) select distinct v_id,value from jsonb_array_elements_text(coalesce(p_event->'participants','[]'::jsonb));
 return v_id;
end;$$;
create function public.import_events(p_events jsonb) returns integer language plpgsql security invoker set search_path='' as $$declare item jsonb; n integer:=0;begin if jsonb_array_length(p_events)>2000 then raise exception 'Слишком много событий (максимум 2000)';end if;for item in select value from jsonb_array_elements(p_events) loop perform public.save_event(item);n=n+1;end loop;return n;end;$$;
create function public.delete_event(p_id uuid) returns void language plpgsql security invoker set search_path='' as $$begin if auth.uid() is null then raise exception 'Требуется вход';end if;update public.events set deleted_at=now() where id=p_id and user_id=(select auth.uid());end;$$;
create function public.claim_calendar_sync(p_id uuid) returns boolean language plpgsql security invoker set search_path='' as $$declare n integer;begin update public.calendar_integrations set locked_until=now()+interval '5 minutes' where id=p_id and (locked_until is null or locked_until<now());get diagnostics n=row_count;return n=1;end;$$;
revoke all on function public.claim_calendar_sync(uuid) from public,anon,authenticated;
grant execute on function public.claim_calendar_sync(uuid) to service_role;
revoke all on function public.save_event(jsonb),public.import_events(jsonb),public.delete_event(uuid) from public,anon;
grant execute on function public.save_event(jsonb),public.import_events(jsonb),public.delete_event(uuid) to authenticated;
create function private.touch_parent_event() returns trigger language plpgsql security invoker set search_path='' as $$begin if TG_OP='DELETE' then update public.events set updated_at=now() where id=old.event_id;return old;else update public.events set updated_at=now() where id=new.event_id;return new;end if;end;$$;
revoke all on function private.touch_parent_event() from public,anon,authenticated;
create trigger reminder_changed after insert or update or delete on public.reminders for each row execute function private.touch_parent_event();
create trigger participant_changed after insert or update or delete on public.participants for each row execute function private.touch_parent_event();
-- Optional realtime. Polling every minute works without this publication.
alter publication supabase_realtime add table public.events;
