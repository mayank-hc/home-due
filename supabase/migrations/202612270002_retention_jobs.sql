begin;
select cron.schedule('homedue-expire-invites','10 20 * * *','select homedue_private.expire_invitations()');
select cron.schedule('homedue-scan-totals','20 20 * * *','select homedue_private.rollup_scans()');
commit;
