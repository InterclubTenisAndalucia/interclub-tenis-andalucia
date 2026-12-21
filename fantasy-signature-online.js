'use strict';
const API='https://jvqgvdwbbqfoxmhxubkz.supabase.co';
const SESSION='interclub-official-account-v2';
const STAFF_SESSION='sb-jvqgvdwbbqfoxmhxubkz-auth-token';
let db=null,authClient=null;
const app=document.querySelector('#online-app'),status=document.querySelector('#online-status'),dialog=document.querySelector('#online-dialog');
let session=null, leagues=[], state=null, current=null, tab='team', busy=false, order=[], captain='', vice='', clockOffset=0, lastDay='';
const money=v=>(Number(v)/1000).toLocaleString('es-ES',{minimumFractionDigits:2,maximumFractionDigits:3})+' M €';
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function imageURL(v){try{if(!v)return '';const u=new URL(v,location.href);return u.protocol==='https:'?esc(u.href):''}catch{return ''}}
function msg(v,error=false){status.textContent=v;status.classList.toggle('error',error);const m=dialog.querySelector('[data-dialog-status]');if(m&&dialog.open){m.textContent=v;m.classList.toggle('error',error)}}

function resetView(){resetSocial();session=null;authClient=null;state=null;current=null;leagues=[];catalog=[];catalogLeague=null;favorites.clear();order=[];captain='';vice='';clockOffset=0;lastDay='';lastRoster=null;stockQuery='';stockSort='value';stockLimit=24;marketQuery='';tab='team';if(dialog.open)dialog.close();paint()}
async function rpc(action,payload={}){
 if(!authClient||!session)throw Error('Inicia sesión en la aplicación oficial.');
 const owner=session,client=authClient;
 const {data,error}=await client.rpc('fantasy_beta',{action,payload});
 if(session!==owner||authClient!==client)throw Error('La sesión ha cambiado. Vuelve a abrir tu liga.');
 if(error){if(error.code==='PGRST301'||error.code==='PGRST303'||error.code==='42501'){resetView();throw Error('Tu sesión ha caducado o no tiene acceso. Vuelve al Interclub.')}throw Error(error.message||'No se pudo completar la operación.')}
 return data;
}
async function connectOfficial(){
 const cfg=window.INTERCLUB_SUPABASE_CONFIG;
 if(cfg?.url!==API||!cfg?.publishableKey)throw Error('No se pudo comprobar la configuración oficial.');
 const {createClient}=await import('https://esm.sh/@supabase/supabase-js@2.49.4');
 db=createClient(cfg.url,cfg.publishableKey,{auth:{storageKey:SESSION,detectSessionInUrl:false}});
 let active=db;let {data:{session:local},error}=await active.auth.getSession();
 if(error)throw error;
 if(!local){
  let hasStaff=false;try{hasStaff=!!localStorage.getItem(STAFF_SESSION)}catch{}
  if(hasStaff){active=createClient(cfg.url,cfg.publishableKey,{auth:{storageKey:STAFF_SESSION,detectSessionInUrl:false}});const result=await active.auth.getSession();local=result.data.session;if(result.error)throw result.error}
 }
 if(!local){resetView();return}
 const verified=await active.auth.getUser();if(verified.error||!verified.data.user?.email_confirmed_at){resetView();msg('Necesitas una cuenta oficial con correo confirmado.',true);return}
 authClient=active;session={id:verified.data.user.id};
 active.auth.onAuthStateChange((event,next)=>{if(event==='SIGNED_OUT'||!next||(next.user?.id&&next.user.id!==session?.id))resetView()});
 await loadLobby();
}
function setState(data){state=data;favorites=new Set(data.favorites||[]);clockOffset=Date.parse(data.server_now)-Date.now();lastDay=data.market_day;const available=data.roster.map(p=>p.id);order=(data.lineup?.players||available).filter(id=>available.includes(id));for(const id of available)if(!order.includes(id))order.push(id);captain=data.lineup?.captain||order[0]||'';vice=data.lineup?.vice||order[1]||'';repairRoles()}
function repairRoles(){const starters=order.slice(0,4);if(!starters.includes(captain))captain=starters[0]||'';if(!starters.includes(vice)||vice===captain)vice=starters.find(id=>id!==captain)||''}
function button(label,act,extra='',cls='secondary',disabled=false){return '<button type="button" class="'+cls+'" data-action="'+act+'" '+extra+(disabled?' disabled':'')+'>'+label+'</button>'}

let catalog=[],catalogLeague=null,stockQuery='',stockSort='value',stockLimit=24,marketQuery='',marketLimit=24,favorites=new Set(),lastRoster=null;
function portrait(p){const photo=imageURL(p.photo),crest=imageURL(p.crest);return '<div class="portrait">'+(photo?'<img src="'+photo+'" alt="" loading="lazy" decoding="async"><span hidden>Sin foto</span>':'<span>Sin foto</span>')+(crest?'<img class="crest" src="'+crest+'" alt="Escudo de '+esc(p.club)+'" loading="lazy" decoding="async">':'')+'</div>'}
function photo(p,role){const src=imageURL(p.photo),crest=imageURL(p.crest);return '<div class="pro-gallery-card">'+(src?'<img class="pro-gallery-photo" src="'+src+'" alt="" decoding="async">':'')+'<span class="pro-gallery-label">'+esc(role)+'</span><div class="pro-gallery-info">'+(crest?'<img class="pro-gallery-crest" src="'+crest+'" alt="Escudo de '+esc(p.club)+'">':'')+'<strong>'+esc(p.name)+'</strong><small>'+esc(p.club)+'</small><b class="pro-gallery-price">'+money(p.value_units)+'</b></div></div>'}
function player(p,mode,i){const role=mode==='market'?'MERCADO':p.id===captain?'CAPITÁN':p.id===vice?'VICECAPITÁN':i<4?'TITULAR':'RESERVA',src=imageURL(p.photo),crest=imageURL(p.crest),initials=p.name.trim().split(/\s+/).slice(0,2).map(x=>x[0]||'').join('').toUpperCase();return '<button type="button" class="athlete player-card photo-card-pro '+(p.id===captain?'is-captain':p.id===vice?'is-vice':'')+'" data-action="profile" data-id="'+esc(p.id)+'" aria-label="Ficha de '+esc(p.name)+'"><div class="pro-portrait"><span class="pro-fallback" '+(src?'hidden':'')+'>'+esc(initials)+'</span>'+(src?'<img src="'+src+'" alt="" loading="'+(i<2?'eager':'lazy')+'" decoding="async" draggable="false">':'')+'</div><div class="pro-top"><span class="pro-tagstack"><span class="pro-role">'+esc(role)+'</span></span><span class="pro-points"><b>—</b><small>PTS</small></span></div><div class="pro-bottom"><div class="pro-club">'+(crest?'<span class="pro-crest"><img src="'+crest+'" alt="" loading="lazy" decoding="async"></span>':'')+'<span class="pro-club-name">'+esc(p.club)+'</span></div><strong class="pro-name">'+esc(p.name)+'</strong><div class="pro-footer"><b class="pro-value">'+(p.value_units/1000).toFixed(2)+' <small>M €</small></b><span class="rate-tag flat">—</span></div></div></button>'}
function marketCard(p,featured){return '<article class="pro-market-card market-card '+(featured?'featured':'')+'" data-market-search="'+esc((p.name+' '+p.club).toLowerCase())+'"><div class="market-card-photo">'+portrait(p)+(featured?'<span class="market-featured">DESTACADO</span>':'')+'</div><div class="market-card-body"><strong>'+esc(p.name)+'</strong><small>'+esc(p.club)+'</small><div class="market-card-value"><b>'+money(p.minimum)+'</b><span class="rate-tag flat">—</span></div>'+button(p.my_bid?'Editar puja':'Pujar','bid','data-id="'+esc(p.id)+'"','primary',state.locked)+(p.my_bid?button('Cancelar puja','cancel','data-id="'+esc(p.id)+'"','alt',state.locked):'')+button('Ficha','profile','data-id="'+esc(p.id)+'"','alt')+'</div></article>'}
function findPlayer(id){return state?.roster.find(p=>p.id===id)||state?.market.find(p=>p.id===id)||(state?.rivals||[]).find(p=>p.id===id)||catalog.find(p=>p.id===id)}

function protection(p){return p.protected_until&&Date.parse(p.protected_until)>Date.now()+clockOffset?'Protegido · '+Math.ceil((Date.parse(p.protected_until)-Date.now()-clockOffset)/3600000)+' h':'Disponible'}
function clauseButtons(p,owned){if(!p.clause_units)return '';return owned?button('Subir cláusula','raise-clause','data-id="'+esc(p.id)+'"','alt',state.clause_locked):button('Pagar cláusula','buy-clause','data-id="'+esc(p.id)+'"','primary',state.clause_locked||protection(p)!=='Disponible'||order.length>=6)}
function profile(id){const p=findPlayer(id);if(!p)return;const i=order.indexOf(id),owned=i>=0,onMarket=state.market.some(x=>x.id===id);modal('Ficha del tenista',photo(p,'FANTASY · XV')+'<div class="profile-metrics"><div><small>VALOR</small><b>'+money(p.value_units)+'</b></div><div><small>CLÁUSULA</small><b>'+(p.clause_units?money(p.clause_units):'—')+'</b><span>'+esc(p.clause_units?protection(p):'Sin propietario')+'</span></div><div><small>PUNTOS</small><b>—</b><span>Sin actas</span></div></div><p class="muted">Valor inicial del juego. Aún no hay historial semanal de cotizaciones.</p><div class="ult-actions">'+(owned?button('Subir posición','move','data-id="'+esc(id)+'" data-delta="-1"','alt',state.locked||i===0)+button('Bajar posición','move','data-id="'+esc(id)+'" data-delta="1"','alt',state.locked||i===order.length-1)+button('Gestionar venta','sell','data-id="'+esc(id)+'"','alt',state.locked):onMarket?button('Pujar','bid','data-id="'+esc(id)+'"','primary',state.locked):'')+clauseButtons(p,owned)+button(favorites.has(id)?'Quitar favorito':'Añadir favorito','favorite','data-id="'+esc(id)+'"','alt')+'</div>')}

function stockRows(){let q=stockQuery.trim().toLowerCase();let rows=catalog.filter(p=>(p.name+' '+p.club).toLowerCase().includes(q)&&(stockSort!=='favorites'||favorites.has(p.id)));rows.sort((a,b)=>stockSort==='name'?a.name.localeCompare(b.name,'es'):stockSort==='low'?a.value_units-b.value_units:b.value_units-a.value_units||a.name.localeCompare(b.name,'es'));return {rows,html:rows.slice(0,stockLimit).map(p=>'<button class="stock-row" data-action="profile" data-id="'+esc(p.id)+'"><span class="stock-person">'+portrait(p)+'<span><b>'+esc(p.name)+'</b><small>'+esc(p.club)+'</small></span></span><span class="stock-trend"><span class="no-history">Sin histórico</span></span><span class="stock-price"><b>'+money(p.value_units)+'</b><span class="rate-tag flat">—</span></span></button>').join('')}}
function renderStock(){const list=document.querySelector('#stock-list');if(!list)return;const r=stockRows();list.innerHTML=r.html||'<p class="muted">Sin coincidencias.</p>';document.querySelector('#ult-stock-count').textContent=Math.min(stockLimit,r.rows.length)+' de '+r.rows.length+' tenistas';document.querySelector('#ult-stock-more').hidden=stockLimit>=r.rows.length}
async function loadStock(){const id=current,owner=session;if(catalogLeague===id)return;const data=await rpc('catalog',{league_id:id});if(!session||session!==owner||current!==id)return;catalog=Array.isArray(data)?data:[];catalogLeague=id;if(tab==='stock')paint()}
function stockPage(){return '<section><div class="sectiontag">BOLSA DE VALORES · REAL</div><h2>Cotización de tenistas</h2><p class="muted">Catálogo oficial del juego. Las variaciones semanales se publicarán cuando estén integradas las actas validadas.</p><div class="stock-summary"><div><small>CATÁLOGO</small><b>'+catalog.length+'</b></div><div><small>SUBEN</small><b>—</b></div><div><small>BAJAN</small><b>—</b></div></div>'+(catalogLeague===current?'<div class="ult-stock-search"><label for="stock-q-ultimate">BUSCAR Y ORDENAR COTIZACIONES</label><input id="stock-q-ultimate" placeholder="Buscar tenista o club" value="'+esc(stockQuery)+'"><select id="stock-sort" aria-label="Ordenar cotizaciones">'+[['value','Mayor valor'],['low','Menor valor'],['name','Nombre'],['favorites','Favoritos']].map(([v,n])=>'<option value="'+v+'" '+(v===stockSort?'selected':'')+'>'+n+'</option>').join('')+'</select></div><p id="ult-stock-count" class="ult-stock-count" role="status"></p><div id="stock-list"></div>'+button('Mostrar más','stock-more','id="ult-stock-more"','alt'):'<p class="muted">Cargando catálogo del servidor…</p>'+button('Reintentar','stock-retry','','alt'))+'</section>'}
function powerArtwork(key){
const art={
intocable:'<path d="M80 24 118 39v31c0 25-16 45-38 55-22-10-38-30-38-55V39Z" fill="#eaf3d9" fill-opacity=".12" stroke="currentColor" stroke-width="2.5"/><path d="M80 35 108 46v24c0 19-11 34-28 44-17-10-28-25-28-44V46Z" stroke="currentColor" fill="none" stroke-width="1"/><path d="m64 74 11 11 23-26" stroke="currentColor" stroke-width="5" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="M31 49q-12 23 0 42M129 49q12 23 0 42" stroke="currentColor" fill="none" stroke-width="2"/>',
set:'<circle cx="80" cy="72" r="44" fill="#f3f6db" fill-opacity=".1" stroke="currentColor" stroke-width="2"/><circle cx="80" cy="72" r="36" fill="none" stroke="currentColor" stroke-width="1" stroke-dasharray="2 4"/><path d="M23 72h13m88 0h13M80 15v13m0 88v13" stroke="currentColor" stroke-width="1.5"/><text x="80" y="85" fill="currentColor" font-family="system-ui,sans-serif" font-size="36" font-weight="800" text-anchor="middle" letter-spacing="-2">6–0</text><path d="M58 103h44" stroke="currentColor" stroke-width="2"/>',
conquista:'<path d="M48 117V32M49 35q17-13 34-3t31-1v49q-16 10-31 0T49 83" fill="#f6f7e3" fill-opacity=".13" stroke="currentColor" stroke-width="2.5" stroke-linejoin="round"/><path d="M57 43q12-6 24 0t24 0M57 71q12-6 24 0t24 0" stroke="currentColor" fill="none" stroke-width="1.6"/><path d="m79 49 6 8 10 1-7 6 2 10-11-5-9 5 2-10-7-6 10-1z" fill="currentColor"/><path d="M35 118h43" stroke="currentColor" stroke-width="3" stroke-linecap="round"/>',
ladron:'<path d="M34 49h80l-14-14m14 14-14 14M126 95H46l14-14M46 95l14 14" stroke="currentColor" stroke-width="4" fill="none" stroke-linecap="round" stroke-linejoin="round"/><circle cx="80" cy="72" r="25" fill="#163a2e" stroke="currentColor" stroke-width="1.4"/><text x="80" y="79" fill="currentColor" font-family="system-ui,sans-serif" font-size="20" font-weight="800" text-anchor="middle">25%</text>'};
return '<svg class="power-art" viewBox="0 0 160 148" aria-hidden="true"><g fill="none" stroke="currentColor" opacity=".23"><path d="M80 3 98 18 123 15 130 40 153 52 146 74 153 96 130 108 123 133 98 130 80 145 62 130 37 133 30 108 7 96 14 74 7 52 30 40 37 15 62 18Z"/><circle cx="80" cy="74" r="60"/><path d="M80 5v12m0 114v12M8 74h13m118 0h13M30 26l12 12m76 72 12 12m0-96-12 12m-76 72-12 12"/></g><g>'+art[key]+'</g></svg>'}


function specialPage(){const cards=[['intocable','Intocable','48 horas de protección','01','DEFENSA'],['set','Set perfecto','+3 por cada 6–0','02','RENDIMIENTO'],['conquista','Conquista','+3 como visitante','03','COMPETICIÓN'],['ladron','El Ladrón','25% de puntos base · máx. 10','04','ESTRATEGIA']],used=state.cards||[];return '<section class="strategy-panel"><div class="strategy-heading"><div><div class="sectiontag">COLECCIÓN FANTASY</div><h2>Mis cartas especiales</h2></div><span class="collection-count">'+(used.includes('intocable')?'INTOCABLE UTILIZADA':'INTOCABLE DISPONIBLE')+'</span></div><p class="strategy-intro">La protección Intocable está activa. Las tres cartas de puntuación se habilitarán con las actas oficiales.</p><div class="power-grid">'+cards.map(([k,n,desc,no,cat])=>'<article class="power-card power-'+k+(used.includes(k)?' is-used':'')+'"><div class="power-visual"><div class="power-header"><span>F / '+no+'</span><span class="power-state">'+(used.includes(k)?'UTILIZADA':k==='intocable'?'DISPONIBLE':'PENDIENTE')+'</span></div>'+powerArtwork(k)+'<span class="power-category">'+cat+'</span></div><div class="power-body"><strong>'+n+'</strong><p>'+desc+'</p>'+(k==='intocable'?button(used.includes(k)?'Utilizada':'Activar carta','intocable','','primary',used.includes(k)||!order.length):'<button disabled>Próximamente</button>')+'</div></article>').join('')+'</div><button class="daily-reward" type="button" data-action="reward" '+(state.reward_claimed?'disabled':'')+'><span><b>Recompensa diaria</b><small>50.000 € virtuales</small></span><strong>'+(state.reward_claimed?'Recibida':'Recoger')+'</strong></button></section>'}
function clausesPage(){const row=(p,owned)=>'<div class="ult-row"><div class="ult-person">'+portrait(p)+'<div><b>'+esc(p.name)+'</b><small>'+esc(owned?p.club:p.team_name)+'</small><small>'+esc(protection(p))+'</small><b>'+money(p.clause_units)+'</b></div></div>'+clauseButtons(p,owned)+'</div>';return '<section><div class="sectiontag">ESTRATEGIA · CLÁUSULAS</div><h2>Protege tu plantilla</h2><p class="muted">'+(state.clause_locked?'Cláusulas cerradas hasta el lunes.':'Cláusulas abiertas hasta el jueves a las 23:59. Subirlas cuesta el 50% del incremento.')+'</p><div class="ult-panel"><h3>Mis tenistas</h3>'+state.roster.map(p=>row(p,true)).join('')+'</div><div class="ult-panel"><h3>Plantillas rivales</h3><p class="muted">El clausulazo necesita una plaza libre y saldo disponible.</p>'+((state.rivals||[]).map(p=>row(p,false)).join('')||'<p class="muted">Invita a más equipos para abrir el mercado entre rivales.</p>')+'</div></section>'+specialPage()}

function authPage(){return '<section class="hero panel"><span class="kicker">EL JUEGO DE LOS PUEBLOS · FANTASY</span><h2>Tu equipo. Tu pueblo. Tu liga.</h2><p>Una sola cuenta para toda la competición. Accede con tu cuenta oficial del Interclub y crea tu equipo.</p><div class="metrics"><div><b>TODOS</b><small>Jugadores en la base de datos</small></div><div><b>50 M €</b><small>Presupuesto virtual</small></div><div><b>6</b><small>Jugadores iniciales</small></div></div></section><section class="panel"><h3>Acceso con tu cuenta oficial</h3><div class="notice">No necesitas crear otra cuenta. Entra o regístrate en la aplicación oficial, confirma tu correo y vuelve a Fantasy desde el menú.</div><a class="official-login" href="index.html">Entrar o registrarme en Interclub</a><p class="muted">Las puntuaciones y las cartas deportivas se habilitarán cuando se valide su integración con las actas oficiales.</p></section>'}
function lobby(){return '<section class="hero panel"><span class="kicker">CENTRO DE LIGAS · ONLINE</span><h2>Comienza tu temporada</h2><p>Elige tu liga o crea una competición para hasta doce equipos.</p><div class="actions">'+button('Volver al Interclub','return-official')+'</div></section>'+(leagues.length?'<section class="panel"><h3>Mis ligas</h3><div class="list">'+leagues.map(l=>'<div class="entry"><div><b>'+esc(l.name)+'</b><small>'+esc(l.team)+'</small></div>'+button('Entrar','open','data-id="'+esc(l.id)+'"')+'</div>').join('')+'</div></section>':'')+'<div class="split"><section class="panel"><h3>Crear liga privada</h3><form id="create-form" class="form"><label>Nombre de liga<input name="name" maxlength="60" required placeholder="Amigos del Interclub"></label><label>Nombre de tu equipo<input name="team" maxlength="60" required></label><button>Crear liga</button></form></section><section class="panel"><h3>Unirme a una liga</h3><form id="join-form" class="form"><label>Código de invitación<input name="invite" maxlength="12" required autocomplete="off"></label><label>Nombre de tu equipo<input name="team" maxlength="60" required></label><button>Unirme</button></form></section></div>'}
function roles(){const options=order.slice(0,4).map(id=>{const p=state.roster.find(x=>x.id===id);return p});return '<section class="panel"><h3>Capitanía y alineación</h3><p class="muted">Cuatro titulares y dos suplentes. Elige capitán y vicecapitán entre los cuatro titulares y guarda para conservarlos.</p><form id="lineup-form" class="form"><label>Capitán<select name="captain" '+(state.locked?'disabled':'')+'>'+options.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===captain?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label><label>Vicecapitán<select name="vice" '+(state.locked?'disabled':'')+'>'+options.map(p=>'<option value="'+esc(p.id)+'" '+(p.id===vice?'selected':'')+'>'+esc(p.name)+'</option>').join('')+'</select></label><button '+(state.locked||order.length!==6?'disabled':'')+'>Guardar capitán y alineación</button></form></section>'}

function teamPage(){const p=order.map(id=>state.roster.find(x=>x.id===id)).filter(Boolean);return '<section class="signature-check"><span class="signature-badge">PREPARACIÓN DE JORNADA</span><h3>'+(p.length===6?'Plantilla completa · 6/6':'Te faltan '+(6-p.length)+' tenistas')+'</h3><p>Revisa tus cuatro titulares, capitán y vicecapitán.</p></section><section class="teamboard"><div class="matchhead"><div><small>ALINEACIÓN · ONLINE</small><h2>Mi alineación</h2></div><div class="totalpts">'+esc(state.team.points)+'<small> PTS</small></div></div><div class="quick">'+button('Ir al mercado','tab','data-tab="market"','primary')+button('Ver liga','tab','data-tab="rank"','alt')+'</div><div class="summarystrip"><div><b>'+p.length+'/6</b>Plantilla</div><div><b>'+money(p.reduce((a,x)=>a+x.value_units,0))+'</b>Valor</div><div><b>'+esc(state.team.points)+'</b>Puntos</div></div><div class="courtwrap"><div class="courtlabel"><span>ALINEACIÓN TITULAR</span><span>'+Math.min(p.length,4)+' titulares</span></div><div class="court grid">'+p.slice(0,4).map((x,i)=>player(x,'team',i)).join('')+'</div><h2 class="benchhead">Banquillo <small>'+Math.max(0,p.length-4)+' SUPLENTES</small></h2><div class="grid">'+p.slice(4).map((x,i)=>player(x,'team',i+4)).join('')+'</div></div><details class="roster-management"><summary>Gestionar ventas y plantilla</summary>'+p.map((x,i)=>'<div class="line"><span>'+esc(x.name)+'</span>'+button('↑','move','data-id="'+esc(x.id)+'" data-delta="-1" aria-label="Subir '+esc(x.name)+'"','alt',state.locked||i===0)+button('↓','move','data-id="'+esc(x.id)+'" data-delta="1" aria-label="Bajar '+esc(x.name)+'"','alt',state.locked||i===p.length-1)+button('Vender','sell','data-id="'+esc(x.id)+'"','alt',state.locked)+'</div>').join('')+'</details></section>'+roles()+specialPage()}
function marketPage(){const pending=state.market.filter(p=>p.my_bid).reduce((a,p)=>a+p.my_bid,0);return '<section><div class="sectiontag">MERCADO · CATÁLOGO COMPLETO</div><div class="market-showcase"><div><small>TODOS LOS TENISTAS</small><h2>Refuerza tu equipo.</h2><p>'+state.market.length+' tenistas disponibles</p></div><svg viewBox="0 0 100 100" aria-hidden="true"><circle cx="50" cy="50" r="36" fill="none" stroke="currentColor" stroke-width="2"/><path d="M25 25Q65 50 25 75M75 25Q35 50 75 75" stroke="currentColor" stroke-width="2" fill="none"/></svg></div><div class="summarystrip"><div><b>'+money(state.team.cash)+'</b>Saldo</div><div><b>'+money(pending)+'</b>Reservado</div><div><b>'+money(state.team.cash-pending)+'</b>Libre</div></div><p class="muted">'+(state.locked?'Mercado bloqueado por la jornada.':'Pujas secretas adjudicadas desde medianoche · Hora de Madrid')+'</p><div class="ult-mkt-top"><small>CIERRE DE SUBASTA</small><b id="market-clock">--:--:--</b></div><input id="marketsearch" aria-label="Buscar tenista o club" placeholder="Buscar tenista o club" value="'+esc(marketQuery)+'"><p id="market-count" role="status"></p><div class="marketlist market-card-grid" id="marketlist"></div><div id="market-more"></div></section>'}


function rankPage(){const ranks=state.rank;return '<section><div class="sectiontag">LIGA PRIVADA · REAL</div><h2>'+esc(state.league.name)+'</h2><div class="league-arena"><div class="league-overline">CLASIFICACIÓN GENERAL</div><div class="league-podium">'+ranks.slice(0,3).map((p,i)=>'<div class="podium-place podium-'+(i+1)+'"><span class="podium-medal">'+(i+1)+'</span><span class="podium-emblem">'+esc(p.name.charAt(0).toUpperCase())+'</span><strong>'+esc(p.name)+'</strong><b>'+esc(p.points)+' <small>PTS</small></b><span class="podium-block">'+(i+1)+'</span></div>').join('')+'</div></div><div class="league-table"><div class="league-table-head"><span>POS / EQUIPO</span><span>PUNTOS</span></div>'+ranks.map((p,i)=>'<div class="league-row'+(p.name===state.team.name?' own-team':'')+'"><span class="league-rank">'+(i+1)+'</span><div><b>'+esc(p.name)+'</b></div><strong>'+esc(p.points)+'</strong></div>').join('')+'</div><div class="notice">Sin actas oficiales validadas. No se generan resultados ficticios.</div><div class="entry"><div><small>Código de invitación</small><b class="invite">'+esc(state.league.invite)+'</b></div>'+button('Copiar','copy')+'</div></section>'}

'use strict';
// In-memory only. Private data is discarded on logout and league changes.
let socialSection='activity', socialScope='global', socialItems=[], socialNext=null;
let socialThrough='0', socialUnread=0, socialLoaded=false, socialLoading=false;
let socialError='', socialDraft='', socialEpoch=0, socialLastCount=0;
function resetSocial(){
 socialEpoch++; socialItems=[]; socialNext=null; socialThrough='0'; socialUnread=0;
 socialLoaded=false; socialLoading=false; socialError=''; socialDraft=''; socialLastCount=0;
}
async function socialRpc(action,payload={}){
 if(!session||!authClient)throw Error('Inicia sesión en Interclub.');
 const owner=session, client=authClient, league=current;
 const {data,error}=await client.rpc('fantasy_social',{action,payload});
 if(session!==owner||authClient!==client||current!==league)throw Error('La sesión o la liga ha cambiado.');
 if(error)throw Error(error.message||'No se pudo conectar. Inténtalo de nuevo.');
 return data;
}
function socialBadge(){return socialUnread?' <span class="social-badge">'+(socialUnread>=100?'99+':socialUnread)+'</span>':''}
function updateSocialBadge(){
 document.querySelectorAll('[data-notification-shortcut]').forEach(b=>{b.innerHTML='Avisos'+socialBadge();b.setAttribute('aria-label','Notificaciones: '+socialUnread+' pendientes')});
}
async function refreshSocialCount(){
 if(!session||!state||socialLoading||document.hidden)return;
 const epoch=socialEpoch; socialLastCount=Date.now();
 try{const data=await socialRpc('notification_count');if(epoch!==socialEpoch)return;socialUnread=data.unread||0;updateSocialBadge()}catch{/* An explicit refresh in the panel reports connection errors. */}
}
function socialTime(value){return esc(new Date(value).toLocaleString('es-ES',{timeZone:'Europe/Madrid',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'}))}
const operationLabels={'subasta':'Fichaje por subasta','venta':'Venta al mercado','compra por cláusula':'Clausulazo realizado','venta por cláusula':'Jugador fichado por un rival','subida de cláusula':'Cláusula aumentada','carta Intocable':'Protección Intocable','plantilla inicial':'Equipo creado','plantilla inicial gratuita':'Equipo creado','recompensa diaria':'Recompensa diaria','ajuste plantilla gratuita':'Saldo inicial corregido'};
function socialRows(){
 if(!socialItems.length)return '<p class="social-empty">'+(socialLoading?'Cargando…':socialSection==='chat'?'Todavía no hay mensajes. Abre la conversación.':socialSection==='notifications'?'Todavía no tienes notificaciones.':'Todavía no hay movimientos en este filtro.')+'</p>';
 return socialItems.map(x=>socialSection==='chat'?'<article class="social-message"><div class="social-byline"><b>'+esc(x.author)+'</b><time>'+socialTime(x.created_at)+'</time></div><p class="social-body">'+esc(x.body)+'</p>'+(x.can_delete&&!x.deleted?button('Eliminar','social-delete','data-id="'+esc(x.id)+'"','alt'):'')+'</article>':'<article class="social-event'+(x.unread?' is-unread':'')+'"><div class="social-event-icon" aria-hidden="true">'+(x.amount<0?'↗':x.amount>0?'↙':'•')+'</div><div class="social-event-copy"><b>'+esc(x.author)+'</b><p>'+esc(operationLabels[x.operation]||x.operation)+(x.player?' · <strong>'+esc(x.player)+'</strong>':'')+'</p><time>'+socialTime(x.created_at)+'</time>'+(x.unread?'<small class="social-new">Sin leer</small>':'')+'</div><strong class="social-amount">'+(x.amount?money(Math.abs(x.amount)):'—')+'</strong></article>').join('');
}
function historyPage(){
 return '<section class="panel social-panel"><span class="kicker">LA COMUNIDAD DEL INTERCLUB</span><h2>Se vive entre todos.</h2><p class="muted">Fichajes, conversación y toda la actualidad del Fantasy.</p><div class="social-tabs" role="group" aria-label="Comunidad">'+[['activity','Actividad'],['chat','Chat global'],['notifications','Mis avisos']].map(([id,label])=>button(label,'social-section','data-section="'+id+'" aria-pressed="'+(socialSection===id)+'"',socialSection===id?'primary':'alt')).join('')+'</div>'+(socialSection==='activity'?'<div class="social-filters" role="group" aria-label="Filtrar actividad">'+[['global','Todo el Fantasy'],['league','Mi liga'],['mine','Mis movimientos']].map(([id,label])=>button(label,'social-scope','data-scope="'+id+'" aria-pressed="'+(socialScope===id)+'"',socialScope===id?'primary':'alt')).join('')+'<p class="muted">Operaciones confirmadas. Las pujas abiertas son secretas.</p>':socialSection==='chat'?'<p class="muted">Sala compartida por todos los participantes. Publicas como <b>'+esc(state.team.name)+'</b>.</p><form id="social-chat-form"><label for="social-message">Tu mensaje</label><textarea id="social-message" name="body" maxlength="500" rows="3" required placeholder="Comenta la jugada…">'+esc(socialDraft)+'</textarea><div class="social-compose-footer"><small>Máximo 500 caracteres · Respeta a los demás</small><button type="submit">Enviar</button></div></form>':'<p class="muted">Movimientos de tus equipos en todas tus ligas. Los avisos se actualizan mientras tienes el Fantasy abierto.</p><div class="social-tools">'+button('Marcar como leídos','social-read','','alt',!socialUnread||!socialLoaded)+'</div>')+'<div class="social-tools">'+button('Actualizar','social-refresh','','alt')+'<small>Más recientes primero</small></div><p id="social-status" role="status" aria-live="polite"></p><div id="social-list" aria-busy="'+socialLoading+'">'+socialRows()+'</div><div id="social-more">'+(socialNext?button('Cargar anteriores','social-more','','alt'):'')+'</div></section>';
}
function renderSocial(){
 if(tab!=='history')return;
 // Keep the composer and keyboard intact while refreshing messages.
 const list=document.querySelector('#social-list');if(!list)return;
 list.innerHTML=socialRows();list.setAttribute('aria-busy',String(socialLoading));
 const statusEl=document.querySelector('#social-status');statusEl.textContent=socialError||(socialLoading?'Actualizando…':'');
 statusEl.classList.toggle('error',!!socialError);
 document.querySelector('#social-more').innerHTML=socialNext?button('Cargar anteriores','social-more','','alt',socialLoading):'';
 const read=document.querySelector('[data-action="social-read"]');if(read)read.disabled=!socialUnread||!socialLoaded;
 updateSocialBadge();
}
async function loadSocial(more=false,quiet=false){
 if(socialLoading||!state||tab!=='history')return;
 const epoch=socialEpoch,section=socialSection,scope=socialScope;
 socialLoading=true;socialError='';if(!quiet)renderSocial();
 try{
  const data=await socialRpc(section==='activity'?'activity':section==='chat'?'chat':'notifications',{
   league_id:current,scope,before:more?socialNext:null
  });
  if(epoch!==socialEpoch||section!==socialSection||scope!==socialScope)return;
  const items=Array.isArray(data.items)?data.items:[];
  socialItems=more?[...socialItems,...items.filter(x=>!socialItems.some(y=>y.id===x.id))]:items;
  socialNext=data.next;socialLoaded=true;
  if(section==='notifications'){socialUnread=data.unread||0;if(!more)socialThrough=data.through||'0'}
 }catch(e){if(epoch===socialEpoch)socialError=e.message}
 finally{if(epoch===socialEpoch){socialLoading=false;renderSocial()}}
}
function openSocial(section){
 socialEpoch++;socialLoading=false;socialSection=section;socialItems=[];socialNext=null;socialLoaded=false;socialError='';
 tab='history';paint();void loadSocial();
}
document.addEventListener('input',e=>{if(e.target.id==='social-message')socialDraft=e.target.value});
document.addEventListener('submit',e=>{
 if(e.target.id!=='social-chat-form')return;
 e.preventDefault();e.stopImmediatePropagation();
 const body=socialDraft.trim();if(!body){msg('Escribe un mensaje.',true);return}
 run(async()=>{
  const epoch=socialEpoch;
  await socialRpc('chat_send',{league_id:current,body});
  if(epoch!==socialEpoch)return;
  socialDraft='';const input=document.querySelector('#social-message');if(input)input.value='';
  socialEpoch++;socialLoading=false;await loadSocial();msg('Mensaje enviado.');
 });
},true);
document.addEventListener('click',e=>{
 const b=e.target.closest('button[data-action^="social-"]');if(!b)return;
 e.stopImmediatePropagation();if(b.disabled||busy)return;
 const a=b.dataset.action;
 if(a==='social-section'){openSocial(b.dataset.section);return}
 if(a==='social-scope'){socialScope=b.dataset.scope;openSocial('activity');return}
 if(a==='social-refresh'){void loadSocial();return}
 if(a==='social-more'){void loadSocial(true);return}
 if(a==='social-delete'){
  modal('Eliminar mensaje','<p>El mensaje dejará de mostrarse en el chat global.</p>'+button('Eliminar mensaje','social-confirm-delete','data-id="'+esc(b.dataset.id)+'"','danger'));return;
 }
 run(async()=>{
  if(a==='social-confirm-delete'){await socialRpc('chat_delete',{id:b.dataset.id});dialog.close();socialEpoch++;socialLoading=false;await loadSocial();msg('Mensaje eliminado.')}
  if(a==='social-read'){
   const data=await socialRpc('notifications_read',{through:socialThrough});
   socialUnread=data.unread||0;await loadSocial();updateSocialBadge();
  }
 });
},true);
setInterval(()=>{
 if(document.hidden||!session||!state||busy||dialog.open)return;
 if(Date.now()-socialLastCount>=60000)void refreshSocialCount();
 // Do not discard older pages while the reader is browsing them.
 if(tab==='history'&&socialItems.length<=40)void loadSocial(false,true);
},15000);

const navTabs=[['team','Equipo','<path d="M4 20v-3a4 4 0 0 1 4-4h8a4 4 0 0 1 4 4v3"/><circle cx="12" cy="7" r="4"/>'],['market','Mercado','<path d="M3 7h17l-4-4M21 17H4l4 4"/>'],['clauses','Cláusulas','<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>'],['stock','Bolsa','<path d="M3 3v18h18M6 15l5-5 4 3 6-7M16 6h5v5"/>'],['rank','Liga','<path d="M8 21h8M12 17v4M7 3h10v7a5 5 0 0 1-10 0zM7 5H3v3a4 4 0 0 0 4 4M17 5h4v3a4 4 0 0 1-4 4"/>'],['history','Actividad','<path d="M5 5h14M5 12h14M5 19h14"/>']];
function paint(){if(!session){app.innerHTML=authPage();return}if(!state){app.innerHTML=lobby();return}app.innerHTML='<section class="fantasy-dashboard"><div class="clubdash"><div class="emblem">'+esc(state.team.name.slice(0,1).toUpperCase())+'</div><div class="dashname"><small>'+esc(state.league.name)+'</small><h2>'+esc(state.team.name)+'</h2></div><div class="dashmoney"><small>SALDO</small><div class="money">'+money(state.team.cash)+'</div></div></div><div class="dashmeta"><span>ONLINE · '+(state.locked?'BLOQUEADO':'ABIERTO')+'</span><b>CÓDIGO '+esc(state.league.invite)+'</b></div><div class="ult-actions">'+button('Mis ligas','lobby','','alt')+button('Actualizar','refresh','','alt')+button('Chat global','social-section','data-section="chat"','alt')+button('Avisos'+socialBadge(),'social-section','data-section="notifications" data-notification-shortcut','alt')+'</div></section><nav aria-label="Secciones Fantasy">'+navTabs.map(([id,label,art])=>'<button type="button" data-action="tab" data-tab="'+id+'" class="'+(tab===id?'':'alt')+'" '+(tab===id?'aria-current="page"':'')+'><span><svg viewBox="0 0 24 24" aria-hidden="true">'+art+'</svg></span>'+label+'</button>').join('')+'</nav><div id="view">'+(tab==='team'?teamPage():tab==='market'?marketPage():tab==='clauses'?clausesPage():tab==='stock'?stockPage():tab==='rank'?rankPage():historyPage())+'</div>';updateClock();if(tab==='stock')renderStock();if(tab==='market')filterMarket()}
function filterMarket(){
 const list=document.querySelector('#marketlist');if(!list||!state)return;
 const q=marketQuery.trim().toLocaleLowerCase('es');
 const rows=state.market.filter(p=>(p.name+' '+p.club).toLocaleLowerCase('es').includes(q));
 const top=state.market.reduce((a,p)=>!a||p.value_units>a.value_units?p:a,null);
 list.innerHTML=rows.slice(0,marketLimit).map(p=>marketCard(p,p.id===top?.id)).join('')||'<p class="muted">Sin coincidencias.</p>';
 document.querySelector('#market-count').textContent=Math.min(marketLimit,rows.length)+' de '+rows.length+' tenistas';
 document.querySelector('#market-more').innerHTML=rows.length>marketLimit?button('Ver más tenistas','market-more','','alt'):'';
}
function debounceSearch(fn){let timer;return ()=>{clearTimeout(timer);timer=setTimeout(fn,120)}}
const scheduleMarket=debounceSearch(filterMarket),scheduleStock=debounceSearch(renderStock);


function updateClock(){const el=document.querySelector('#market-clock');if(!el||!state)return;const sec=Math.max(0,Math.ceil((Date.parse(state.market_deadline)-Date.now()-clockOffset)/1000));const value=Number.isFinite(sec)?[Math.floor(sec/3600),Math.floor(sec%3600/60),sec%60].map(n=>String(n).padStart(2,'0')).join(':'):'—';if(el.textContent!==value)el.textContent=value}
function modal(title,content){dialog.innerHTML='<div class="sheetbody"><div class="section-head ult-modal-head"><h3 id="dialog-title">'+esc(title)+'</h3>'+button('Cerrar','close-dialog')+'</div>'+content+'<p class="status" data-dialog-status role="status" aria-live="polite"></p></div>';if(!dialog.open)dialog.showModal()}
async function doAction(action,payload={}){const prev=new Set(state?.roster.map(p=>p.id)||[]),owner=session,league=current;const data=await rpc(action,{league_id:league,...payload});if(!session||session!==owner||current!==league)throw Error('La liga o la sesión ha cambiado. Actualiza para comprobar la operación.');setState(data);paint();const gained=state.roster.filter(p=>!prev.has(p.id));if(gained.length&&action==='state'&&!dialog.open)modal('¡Bienvenido al equipo!','<div class="ult-signing">'+gained.map(p=>photo(p,'NUEVO FICHAJE')).join('')+'<p>Fichaje confirmado por el servidor.</p></div>')}
async function openLeague(id){resetSocial();marketLimit=24;const owner=session;const data=await rpc('state',{league_id:id});if(!session||session!==owner)throw Error('La sesión ha cambiado.');current=id;catalog=[];catalogLeague=null;stockQuery='';stockLimit=24;setState(data);tab='team';paint();void refreshSocialCount()}
async function loadLobby(){resetSocial();const owner=session;const data=await rpc('list');if(!session||session!==owner)throw Error('La sesión ha cambiado.');leagues=data;state=null;current=null;paint()}
async function run(fn){if(busy)return;busy=true;app.setAttribute('aria-busy','true');msg('');try{await fn()}catch(e){msg(e.name==='AbortError'?'La conexión tardó demasiado. Vuelve a intentarlo.':e.message||'No se pudo completar la operación.',true)}finally{busy=false;app.removeAttribute('aria-busy')}}
document.addEventListener('error',e=>{if(e.target instanceof HTMLImageElement){e.target.hidden=true;if(e.target.previousElementSibling?.classList.contains('pro-fallback'))e.target.previousElementSibling.hidden=false;if(e.target.nextElementSibling?.tagName==='SPAN')e.target.nextElementSibling.hidden=false}},true);
document.addEventListener('submit',e=>{const f=e.target;if(!(f instanceof HTMLFormElement))return;e.preventDefault();const d=Object.fromEntries(new FormData(f));run(async()=>{
 if(f.id==='intocable-form'){await doAction('intocable',{player_id:d.player_id});dialog.close();msg('Protección activada durante 48 horas.')}else if(f.id==='clause-form'){const n=Number(d.amount);if(!Number.isFinite(n))throw Error('Importe inválido');await doAction('raise_clause',{player_id:d.player_id,amount:Math.round(n*1000)});dialog.close();msg('Cláusula actualizada.')}else if(f.id==='create-form'||f.id==='join-form'){const a=await rpc(f.id==='create-form'?'create':'join',d);await openLeague(a.league_id);msg('¡Tu equipo está listo!')}else if(f.id==='lineup-form'){if(!d.captain||!d.vice||d.captain===d.vice||!order.slice(0,4).includes(d.captain)||!order.slice(0,4).includes(d.vice))throw Error('Elige capitán y vicecapitán distintos entre los cuatro titulares.');await doAction('lineup',{players:order.slice(),captain:d.captain,vice:d.vice});if(state.lineup?.captain!==d.captain||state.lineup?.vice!==d.vice)throw Error('El servidor no ha confirmado el capitán y el vicecapitán guardados. Vuelve a intentarlo.');msg('Capitán, vicecapitán y alineación guardados.')}
})});
document.addEventListener('click',e=>{const b=e.target.closest('button[data-action]');if(!b||b.disabled)return;const a=b.dataset.action;if(a==='close-dialog'){dialog.close();return}if(busy)return;if(a==='tab'){tab=b.dataset.tab;paint();if(tab==='stock'&&catalogLeague!==current)run(loadStock);if(tab==='history')void loadSocial();return}if(a==='move'){const idx=order.indexOf(b.dataset.id),next=idx+Number(b.dataset.delta);if(state.locked||idx<0||next<0||next>=order.length)return;[order[idx],order[next]]=[order[next],order[idx]];repairRoles();if(dialog.open)dialog.close();paint();return}if(a==='profile'){profile(b.dataset.id);return}if(a==='market-more'){marketLimit+=24;filterMarket();return}if(a==='stock-more'){stockLimit+=24;renderStock();return}run(async()=>{
 if(a==='favorite'){await doAction('favorite',{player_id:b.dataset.id,enabled:!favorites.has(b.dataset.id)});profile(b.dataset.id);msg('Favorito sincronizado.')}
 else if(a==='reward'){await doAction('daily_reward');msg('Recompensa diaria recibida: 50.000 € virtuales.')}
 else if(a==='intocable'){modal('Activar Intocable','<p>Protege durante 48 horas a uno de tus tenistas. Esta carta solo se puede utilizar una vez.</p><form id="intocable-form" class="form"><label>Tenista<select name="player_id">'+state.roster.map(p=>'<option value="'+esc(p.id)+'">'+esc(p.name)+'</option>').join('')+'</select></label><button type="submit">Activar protección</button></form>')}
 else if(a==='raise-clause'){const p=state.roster.find(x=>x.id===b.dataset.id);if(!p)return;modal('Subir cláusula',photo(p,'CLÁUSULA')+'<p>Actual: '+money(p.clause_units)+' · Coste del aumento: 50%.</p><form class="form" id="clause-form"><input type="hidden" name="player_id" value="'+esc(p.id)+'"><label>Nueva cláusula en millones<input name="amount" type="number" step=".001" min="'+((p.clause_units+1)/1000)+'" max="500" value="'+((p.clause_units+1000)/1000)+'" required></label><button type="submit">Confirmar subida</button></form>')}
 else if(a==='buy-clause'){const p=(state.rivals||[]).find(x=>x.id===b.dataset.id);if(!p)return;modal('Confirmar clausulazo',photo(p,'NUEVO FICHAJE')+'<p>Pagarás '+money(p.clause_units)+' al equipo '+esc(p.team_name)+'.</p>'+button('Confirmar fichaje','confirm-clause','data-id="'+esc(p.id)+'" data-amount="'+p.clause_units+'"','primary'))}
 else if(a==='confirm-clause'){const p=(state.rivals||[]).find(x=>x.id===b.dataset.id);await doAction('buy_clause',{player_id:b.dataset.id,amount:Number(b.dataset.amount)});dialog.close();if(p)modal('¡Bienvenido al equipo!','<div class="ult-signing">'+photo(p,'NUEVO FICHAJE')+'<p>Fichaje confirmado por el servidor.</p></div>');msg('Clausulazo realizado.')}
 else if(a==='stock-retry'){await loadStock()}
 else if(a==='return-official'){location.href='index.html'}
 else if(a==='open')await openLeague(b.dataset.id);
 else if(a==='lobby')await loadLobby();
 else if(a==='refresh'){await doAction('state');msg('Datos sincronizados.')}
 else if(a==='copy'){try{await navigator.clipboard.writeText(state.league.invite);msg('Código copiado.')}catch{msg('Código de invitación: '+state.league.invite)}}
 else if(a==='bid'){const p=state.market.find(x=>x.id===b.dataset.id);if(!p)return;modal('Puja secreta',photo(p,'SUBASTA')+'<form class="form" id="bid-form"><input type="hidden" name="id" value="'+esc(p.id)+'"><label>Importe en millones virtuales<input name="amount" type="number" step="0.001" min="'+p.minimum/1000+'" value="'+(p.my_bid||p.minimum)/1000+'" required></label><button type="submit">Confirmar puja</button></form>');const form=dialog.querySelector('#bid-form');form.addEventListener('submit',event=>{event.preventDefault();event.stopPropagation();run(async()=>{const n=Number(form.elements.amount.value),amount=Math.round(n*1000),reserved=state.market.filter(x=>x.id!==p.id).reduce((a,x)=>a+(x.my_bid||0),0);if(!Number.isFinite(n)||amount<p.minimum)throw Error('Introduce un importe válido.');if(amount>state.team.cash-reserved)throw Error('Saldo insuficiente');await doAction('bid',{player_id:p.id,amount});dialog.close();msg('Puja secreta guardada.')})})}
 else if(a==='cancel'){await doAction('cancel',{player_id:b.dataset.id});msg('Puja cancelada.')}
 else if(a==='sell'){const p=state.roster.find(x=>x.id===b.dataset.id);if(!p)return;modal('Confirmar venta',photo(p,'VENTA')+'<p>Recibirás '+money(Math.round(p.value_units*.95))+'. Esta operación libera una plaza y requiere volver a guardar la alineación.</p>'+button('Confirmar venta','confirm-sell','data-id="'+esc(p.id)+'"','danger'))}
 else if(a==='confirm-sell'){await doAction('sell',{player_id:b.dataset.id});dialog.close();msg('Venta realizada.')}
})});
setInterval(()=>{if(!document.hidden)updateClock()},1000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateClock()});
setInterval(()=>{if(!document.hidden&&state&&!busy&&!dialog.open&&Date.parse(state.market_deadline)<=Date.now()+clockOffset)run(()=>doAction('state'))},15000);
window.addEventListener('storage',e=>{if([SESSION,STAFF_SESSION].includes(e.key)&&e.newValue===null&&session)resetView()});
document.addEventListener('input',e=>{if(e.target.id==='stock-q-ultimate'){stockQuery=e.target.value;stockLimit=24;scheduleStock()}if(e.target.id==='marketsearch'){marketQuery=e.target.value;marketLimit=24;scheduleMarket()}});
document.addEventListener('change',e=>{if(e.target.id==='stock-sort'){stockSort=e.target.value;stockLimit=24;renderStock()}});
function theme(mode){document.documentElement.dataset.fantasyTheme=mode;const b=document.querySelector('#theme-toggle');if(b){b.setAttribute('aria-pressed',String(mode==='night'));b.setAttribute('aria-label',mode==='night'?'Activar modo diurno':'Activar modo nocturno');b.textContent=mode==='night'?'☀':'☾'}}
document.querySelector('#theme-toggle')?.addEventListener('click',()=>{const mode=document.documentElement.dataset.fantasyTheme==='night'?'day':'night';try{localStorage.setItem('fantasy-theme-v1',mode)}catch{}theme(mode)});try{theme(localStorage.getItem('fantasy-theme-v1')||'day')}catch{theme('day')}
run(async()=>{try{await connectOfficial()}catch(e){resetView();throw e}});

