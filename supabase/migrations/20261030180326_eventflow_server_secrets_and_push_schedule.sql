create extension if not exists pg_cron with schema pg_catalog;
create extension if not exists pg_net;
grant usage on schema private to service_role;
create or replace function private.read_eventflow_secret(p_name text) returns text language plpgsql security definer set search_path='' as $$
begin
 if current_setting('role',true)<>'service_role' then raise exception 'Server access only' using errcode='42501';end if;
 if p_name not in ('TOKEN_ENCRYPTION_KEY','CRON_SECRET','VAPID_PUBLIC_KEY','VAPID_PRIVATE_KEY','VAPID_SUBJECT') then raise exception 'Unknown configuration key';end if;
 return (select decrypted_secret from vault.decrypted_secrets where name='eventflow_'||p_name limit 1);
end;$$;
revoke all on function private.read_eventflow_secret(text) from public,anon,authenticated;
grant execute on function private.read_eventflow_secret(text) to service_role;
create or replace function public.eventflow_read_secret(p_name text) returns text language sql security invoker set search_path='' as $$ select private.read_eventflow_secret(p_name); $$;
revoke all on function public.eventflow_read_secret(text) from public,anon,authenticated;
grant execute on function public.eventflow_read_secret(text) to service_role;
create or replace function private.initialize_eventflow_push(p_public text,p_private text) returns void language plpgsql security definer set search_path='' as $$
begin
 if current_setting('role',true)<>'service_role' then raise exception 'Server access only' using errcode='42501';end if;
 if length(p_public)<>87 or length(p_private)<>43 then raise exception 'Invalid VAPID keys';end if;
 perform pg_advisory_xact_lock(hashtextextended('eventflow-vapid-init',0));
 if not exists(select 1 from vault.secrets where name='eventflow_VAPID_PUBLIC_KEY') then
 perform vault.create_secret(p_public,'eventflow_VAPID_PUBLIC_KEY','Browser Web Push public key');
 perform vault.create_secret(p_private,'eventflow_VAPID_PRIVATE_KEY','Web Push private signing key');
 end if;
end;$$;
revoke all on function private.initialize_eventflow_push(text,text) from public,anon,authenticated;
grant execute on function private.initialize_eventflow_push(text,text) to service_role;
create or replace function public.eventflow_initialize_push(p_public text,p_private text) returns void language sql security invoker set search_path='' as $$select private.initialize_eventflow_push(p_public,p_private);$$;
revoke all on function public.eventflow_initialize_push(text,text) from public,anon,authenticated;
grant execute on function public.eventflow_initialize_push(text,text) to service_role;
do $$begin
 if not exists(select 1 from vault.secrets where name='eventflow_TOKEN_ENCRYPTION_KEY') then perform vault.create_secret(encode(extensions.gen_random_bytes(32),'base64'),'eventflow_TOKEN_ENCRYPTION_KEY','AES-GCM calendar token encryption key');end if;
 if not exists(select 1 from vault.secrets where name='eventflow_CRON_SECRET') then perform vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'eventflow_CRON_SECRET','Scheduled reminder request credential');end if;
end;$$;
create policy server_only_tokens on public.calendar_tokens for all to service_role using(true) with check(true);
create policy server_only_oauth on public.oauth_states for all to service_role using(true) with check(true);
create policy server_only_deliveries on public.notification_deliveries for all to service_role using(true) with check(true);
select cron.schedule('eventflow-reminders','* * * * *',$job$
 select net.http_post(
  url:='https://YOUR_PROJECT_REF.supabase.co/functions/v1/reminder-push',
  headers:=jsonb_build_object('Content-Type','application/json','x-cron-secret',(select decrypted_secret from vault.decrypted_secrets where name='eventflow_CRON_SECRET')),
  body:='{"action":"tick"}'::jsonb,timeout_milliseconds:=10000);
$job$);
