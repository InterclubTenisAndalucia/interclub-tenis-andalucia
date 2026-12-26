const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
class Node{
 constructor(tag){this.tagName=tag;this.children=[];this.attrs={};this.style={};this.value='';this.textContent='';this.files=[]}
 append(...n){this.children.push(...n)} replaceChildren(...n){this.children=n} setAttribute(k,v){this.attrs[k]=v}
 get firstChild(){return this.children[0]} click(){this.onclick?.({target:this,preventDefault(){}})}
 getContext(){return {fillRect(){},fillText(){},drawImage(){},measureText:s=>({width:s.length*30})}}
}
test('navegación de todas las secciones con datos de prueba',()=>{
 const nodes=Object.fromEntries(['content','nav','status','club-select','province','refresh','demo'].map(k=>[k,new Node(k)]));
 const listeners={},doc={hidden:false,getElementById:k=>nodes[k],createElement:k=>new Node(k),createTextNode:t=>({textContent:t}),addEventListener(){}};
 const context={document:doc,location:{hash:''},localStorage:{getItem(){return null},setItem(){}},addEventListener:(k,fn)=>listeners[k]=fn,setInterval(){},INTERCLUB_DEMO_START:true,URL,Intl,Date,Map,Set,console,alert(){},window:null};
 context.window=context;vm.createContext(context);
 for(const f of ['interclub-mejoras/model.js','interclub-mejoras/preview.js'])vm.runInContext(fs.readFileSync(f,'utf8'),context,{filename:f});
 assert.equal(nodes.demo.attrs['aria-pressed'],'true');
 for(const route of ['portada','clasificacion','calendario','clubes','noticias','carteles','incidencias','revision']){
  context.location.hash='#'+route;listeners.hashchange();assert.ok(nodes.content.children.length,route);
 }
 nodes.demo.click();assert.equal(nodes.demo.attrs['aria-pressed'],'false');
});
