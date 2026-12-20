-- Fantasy market: synchronize the catalog with active players from visible clubs.
-- New visible players start at 6 M€ because club_players has no fantasy valuation field.
-- Baseline seed preserves player-to-player ranking; all categories receive an additional 5 M€.
ALTER TABLE fantasy_private.catalog ADD COLUMN IF NOT EXISTS pricing_seed integer;
UPDATE fantasy_private.catalog SET pricing_seed=value_units WHERE pricing_seed IS NULL;
ALTER TABLE fantasy_private.catalog ALTER COLUMN pricing_seed SET DEFAULT 11000;
ALTER TABLE fantasy_private.catalog DROP CONSTRAINT IF EXISTS catalog_value_units_check;
ALTER TABLE fantasy_private.catalog ADD CONSTRAINT catalog_value_units_check CHECK (value_units >= 1000 AND value_units <= 23000);
ALTER TABLE fantasy_private.catalog ALTER COLUMN pricing_seed SET NOT NULL;

CREATE OR REPLACE FUNCTION fantasy_private.sync_catalog()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
BEGIN
 INSERT INTO fantasy_private.catalog(id,club_id,name,club,photo,crest,value_units,active,pricing_seed)
 SELECT p.id,p.club_id,p.name,c.name,p.photo_url,c.crest_url,11000,true,11000
 FROM public.club_players p
 JOIN public.clubs c ON c.id=p.club_id
 ON CONFLICT (id) DO UPDATE SET
  club_id=excluded.club_id,name=excluded.name,club=excluded.club,
  photo=excluded.photo,crest=excluded.crest,active=true;
 UPDATE fantasy_private.catalog fc
 SET active=false
 WHERE fc.active AND NOT EXISTS (SELECT 1 FROM public.club_players p WHERE p.id=fc.id);
 UPDATE fantasy_private.catalog fc
 SET value_units=CASE
  WHEN c.name='Club Tenis Mirabueno' THEN 20000+round(((fc.pricing_seed-6000)::numeric/17000)*3000)::integer
  WHEN c.name='The Racket Club' THEN 18000+round(((fc.pricing_seed-6000)::numeric/17000)*3000)::integer
  WHEN p.is_federated IS TRUE THEN 11500+round(((fc.pricing_seed-6000)::numeric/17000)*4500)::integer
  WHEN p.is_federated IS NULL THEN 9000+round(((fc.pricing_seed-6000)::numeric/17000)*1500)::integer
  ELSE 6500+round(((fc.pricing_seed-6000)::numeric/17000)*4000)::integer
 END
 FROM public.club_players p JOIN public.clubs c ON c.id=p.club_id
 WHERE fc.id=p.id;
END
$function$
;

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
 locked boolean:=false;
 p uuid; offered integer; reserved integer; minval integer; i integer; slot_id integer;
 clause_locked boolean:=false;
 rival_id uuid; protection timestamptz; cost integer; inserted_count integer;
 selected uuid[]; selected_cost integer; candidate record; cname text; tname text; attempt integer;
begin
 if now()<timestamptz '2026-12-20 00:00:00 Europe/Madrid' then raise exception 'El Fantasy Interclub abre el 20 de diciembre.'; end if;
 if uid is null or coalesce(auth.jwt()->>'is_anonymous','false')='true' or not exists(select 1 from auth.users u where u.id=uid and u.email_confirmed_at is not null and (u.banned_until is null or u.banned_until<now())) then raise exception 'Identifícate con tu cuenta oficial confirmada'; end if;
 if action='list' then
  return coalesce((select jsonb_agg(jsonb_build_object('id',l.id,'name',l.name,'team',t.name) order by l.created_at desc) from fantasy_private.teams t join fantasy_private.leagues l on l.id=t.league_id where t.user_id=uid),'[]'::jsonb);
 end if;
 if action in ('create','join') then
  perform fantasy_private.sync_catalog();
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
  -- Six initial players are granted free; the full 50 M remains available for the market.
  for attempt in 1..120 loop
   selected:='{}'::uuid[];selected_cost:=0;
   for i in 1..6 loop
    select c.id,c.value_units into candidate from fantasy_private.catalog c
    where c.active
    and not(c.id=any(selected))
    and not exists(select 1 from fantasy_private.roster r where r.league_id=lid and r.player_id=c.id)
    and (select count(*) from fantasy_private.catalog x where x.id=any(selected) and x.club_id=c.club_id)<2
    order by random() limit 1;
    if not found then exit;end if;
    selected:=array_append(selected,candidate.id);selected_cost:=selected_cost+candidate.value_units;
   end loop;
   exit when cardinality(selected)=6;
  end loop;
  if cardinality(selected)<>6 then raise exception 'No quedan suficientes tenistas para la plantilla inicial';end if;
  insert into fantasy_private.teams(league_id,user_id,name,cash) values(lid,uid,tname,50000) returning id into tid;
  insert into fantasy_private.roster(league_id,team_id,player_id,slot,bought_for,clause_units)
   select lid,tid,c.id,u.ordinality::integer,0,round(c.value_units*1.5)::integer
   from unnest(selected) with ordinality u(id,ordinality)
   join fantasy_private.catalog c on c.id=u.id;
  insert into fantasy_private.ledger(league_id,team_id,operation,amount) values(lid,tid,'plantilla inicial gratuita',0);
  return jsonb_build_object('league_id',lid);
 end if;
 lid:=(payload->>'league_id')::uuid;
 select id into tid from fantasy_private.teams where league_id=lid and user_id=uid;
 if tid is null then raise exception 'No perteneces a esta liga';end if;
 if action='catalog' then perform fantasy_private.sync_catalog(); return coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'club_id',c.club_id,'name',c.name,'club',c.club,'photo',c.photo,'crest',c.crest,'value_units',c.value_units) order by c.value_units desc,c.name) from fantasy_private.catalog c where c.active),'[]'::jsonb);end if;
 perform 1 from fantasy_private.leagues where id=lid for update;
 perform fantasy_private.process_market(lid,today);
 select * into teamrow from fantasy_private.teams where id=tid;
 if action='favorite' then
  p:=(payload->>'player_id')::uuid;
  if not exists(select 1 from fantasy_private.catalog where id=p and active) then raise exception 'Tenista no disponible';end if;
  if coalesce((payload->>'enabled')::boolean,false) then insert into fantasy_private.favorites values(tid,p) on conflict do nothing;
  else delete from fantasy_private.favorites where team_id=tid and player_id=p;end if;
 elsif action='daily_reward' then
  insert into fantasy_private.daily_rewards values(tid,today) on conflict do nothing;
  get diagnostics inserted_count = row_count;
  if inserted_count=0 then raise exception 'Recompensa diaria ya recibida';end if;
  update fantasy_private.teams set cash=cash+50 where id=tid;
  insert into fantasy_private.ledger(league_id,team_id,operation,amount) values(lid,tid,'recompensa diaria',50);
 elsif action='intocable' then
  p:=(payload->>'player_id')::uuid;
  if not exists(select 1 from fantasy_private.roster where team_id=tid and player_id=p) then raise exception 'Selecciona un tenista de tu plantilla';end if;
  insert into fantasy_private.card_uses(team_id,card,player_id,week) values(tid,'intocable',p,monday) on conflict do nothing;
  get diagnostics inserted_count=row_count;
  if inserted_count=0 then raise exception 'Carta Intocable ya utilizada';end if;
  update fantasy_private.roster set protected_until=greatest(coalesce(protected_until,now()),now()+interval '48 hours') where team_id=tid and player_id=p;
  insert into fantasy_private.ledger(league_id,team_id,player_id,operation,amount) values(lid,tid,p,'carta Intocable',0);
 elsif action='raise_clause' then
  if clause_locked then raise exception 'Cláusulas cerradas';end if;
  p:=(payload->>'player_id')::uuid;offered:=(payload->>'amount')::integer;
  select clause_units into minval from fantasy_private.roster where team_id=tid and player_id=p;
  if minval is null or offered is null or offered<=minval or offered>500000 then raise exception 'Importe de cláusula inválido';end if;
  cost:=ceil((offered-minval)::numeric/2);
  select coalesce(sum(amount),0) into reserved from fantasy_private.bids where team_id=tid and status='pending';
  if cost>teamrow.cash-reserved then raise exception 'Saldo libre insuficiente';end if;
  update fantasy_private.roster set clause_units=offered where team_id=tid and player_id=p;
  update fantasy_private.teams set cash=cash-cost where id=tid;
  insert into fantasy_private.ledger(league_id,team_id,player_id,operation,amount) values(lid,tid,p,'subida de cláusula',-cost);
 elsif action='buy_clause' then
  if clause_locked then raise exception 'Cláusulas cerradas';end if;
  p:=(payload->>'player_id')::uuid;
  select r.team_id,r.clause_units,r.protected_until into rival_id,offered,protection from fantasy_private.roster r where r.league_id=lid and r.player_id=p and r.team_id<>tid;
  if rival_id is null or offered is null or not exists(select 1 from fantasy_private.catalog where id=p and active) then raise exception 'El tenista no está disponible';end if;
  if offered is distinct from (payload->>'amount')::integer then raise exception 'La cláusula ha cambiado. Actualiza la liga.';end if;
  if protection>now() then raise exception 'El tenista está protegido';end if;
  select s into slot_id from generate_series(1,6) s where not exists(select 1 from fantasy_private.roster r where r.team_id=tid and r.slot=s) order by s limit 1;
  if slot_id is null then raise exception 'Libera una plaza en la plantilla';end if;
  if (select count(*) from fantasy_private.roster r join fantasy_private.catalog c on c.id=r.player_id where r.team_id=tid and c.club_id=(select club_id from fantasy_private.catalog where id=p))>=2 then raise exception 'Máximo dos tenistas por club';end if;
  select coalesce(sum(amount),0) into reserved from fantasy_private.bids where team_id=tid and status='pending';
  if offered>teamrow.cash-reserved then raise exception 'Saldo libre insuficiente';end if;
  delete from fantasy_private.roster where league_id=lid and player_id=p and team_id=rival_id;
  delete from fantasy_private.lineups where team_id in(tid,rival_id) and week=monday;
  insert into fantasy_private.roster(league_id,team_id,player_id,slot,bought_for,clause_units,protected_until) values(lid,tid,p,slot_id,offered,round(offered*1.5),now()+interval '24 hours');
  update fantasy_private.teams set cash=cash-offered where id=tid;
  update fantasy_private.teams set cash=cash+offered where id=rival_id;
  insert into fantasy_private.ledger(league_id,team_id,player_id,operation,amount) values(lid,tid,p,'compra por cláusula',-offered),(lid,rival_id,p,'venta por cláusula',offered);
 elsif action='bid' then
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
 'locked',locked,'clause_locked',clause_locked,'market_day',today,'server_now',now(),'market_deadline',((today+1)::timestamp at time zone 'Europe/Madrid'),
 'roster',coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object('slot',r.slot,'bought_for',r.bought_for,'clause_units',r.clause_units,'protected_until',r.protected_until) order by r.slot) from fantasy_private.roster r join fantasy_private.catalog c on c.id=r.player_id where r.team_id=tid),'[]'::jsonb),
 'market',coalesce((select jsonb_agg(to_jsonb(c)||jsonb_build_object('minimum',m.minimum,'my_bid',(select amount from fantasy_private.bids b where b.league_id=lid and b.day=today and b.team_id=tid and b.player_id=c.id and b.status='pending')) order by c.name) from fantasy_private.market m join fantasy_private.catalog c on c.id=m.player_id where m.league_id=lid and m.day=today and c.active and not exists(select 1 from fantasy_private.roster r where r.league_id=lid and r.player_id=c.id)),'[]'::jsonb),
 'favorites',coalesce((select jsonb_agg(player_id) from fantasy_private.favorites where team_id=tid),'[]'::jsonb),
 'cards',coalesce((select jsonb_agg(card) from fantasy_private.card_uses where team_id=tid),'[]'::jsonb),
 'reward_claimed',exists(select 1 from fantasy_private.daily_rewards where team_id=tid and day=today),
 'rivals',coalesce((select jsonb_agg(jsonb_build_object('id',c.id,'club_id',c.club_id,'name',c.name,'club',c.club,'photo',c.photo,'crest',c.crest,'value_units',c.value_units,'clause_units',r.clause_units,'protected_until',r.protected_until,'team_name',t.name) order by t.name,c.name) from fantasy_private.roster r join fantasy_private.teams t on t.id=r.team_id join fantasy_private.catalog c on c.id=r.player_id where r.league_id=lid and r.team_id<>tid and c.active),'[]'::jsonb),
 'rank',coalesce((select jsonb_agg(jsonb_build_object('name',name,'points',points) order by points desc,name) from fantasy_private.teams where league_id=lid),'[]'::jsonb),
 'lineup',(select to_jsonb(x)-'team_id' from fantasy_private.lineups x where team_id=tid and week=monday),
 'history',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc) from (select l.operation,l.amount,l.created_at,c.name as player from fantasy_private.ledger l left join fantasy_private.catalog c on c.id=l.player_id where l.team_id=tid order by l.created_at desc limit 60) x),'[]'::jsonb)
 );
end $function$
;

CREATE OR REPLACE FUNCTION fantasy_private.process_market(lid uuid, today date)
 RETURNS void
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$

declare b record; t record; vacant integer; club_count integer; amount_paid integer;
begin
 -- Caller serializes all operations through the league row.
 perform fantasy_private.sync_catalog();
 for b in select * from fantasy_private.bids where league_id=lid and day<today and status='pending' order by day,player_id,amount desc,placed_at,team_id loop
  select * into t from fantasy_private.teams where id=b.team_id;
  select s into vacant from generate_series(1,6) s where not exists(select 1 from fantasy_private.roster r where r.team_id=t.id and r.slot=s) order by s limit 1;
  select count(*) into club_count from fantasy_private.roster r join fantasy_private.catalog c on c.id=r.player_id where r.team_id=t.id and c.club_id=(select club_id from fantasy_private.catalog where id=b.player_id);
  if vacant is not null and club_count<2 and t.cash>=b.amount and exists(select 1 from fantasy_private.catalog where id=b.player_id and active) and not exists(select 1 from fantasy_private.roster where league_id=lid and player_id=b.player_id) then
   insert into fantasy_private.roster(league_id,team_id,player_id,slot,bought_for,protected_until) values(lid,t.id,b.player_id,vacant,b.amount,now()+interval '24 hours');
   update fantasy_private.teams set cash=cash-b.amount where id=t.id;
   update fantasy_private.bids set status='won' where league_id=lid and day=b.day and player_id=b.player_id and team_id=t.id;
   insert into fantasy_private.ledger(league_id,team_id,player_id,operation,amount) values(lid,t.id,b.player_id,'subasta',-b.amount);
  else
   update fantasy_private.bids set status='lost' where league_id=lid and day=b.day and player_id=b.player_id and team_id=t.id;
  end if;
 end loop;
 insert into fantasy_private.market(league_id,day,player_id,minimum)
 select lid,today,c.id,c.value_units
 from (
  select c.id,c.value_units
  from fantasy_private.catalog c
  where c.active
   and not exists(select 1 from fantasy_private.roster r where r.league_id=lid and r.player_id=c.id)
   and (
    exists(select 1 from fantasy_private.bids pending_bid where pending_bid.league_id=lid and pending_bid.day=today and pending_bid.player_id=c.id and pending_bid.status='pending')
    or not exists(select 1 from fantasy_private.market prev where prev.league_id=lid and prev.day=today-1 and prev.player_id=c.id)
   )
  order by exists(select 1 from fantasy_private.bids pending_bid where pending_bid.league_id=lid and pending_bid.day=today and pending_bid.player_id=c.id and pending_bid.status='pending') desc,
           md5(c.id::text||today::text)
  limit greatest(8,(select count(distinct pending_bid.player_id) from fantasy_private.bids pending_bid where pending_bid.league_id=lid and pending_bid.day=today and pending_bid.status='pending'))
 ) c
 on conflict (league_id,day,player_id) do nothing;
end $function$;

select fantasy_private.sync_catalog();
UPDATE fantasy_private.market m SET minimum=c.value_units
FROM fantasy_private.catalog c
WHERE c.id=m.player_id AND m.day=(now() at time zone 'Europe/Madrid')::date;
UPDATE fantasy_private.roster r SET clause_units=round(c.value_units*1.5)::integer
FROM fantasy_private.catalog c
WHERE c.id=r.player_id
AND EXISTS (SELECT 1 FROM fantasy_private.ledger l WHERE l.team_id=r.team_id AND l.player_id IS NULL AND l.operation IN ('plantilla inicial gratuita','plantilla inicial','ajuste plantilla gratuita'))
AND NOT EXISTS (SELECT 1 FROM fantasy_private.ledger l WHERE l.team_id=r.team_id AND l.player_id=r.player_id AND l.operation='subida de cláusula');

insert into fantasy_private.market(league_id,day,player_id,minimum)
select l.id,(now() at time zone 'Europe/Madrid')::date,c.id,c.value_units
from fantasy_private.leagues l
cross join lateral (
 select c.id,c.value_units
 from fantasy_private.catalog c
 where c.active
  and not exists(select 1 from fantasy_private.roster r where r.league_id=l.id and r.player_id=c.id)
  and (exists(select 1 from fantasy_private.bids b where b.league_id=l.id and b.day=(now() at time zone 'Europe/Madrid')::date and b.player_id=c.id and b.status='pending')
   or not exists(select 1 from fantasy_private.market prev where prev.league_id=l.id and prev.day=(now() at time zone 'Europe/Madrid')::date-1 and prev.player_id=c.id))
 order by exists(select 1 from fantasy_private.bids b where b.league_id=l.id and b.day=(now() at time zone 'Europe/Madrid')::date and b.player_id=c.id and b.status='pending') desc,
          md5(c.id::text||(now() at time zone 'Europe/Madrid')::date::text)
 limit greatest(8,(select count(distinct b.player_id) from fantasy_private.bids b where b.league_id=l.id and b.day=(now() at time zone 'Europe/Madrid')::date and b.status='pending'))
) c
on conflict (league_id,day,player_id) do nothing;
