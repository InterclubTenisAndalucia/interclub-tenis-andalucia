
create extension if not exists pg_cron;
create function fantasy_private.tick() returns void language plpgsql set search_path='' as $$
declare lid uuid; today date:=(now() at time zone 'Europe/Madrid')::date;
 local_time timestamp:=now() at time zone 'Europe/Madrid'; monday date:=date_trunc('week',local_time)::date;
begin
 for lid in select id from fantasy_private.leagues for update skip locked loop
  -- Freeze a default lineup only at or after the Friday deadline, before processing further market awards.
  if extract(isodow from local_time)>=6 or (extract(isodow from local_time)=5 and local_time::time>=time '12:00') then
   insert into fantasy_private.lineups(team_id,week,players,captain,vice)
    select r.team_id,monday,array_agg(r.player_id order by r.slot),(array_agg(r.player_id order by r.slot))[1],(array_agg(r.player_id order by r.slot))[2]
    from fantasy_private.roster r where r.league_id=lid group by r.team_id having count(*)=6
    on conflict(team_id,week) do nothing;
  end if;
  perform fantasy_private.process_market(lid,today);
 end loop;
end $$;
revoke all on function fantasy_private.tick() from public,anon,authenticated;
select cron.schedule('fantasy-official-market-clock','*/5 * * * *','select fantasy_private.tick()');

