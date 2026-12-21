const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {mkdirSync,writeFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const out='artifacts/signature-online';mkdirSync(out,{recursive:true});
const server=spawn('python3',['-m','http.server','4180','--bind','127.0.0.1'],{stdio:'ignore'});const url='http://127.0.0.1:4180/fantasy-online.html';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mock="const createClient=function fixtureFactory(){\n let roster=Array.from({length:6},(_,i)=>({id:'player-'+i,name:'Tenista de prueba '+i,club:'Club '+i,club_id:'club-'+i,photo:null,crest:null,value_units:5000,slot:i+1,clause_units:7500,protected_until:null}));\n const catalog=Array.from({length:500},(_,i)=>({id:'player-'+i,name:'Tenista de prueba '+i,club:'Club '+i,club_id:'club-'+i,photo:null,crest:null,value_units:5000}));\n let market=catalog.slice(6).map(p=>({...p,minimum:5000,my_bid:null})),cash=20000,favorites=[],cards=[],claimed=false,lineup=null;\n const league={id:'league-qa',name:'Liga QA',invite:'QA1234567890'},user={id:'official-qa',email_confirmed_at:'2026-12-01'};\n const state=()=>({team:{id:'team-qa',name:'Gilena QA',cash,points:0},league,locked:false,clause_locked:false,server_now:new Date().toISOString(),market_day:'2026-12-17',market_deadline:new Date(Date.now()+3600000).toISOString(),roster,market,rank:[{name:'Gilena QA',points:0},{name:'Rival QA',points:0}],history:[],lineup,favorites,cards,reward_claimed:claimed,rivals:[{...catalog[20],clause_units:7500,team_name:'Rival QA'}]});\n return {auth:{getSession:async()=>({data:{session:{user}},error:null}),getUser:async()=>({data:{user},error:null}),onAuthStateChange(fn){window.qaSignOut=()=>fn('SIGNED_OUT',null)}},rpc:async(_,x)=>{const a=x.action,p=x.payload;if(_==='fantasy_social')return window.qaSocial(a,p);if(a==='list')return {data:[{id:league.id,name:league.name,team:'Gilena QA'}],error:null};if(a==='catalog')return{data:catalog,error:null};if(a==='favorite'){favorites=p.enabled?[...new Set([...favorites,p.player_id])]:favorites.filter(x=>x!==p.player_id)}if(a==='daily_reward'){cash+=50;claimed=true}if(a==='intocable'){cards.push('intocable');roster=roster.map(x=>x.id===p.player_id?{...x,protected_until:new Date(Date.now()+172800000).toISOString()}:x)}if(a==='raise_clause'){const t=roster.find(x=>x.id===p.player_id);cash-=Math.ceil((p.amount-t.clause_units)/2);t.clause_units=p.amount}if(a==='lineup')lineup={players:p.players,captain:p.captain,vice:p.vice};if(a==='bid')market=market.map(x=>x.id===p.player_id?{...x,my_bid:p.amount}:x);if(a==='cancel')market=market.map(x=>x.id===p.player_id?{...x,my_bid:null}:x);return{data:state(),error:null}}};\n};export {createClient};";
(async()=>{let browser;try{
for(let i=0;i<30;i++){try{if((await fetch(url)).ok)break}catch{}await wait(250)}
browser=await chromium.launch();
const reports=[];
for(const width of [320,390,768,1280]){
 const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce'});
 await context.route('https://esm.sh/**',r=>r.fulfill({status:200,contentType:'application/javascript',headers:{'access-control-allow-origin':'*'},body:mock}));
 await context.route('https://fonts.googleapis.com/**',r=>r.abort());
 await context.route('https://fonts.gstatic.com/**',r=>r.abort());
 const page=await context.newPage();const errors=[];page.on('pageerror',e=>errors.push(String(e)));
 await page.addInitScript(()=>{
  let messages=[{id:'1',author:'Rival QA',body:'Bienvenidos al chat global',created_at:new Date().toISOString(),can_delete:false}],read=false;
  const events=Array.from({length:45},(_,i)=>({id:String(100-i),author:i%2?'Rival QA':'Gilena QA',player:'Tenista '+i,operation:'subasta',amount:-6000,created_at:new Date().toISOString(),unread:true}));
  window.qaCalls=[];
  window.qaSocial=async(a,p)=>{window.qaCalls.push(a);if(window.qaFail){window.qaFail=false;return{error:{message:'Error de conexión de prueba'}}}
   if(a==='chat_send'){messages.unshift({id:String(messages.length+1),author:'Gilena QA',body:p.body,created_at:new Date().toISOString(),can_delete:true});return{data:{id:messages[0].id}}}
   if(a==='chat_delete'){const m=messages.find(x=>x.id===p.id);m.body='Mensaje eliminado';m.deleted=true;return{data:{ok:true}}}
   if(a==='notification_count')return{data:{unread:read?0:3,through:'100'}};
   if(a==='notifications_read'){read=true;return{data:{unread:0,through:'100'}}}
   if(a==='chat')return{data:{items:messages,next:null}};
   const filtered=events.filter(x=>(!p.before||Number(x.id)<Number(p.before))&&(a!=='notifications'&&p.scope!=='mine'||x.author==='Gilena QA'));
   return{data:{items:filtered.slice(0,40).map(x=>({...x,unread:!read})),next:filtered.length>40?filtered[39].id:null,unread:read?0:3,through:'100'}};
  };
 });
 await page.goto(url);await page.getByRole('button',{name:'Entrar',exact:true}).click();
 await page.locator('.photo-card-pro').first().waitFor();assert.equal(await page.locator('.photo-card-pro').count(),6);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow team '+width);
 await page.screenshot({path:out+'/01-team-'+width+'.png',fullPage:true});
 await page.getByRole('button',{name:'Ficha de Tenista de prueba 0',exact:true}).click();await page.getByRole('button',{name:'Añadir favorito',exact:true}).click();await page.getByRole('button',{name:'Quitar favorito',exact:true}).waitFor();await page.getByRole('button',{name:'Cerrar',exact:true}).click();
 await page.getByRole('button',{name:'Guardar capitán y alineación'}).click();await page.getByText('Capitán, vicecapitán y alineación guardados.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Activar carta',exact:true}).click();await page.getByRole('button',{name:'Activar protección',exact:true}).click();await page.getByText('Protección activada durante 48 horas.',{exact:true}).waitFor();
 await page.locator('[data-action=reward]').click();await page.getByText('Recompensa diaria recibida: 50.000 € virtuales.',{exact:true}).waitFor();
 await page.locator('nav [data-tab=clauses]').click();await page.getByRole('button',{name:'Subir cláusula',exact:true}).first().click();await page.getByLabel('Nueva cláusula en millones').fill('8');await page.getByRole('button',{name:'Confirmar subida'}).click();await page.getByText('Cláusula actualizada.',{exact:true}).waitFor();
 await page.screenshot({path:out+'/02-clauses-'+width+'.png',fullPage:true});
 await page.locator('nav [data-tab=market]').click();
 assert.equal(await page.locator('#marketlist .market-card').count(),24);
 const measurement=await page.evaluate(()=>{
  const sample=n=>{const box=document.createElement('div');box.className='marketlist market-card-grid';document.querySelector('#view').appendChild(box);const start=performance.now();box.innerHTML=state.market.slice(0,n).map(p=>marketCard(p,false)).join('');box.getBoundingClientRect();const ms=performance.now()-start;box.remove();return ms};
  sample(24);sample(state.market.length);
  const median=a=>a.sort((x,y)=>x-y)[Math.floor(a.length/2)];
  return{catalog:state.market.length,beforeCards:state.market.length,afterCards:24,beforeRenderMs:median(Array.from({length:5},()=>sample(state.market.length))),afterRenderMs:median(Array.from({length:5},()=>sample(24)))};
 });console.log('Controlled market rendering benchmark '+width+'px '+JSON.stringify(measurement));
 
 await page.getByRole('button',{name:'Ver más tenistas',exact:true}).click();assert.equal(await page.locator('#marketlist .market-card').count(),48);
 await page.getByLabel('Buscar tenista o club').fill('Tenista de prueba 499');await page.waitForFunction(()=>document.querySelectorAll('#marketlist .market-card').length===1);
 await page.getByLabel('Buscar tenista o club').fill('');await page.waitForFunction(()=>document.querySelectorAll('#marketlist .market-card').length===24);
 await page.getByRole('button',{name:'Pujar',exact:true}).first().click();await page.getByLabel('Importe en millones virtuales').fill('500');await page.getByRole('button',{name:'Confirmar puja'}).click();await page.waitForFunction(()=>document.querySelector('[data-dialog-status]')?.textContent.includes('Saldo insuficiente'));await page.getByLabel('Importe en millones virtuales').fill('5.5');await page.getByRole('button',{name:'Confirmar puja'}).click();await page.getByText('Puja secreta guardada.',{exact:true}).waitFor();await page.getByRole('button',{name:'Cancelar puja',exact:true}).click();await page.getByText('Puja cancelada.',{exact:true}).waitFor();
 await page.screenshot({path:out+'/03-market-'+width+'.png',fullPage:true});
 await page.locator('nav [data-tab=stock]').click();await page.locator('#stock-list .stock-row').first().waitFor();assert.equal(await page.locator('#stock-list .stock-row').count(),24);
 await page.locator('#stock-q-ultimate').fill('Tenista de prueba 179');await page.waitForFunction(()=>document.querySelectorAll('#stock-list .stock-row').length===1);
 await page.locator('#stock-q-ultimate').fill('');await page.locator('#stock-sort').selectOption('favorites');await page.waitForFunction(()=>document.querySelectorAll('#stock-list .stock-row').length===1);
 await page.locator('#stock-sort').selectOption('value');await page.screenshot({path:out+'/04-stock-'+width+'.png',fullPage:true});

 await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});
 await page.locator('nav [data-tab=history]').click();await page.locator('.social-event').first().waitFor();
 assert.equal(await page.locator('.social-event').count(),40);
 await page.getByRole('button',{name:'Cargar anteriores',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.social-event').length===45);
 await page.getByRole('button',{name:'Mis movimientos',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.social-event').length===23);
 await page.getByRole('button',{name:'Todo el Fantasy',exact:true}).click();await page.waitForFunction(()=>document.querySelectorAll('.social-event').length===40);
 await page.screenshot({path:out+'/06-global-'+width+'.png',fullPage:true});
 await page.locator('.social-tabs [data-section=chat]').click();await page.getByText('Bienvenidos al chat global',{exact:true}).waitFor();
 await page.getByLabel('Tu mensaje',{exact:true}).fill('<img src=x onerror=alert(1)> Hola');
 await page.getByRole('button',{name:'Enviar',exact:true}).click();await page.getByText('<img src=x onerror=alert(1)> Hola',{exact:true}).waitFor();
 assert.equal(await page.locator('#social-list img').count(),0,'Escaped chat HTML');
 await page.getByLabel('Tu mensaje',{exact:true}).fill('Borrador conservado');
 await page.locator('[data-action=social-refresh]').click();await page.waitForFunction(()=>document.querySelector('#social-list').getAttribute('aria-busy')==='false');
 assert.equal(await page.getByLabel('Tu mensaje',{exact:true}).inputValue(),'Borrador conservado');
 await page.screenshot({path:out+'/07-chat-'+width+'.png',fullPage:true});
 const chatAudit=await page.evaluate(async()=>await axe.run('.social-panel',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}));
 assert.deepEqual(chatAudit.violations.map(v=>v.id),[],'Chat day accessibility');
 await page.locator('#theme-toggle').click();
 const nightAudit=await page.evaluate(async()=>await axe.run('.social-panel',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}));
 assert.deepEqual(nightAudit.violations.map(v=>v.id),[],'Chat night accessibility');
 await page.screenshot({path:out+'/09-chat-night-'+width+'.png',fullPage:true});
 await page.locator('#theme-toggle').click();
 await page.getByRole('button',{name:'Eliminar',exact:true}).click();await page.getByRole('button',{name:'Eliminar mensaje',exact:true}).click();await page.getByText('Mensaje eliminado',{exact:true}).waitFor();
 await page.locator('.social-tabs [data-section=notifications]').click();await page.locator('.social-event').first().waitFor();
 await page.getByRole('button',{name:'Marcar como leídos',exact:true}).click();await page.waitForFunction(()=>!document.querySelector('.social-badge'));
 await page.screenshot({path:out+'/08-notifications-'+width+'.png',fullPage:true});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow social '+width);
 await page.evaluate(()=>{window.qaFail=true});await page.locator('[data-action=social-refresh]').click();await page.getByText('Error de conexión de prueba',{exact:true}).waitFor();
 await page.locator('[data-action=social-refresh]').click();await page.waitForFunction(()=>!document.querySelector('#social-status').textContent);
 await page.locator('nav [data-tab=rank]').click();await page.getByText('Rival QA',{exact:true}).first().waitFor();await page.screenshot({path:out+'/05-rank-'+width+'.png',fullPage:true});
 await page.locator('#theme-toggle').click();assert.equal(await page.locator('html').getAttribute('data-fantasy-theme'),'night');
 await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});const audit=await page.evaluate(async()=>await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}));reports.push({width,violations:audit.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)}))});

 await page.evaluate(()=>window.qaSignOut());await page.getByRole('link',{name:'Entrar o registrarme en Interclub',exact:true}).waitFor();
 assert.equal(await page.locator('.social-message,.social-event,.social-badge').count(),0,'Logout clears private social state');
 assert.deepEqual(errors,[]);await context.close();
}
writeFileSync(out+'/accessibility.json',JSON.stringify(reports,null,2));console.log('Signature official browser: all four viewport scenarios passed.');
}finally{if(browser)await browser.close();server.kill()}})().catch(e=>{console.error(e);process.exitCode=1});

