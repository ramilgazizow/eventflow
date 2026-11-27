select cron.alter_job(jobid,active:=false) from cron.job where jobname='eventflow-reminders';
drop extension pg_net;
create extension pg_net with schema extensions;
select cron.alter_job(jobid,active:=true) from cron.job where jobname='eventflow-reminders';
