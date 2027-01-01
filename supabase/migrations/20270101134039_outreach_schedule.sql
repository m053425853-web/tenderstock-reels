-- Sunday to Thursday, 07:30 UTC. Sends only what an admin approved.
select cron.schedule('outreach', '30 7 * * 0-4', $$select private.call_agent('outreach')$$);
