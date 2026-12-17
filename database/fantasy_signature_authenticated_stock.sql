CREATE OR REPLACE FUNCTION fantasy_private.command(action text, payload jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare uid uuid:=auth.uid(); lid uuid; tid uuid; teamrow fantasy_private.teams%rowtype;
 today date:=(now() at time zone 'Europe/Madrid')::date;
 local_time timestamp:=now() at time zone 'Europe/Madrid';
 monday date:=date_trunc('week',local_time)::date;
 locked boolean:=extract(isodow from local_time)>=6 or (extract(isodow from local_time)=5 and local_time::time>=time '12:00');
 p uuid; offered integer; reserved integer; minval integer; i integer; slot_id integer;
 selected uuid[]; selected_cost integer; candidate record; cname text; tname text; attempt integer;
begin
 if uid is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<now())) then raise exception 'Identifícate con tu cuenta oficial confirmada'; end if;
 if action='list' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'name',l.name,'team',t.name) order by l.created_at desc) from fantasy_private.teams t join fantasy_private.leagues l on l.id=t.league_id where t.user_id=uid),'[]'::jsonb);
 end if;
 if action in ('create','join') then
  perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
  tname:=btrim(coalesce(payload->>'team',''));if char_length(tname) not between 1 and 60 or tname~'[<>]' then raise exception 'Nombre de equipo inválido';end if;
  if action='create' then
   cname:=btrim(coalesce(payload->>'name',''));if char_length(cname) not between 1 and 60 or cname~'[<>]' then raise exception 'Nombre de liga inválido';end if;
   -- Serialize creation by account to prevent concurrent quota abuse.
   perform pg_advisory_xact_lock(hashtextextended(uid::text,0));
   if (select count(*) from fantasy_private.leagues where owner_id=uid)>=5 then raise exception 'Máximo cinco ligas por cuenta en beta';end if;
   insert into fantasy_private.leagues(name,owner_id) values(cname,uid) returning id into lid;
  else
   select id into lid from fantasy_private.leagues where invite=upper(btrim(payload->>'invite'));
   if lid is null then raise exception 'Código no válido';end if;
  end if;
  perform 1 from fantasy_private.leagues where id=lid for update;
  select id into tid from fantasy_private.teams where league_id=lid and user_id=uid;
  if tid is not null then return jsonb_build_object('league_id',lid);end if;
  if (select count(*) from fantasy_private.teams where league_id=lid)>=12 then raise exception 'Liga completa (12 equipos en beta)';end if;
  if (select count(*) from fantasy_private.teams where user_id=uid)>=12 then raise exception 'Máximo doce equipos por cuenta';end if;
  -- Same six-player bands and 30-36 M starting value as the local Fantasy.
  for attempt in 1..120 loop
   selected:='{}'::uuid[];selected_cost:=0;
   for i in 1..6 loop
    select c.id,c.value_units into candidate from fantasy_private.catalog c
    where c.active and c.value_units between (array[10000,6000,3000,3000,1000,1000])[i] and (array[18000,10000,6000,6000,3000,3000])[i]
    and not(c.id=any(selected))
    and not exists(select 1 from fantasy_private.roster r where r.league_id=lid and r.player_id=c.id)
    and not exists(select 1 from fantasy_private.market m where m.league_id=lid and m.day=today and m.player_id=c.id)
    and (select count(*) from fantasy_private.catalog x where x.id=any(selected) and x.club_id=c.club_id)<2
    order by random() limit 1;
    if not found then exit;end if;
    selected:=array_append(selected,candidate.id);selected_cost:=selected_cost+candidate.value_units;
   end loop;
   exit when cardinality(selected)=6 and selected_cost between 30000 and 36000;
  end loop;
  if cardinality(selected)<>6 or selected_cost not between 30000 and 36000 then raise exception 'No quedan suficientes tenistas para un reparto equilibrado';end if;
  insert into fantasy_private.teams(league_id,user_id,name,cash) values(lid,uid,tname,50000-selected_cost) returning id into tid;
  insert into fantasy_private.roster(league_id,team_id,player_id,slot,bought_for)
   select lid,tid,c.id,u.ordinality::integer,c.value_units from unnest(selected) with ordinality u(id,ordinality) join fantasy_private.catalog c on c.id=u.id;
  insert into fantasy_private.ledger(league_id,team_id,operation,amount) values(lid,tid,'plantilla inicial',-selected_cost);
  return jsonb_build_object('league_id',lid);
 end if;
 lid:=(payload->>'league_id')::uuid;
 select id into tid from fantasy_private.teams where league_id=lid and user_id=uid;
 if tid is null then raise exception 'No perteneces a esta liga';end if;
 if action='catalog' then return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'club_id',c.club_id,'name',c.name,'club',c.club,'photo',c.photo,'crest',c.crest,'value_units',c.value_units) order by c.value_units desc,c.name) from fantasy_private.catalog c where c.active),'[]'::jsonb);end if;
 perform 1 from fantasy_private.leagues where id=lid for update;
 perform fantasy_private.process_market(lid,today);
 select * into teamrow from fantasy_private.teams where id=tid;
 if action='bid' then
  if locked then raise exception 'Mercado bloqueado';end if;
  p:=(payload->>'player_id')::uuid;offered:=(payload->>'amount')::integer;
  select minimum into minval from fantasy_private.market where league_id=lid and day=today and player_id=p;
  if minval is null or offered is null or offered<minval or offered>500000 or exists(select 1 from fantasy_private.roster where league_id=lid and player_id=p) then raise exception 'Puja o jugador no disponible';end if;
  if (select count(*) from fantasy_private.roster r join fantasy_private.catalog c on c.id=r.player_id where r.team_id=tid and c.club_id=(select club_id from fantasy_private.catalog where id=p))>=2 then raise exception 'Máximo dos tenistas por club';end if;
  select coalesce(sum(amount),0) into reserved from fantasy_private.bids where team_id=tid and status='pending' and player_id<>p;
  if offered>teamrow.cash-reserved then raise exception 'Saldo insuficiente';end if;
  insert into fantasy_private.bids(league_id,day,player_id,team_id,amount) values(lid,today,p,tid,offered)
   on conflict(league_id,day,player_id,team_id) do update set amount=excluded.amount,placed_at=clock_timestamp(),status='pending';
 elsif action='cancel' then
  if locked then raise exception 'Mercado bloqueado';end if;
  update fantasy_private.bids set status='cancelled' where league_id=lid and day=today and player_id=(payload->>'player_id')::uuid and team_id=tid and status='pending';
 elsif action='sell' then
  if locked then raise exception 'Mercado bloqueado';end if;
  p:=(payload->>'player_id')::uuid;
  select c.value_units into minval from fantasy_private.roster r join fantasy_private.catalog c on c.id=r.player_id where r.team_id=tid and r.player_id=p;
  if minval is null then raise exception 'No tienes este jugador';end if;
  offered:=round(minval*.95);
  delete from fantasy_private.roster where team_id=tid and player_id=p;
  delete from fantasy_private.lineups where team_id=tid and week=monday;
  update fantasy_private.teams set cash=cash+offered where id=tid;
  insert into fantasy_private.ledger(league_id,team_id,player_id,operation,amount) values(lid,tid,p,'venta',offered);
 elsif action='lineup' then
  if locked then raise exception 'Alineación bloqueada hasta el lunes';end if;
  select array_agg(value::uuid order by ordinality) into selected from jsonb_array_elements_text(payload->'players') with ordinality;
  if cardinality(selected) is distinct from 6 or (select count(distinct x) from unnest(selected) x)<>6 or (select count(*) from fantasy_private.roster where team_id=tid and player_id=any(selected))<>6 then raise exception 'Selecciona seis tenistas propios';end if;
  p:=(payload->>'captain')::uuid;
  if p is null or not(p=any(selected[1:4])) or (payload->>'vice')::uuid is null or (payload->>'vice')::uuid=p or not((payload->>'vice')::uuid=any(selected[1:4])) then raise exception 'Capitán y vice deben ser titulares distintos';end if;
  insert into fantasy_private.lineups values(tid,monday,selected,p,(payload->>'vice')::uuid) on conflict(team_id,week) do update set players=excluded.players,captain=excluded.captain,vice=excluded.vice;
 elsif action<>'state' then raise exception 'Operación no disponible';
 end if;
 return jsonb_build_object(
 'league',(select jsonb_build_object('id',id,'name',name,'invite',invite) from fantasy_private.leagues where id=lid),
 'team',(select jsonb_build_object('id',id,'name',name,'cash',cash,'points',points) from fantasy_private.teams where id=tid),
 'locked',locked,'market_day',today,'server_now',now(),'market_deadline',((today+1)::timestamp at time zone 'Europe/Madrid'),
 'roster',coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object('slot',r.slot,'bought_for',r.bought_for) order by r.slot) from fantasy_private.roster r join fantasy_private.catalog c on c.id=r.player_id where r.team_id=tid),'[]'::jsonb),
 'market',coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object('minimum',m.minimum,'my_bid',(select amount from fantasy_private.bids b where b.league_id=lid and b.day=today and b.team_id=tid and b.player_id=c.id and b.status='pending')) order by c.name) from fantasy_private.market m join fantasy_private.catalog c on c.id=m.player_id where m.league_id=lid and m.day=today and c.active and not exists(select 1 from fantasy_private.roster r where r.league_id=lid and r.player_id=c.id)),'[]'::jsonb),
 'rank',coalesce((select jsonb_agg(jsonb_build_object('name',name,'points',points) order by points desc,name) from fantasy_private.teams where league_id=lid),'[]'::jsonb),
 'lineup',(select to_jsonb(x)-'team_id' from fantasy_private.lineups x where team_id=tid and week=monday),
 'history',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select l.operation,l.amount,l.created_at,c.name as player from fantasy_private.ledger l left join fantasy_private.catalog c on c.id=l.player_id where l.team_id=tid order by l.created_at desc limit 60) x),'[]'::jsonb)
 );
end $function$;
