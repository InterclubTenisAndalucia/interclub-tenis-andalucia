import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import assert from 'node:assert/strict';
import {test} from 'node:test';
const source=readFileSync(new URL('../fantasy-signature-online.js',import.meta.url),'utf8')
 .replace('run(async()=>{try{await connectOfficial()}catch(e){resetView();throw e}});','');
function harness(){
 const nodes=new Map();const node=()=>({innerHTML:'',textContent:'',open:false,classList:{toggle(){}},setAttribute(){},removeAttribute(){},querySelector(){return null},close(){this.open=false}});
 const document={hidden:false,documentElement:{dataset:{}},addEventListener(){},querySelector(sel){if(sel==='#theme-toggle')return null;if(!nodes.has(sel))nodes.set(sel,node());return nodes.get(sel)},querySelectorAll(){return []}};
 const ctx=createContext({document,window:{addEventListener(){}},location:{href:'https://example.test/'},localStorage:{getItem(){return null}},setInterval(){},setTimeout,clearTimeout,URL,console});
 runInContext(source,ctx);return{ctx,nodes,run:code=>runInContext(code,ctx)};
}
test('market renders 24 at a time and searches beyond the first page',()=>{
 const h=harness();h.run("state={market:Array.from({length:500},(_,i)=>({id:String(i),name:'Tenista '+i,club:'Gilena',minimum:5000,value_units:5000}))};filterMarket()");
 assert.equal((h.nodes.get('#marketlist').innerHTML.match(/<article/g)||[]).length,24);
 h.run("marketQuery='Tenista 499';filterMarket()");assert.match(h.nodes.get('#marketlist').innerHTML,/Tenista 499/);
 assert.equal((h.nodes.get('#marketlist').innerHTML.match(/<article/g)||[]).length,1);
 h.run("marketQuery='';marketLimit=48;filterMarket()");assert.equal((h.nodes.get('#marketlist').innerHTML.match(/<article/g)||[]).length,48);
});
test('global chat and activity escape user content',()=>{
 const h=harness();h.run("socialSection='chat';socialItems=[{id:'1',author:'<script>bad()</script>',body:'<img src=x onerror=bad()>',created_at:'2026-12-21'}]");
 const html=h.run('socialRows()');assert.ok(!html.includes('<script>'));assert.ok(!html.includes('<img'));assert.match(html,/&lt;img/);
 h.run("socialSection='activity';socialItems=[{id:'1',author:'<b>bad</b>',player:'<img>',operation:'venta',amount:3,created_at:'2026-12-21'}]");assert.ok(!h.run('socialRows()').includes('<img>'));
});
test('late social responses cannot restore data after reset',async()=>{
 const h=harness();h.run("session={id:'a'};current='league';state={};tab='history';authClient={rpc:()=>new Promise(resolve=>{window.resolveSocial=resolve})}");
 const pending=h.run('loadSocial()');h.run("resetSocial();session=null;current=null;window.resolveSocial({data:{items:[{id:'private'}]}})");await pending;
 assert.equal(h.run('socialItems.length'),0);assert.equal(h.run('socialLoading'),false);
});
test('section switches ignore in-flight responses from the previous section',async()=>{
 const h=harness();h.run("session={id:'a'};current='league';state={};tab='history';authClient={rpc:()=>new Promise(resolve=>{window.resolveSocial=resolve})}");
 const pending=h.run('loadSocial()');h.run("socialEpoch++;socialSection='chat';socialLoading=false;window.resolveSocial({data:{items:[{id:'old-activity'}]}})");await pending;
 assert.equal(h.run('socialItems.length'),0);
});
test('social requests use their own RPC, never the economic command',async()=>{
 const h=harness();h.run("session={id:'a'};current='league';state={};tab='history';window.calls=[];authClient={rpc:async(name,args)=>{window.calls.push(name);return{data:{items:[],next:null}}}}");
 await h.run('loadSocial()');assert.equal(h.run('window.calls.join()'),'fantasy_social');
});
test('reset removes private messages, read state and drafts',()=>{
 const h=harness();h.run("socialItems=[{body:'private'}];socialDraft='private';socialUnread=9;resetSocial()");
 assert.equal(h.run('socialItems.length'),0);assert.equal(h.run('socialDraft'),'');assert.equal(h.run('socialUnread'),0);
});
