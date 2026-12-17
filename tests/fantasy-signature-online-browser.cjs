const {chromium}=require('playwright');
const {spawn}=require('node:child_process');
const {mkdirSync,writeFileSync}=require('node:fs');
const assert=require('node:assert/strict');
const out='artifacts/signature-online';mkdirSync(out,{recursive:true});
const server=spawn('python3',['-m','http.server','4180','--bind','127.0.0.1'],{stdio:'ignore'});const url='http://127.0.0.1:4180/fantasy-online.html';
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const mock="const createClient=function fixtureFactory(){\n let roster=Array.from({length:6},(_,i)=>({id:'player-'+i,name:'Tenista de prueba '+i,club:'Club '+i,club_id:'club-'+i,photo:null,crest:null,value_units:5000,slot:i+1,clause_units:7500,protected_until:null}));\n const catalog=Array.from({length:180},(_,i)=>({id:'player-'+i,name:'Tenista de prueba '+i,club:'Club '+i,club_id:'club-'+i,photo:null,crest:null,value_units:5000}));\n let market=catalog.slice(6,14).map(p=>({...p,minimum:5000,my_bid:null})),cash=20000,favorites=[],cards=[],claimed=false,lineup=null;\n const league={id:'league-qa',name:'Liga QA',invite:'QA1234567890'},user={id:'official-qa',email_confirmed_at:'2026-12-01'};\n const state=()=>({team:{id:'team-qa',name:'Gilena QA',cash,points:0},league,locked:false,clause_locked:false,server_now:new Date().toISOString(),market_day:'2026-12-17',market_deadline:new Date(Date.now()+3600000).toISOString(),roster,market,rank:[{name:'Gilena QA',points:0},{name:'Rival QA',points:0}],history:[],lineup,favorites,cards,reward_claimed:claimed,rivals:[{...catalog[20],clause_units:7500,team_name:'Rival QA'}]});\n return {auth:{getSession:async()=>({data:{session:{user}},error:null}),getUser:async()=>({data:{user},error:null}),onAuthStateChange(){}},rpc:async(_,x)=>{const a=x.action,p=x.payload;if(a==='list')return {data:[{id:league.id,name:league.name,team:'Gilena QA'}],error:null};if(a==='catalog')return{data:catalog,error:null};if(a==='favorite'){favorites=p.enabled?[...new Set([...favorites,p.player_id])]:favorites.filter(x=>x!==p.player_id)}if(a==='daily_reward'){cash+=50;claimed=true}if(a==='intocable'){cards.push('intocable');roster=roster.map(x=>x.id===p.player_id?{...x,protected_until:new Date(Date.now()+172800000).toISOString()}:x)}if(a==='raise_clause'){const t=roster.find(x=>x.id===p.player_id);cash-=Math.ceil((p.amount-t.clause_units)/2);t.clause_units=p.amount}if(a==='lineup')lineup={players:p.players,captain:p.captain,vice:p.vice};if(a==='bid')market=market.map(x=>x.id===p.player_id?{...x,my_bid:p.amount}:x);if(a==='cancel')market=market.map(x=>x.id===p.player_id?{...x,my_bid:null}:x);return{data:state(),error:null}}};\n};export {createClient};";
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
 await page.goto(url);await page.getByRole('button',{name:'Entrar',exact:true}).click();
 await page.locator('.photo-card-pro').first().waitFor();assert.equal(await page.locator('.photo-card-pro').count(),6);
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'overflow team '+width);
 await page.screenshot({path:out+'/01-team-'+width+'.png',fullPage:true});
 await page.getByRole('button',{name:'Ficha de Tenista de prueba 0',exact:true}).click();await page.getByRole('button',{name:'Añadir favorito',exact:true}).click();await page.getByRole('button',{name:'Quitar favorito',exact:true}).waitFor();await page.getByRole('button',{name:'Cerrar',exact:true}).click();
 await page.getByRole('button',{name:'Guardar alineación'}).click();await page.getByText('Alineación guardada en el servidor.',{exact:true}).waitFor();
 await page.getByRole('button',{name:'Activar carta',exact:true}).click();await page.getByRole('button',{name:'Activar protección',exact:true}).click();await page.getByText('Protección activada durante 48 horas.',{exact:true}).waitFor();
 await page.locator('[data-action=reward]').click();await page.getByText('Recompensa diaria recibida: 50.000 € virtuales.',{exact:true}).waitFor();
 await page.locator('nav [data-tab=clauses]').click();await page.getByRole('button',{name:'Subir cláusula',exact:true}).first().click();await page.getByLabel('Nueva cláusula en millones').fill('8');await page.getByRole('button',{name:'Confirmar subida'}).click();await page.getByText('Cláusula actualizada.',{exact:true}).waitFor();
 await page.screenshot({path:out+'/02-clauses-'+width+'.png',fullPage:true});
 await page.locator('nav [data-tab=market]').click();await page.getByRole('button',{name:'Pujar',exact:true}).first().click();await page.getByLabel('Importe en millones virtuales').fill('500');await page.getByRole('button',{name:'Confirmar puja'}).click();await page.waitForFunction(()=>document.querySelector('[data-dialog-status]')?.textContent.includes('Saldo insuficiente'));await page.getByLabel('Importe en millones virtuales').fill('5.5');await page.getByRole('button',{name:'Confirmar puja'}).click();await page.getByText('Puja secreta guardada.',{exact:true}).waitFor();await page.getByRole('button',{name:'Cancelar puja',exact:true}).click();await page.getByText('Puja cancelada.',{exact:true}).waitFor();
 await page.screenshot({path:out+'/03-market-'+width+'.png',fullPage:true});
 await page.locator('nav [data-tab=stock]').click();await page.locator('#stock-list .stock-row').first().waitFor();assert.equal(await page.locator('#stock-list .stock-row').count(),24);
 await page.locator('#stock-q-ultimate').fill('Tenista de prueba 179');assert.equal(await page.locator('#stock-list .stock-row').count(),1);
 await page.locator('#stock-q-ultimate').fill('');await page.locator('#stock-sort').selectOption('favorites');assert.equal(await page.locator('#stock-list .stock-row').count(),1);
 await page.locator('#stock-sort').selectOption('value');await page.screenshot({path:out+'/04-stock-'+width+'.png',fullPage:true});
 await page.locator('nav [data-tab=rank]').click();await page.getByText('Rival QA',{exact:true}).first().waitFor();await page.screenshot({path:out+'/05-rank-'+width+'.png',fullPage:true});
 await page.locator('#theme-toggle').click();assert.equal(await page.locator('html').getAttribute('data-fantasy-theme'),'night');
 await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')});const audit=await page.evaluate(async()=>await axe.run(document,{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}}));reports.push({width,violations:audit.violations.map(v=>({id:v.id,impact:v.impact,nodes:v.nodes.map(n=>n.target)}))});
 assert.deepEqual(errors,[]);await context.close();
}
writeFileSync(out+'/accessibility.json',JSON.stringify(reports,null,2));console.log('Signature official browser: all four viewport scenarios passed.');
}finally{if(browser)await browser.close();server.kill()}})().catch(e=>{console.error(e);process.exitCode=1});
