/* Filtros de menciones para noticias publicadas. No escribe en Supabase. */
(function(root){
  'use strict';
  function normalize(value){return String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim()}
  function mentions(news,club){
    const text=' '+normalize([news.title,news.intro,news.body].join(' ')).replace(/[^a-z0-9]+/g,' ')+' ';
    return [club.name,club.municipality].filter(Boolean).some(value=>{
      const key=normalize(value).replace(/[^a-z0-9]+/g,' ').trim();
      return key.length>=4&&text.includes(' '+key+' ');
    });
  }
  function matches(news,clubs,clubId,province){
    if(clubId) return clubs.some(c=>String(c.id)===String(clubId)&&(!province||c.province===province)&&mentions(news,c));
    if(province) return normalize([news.title,news.intro,news.body].join(' ')).includes(normalize(province))||clubs.some(c=>c.province===province&&mentions(news,c));
    return true;
  }
  if(typeof module!=='undefined'&&module.exports) module.exports={normalize,mentions,matches};
  if(!root) return;
  let clubs=[],clubId='',province='';
  root.interclubNewsMatches=news=>matches(news,clubs,clubId,province);
  function init(){
    const feed=document.getElementById('feed'),search=document.getElementById('search');
    if(!feed||!search) return;
    const box=document.createElement('section');box.setAttribute('aria-label','Filtros de noticias');
    box.style.cssText='display:flex;gap:8px;flex-wrap:wrap;align-items:end;margin:12px 0';
    function select(labelText,placeholder){
      const label=document.createElement('label'),input=document.createElement('select');
      label.style.cssText='flex:1;min-width:140px';label.append(document.createTextNode(labelText),input);
      input.add(new Option(placeholder,''));box.append(label);return input;
    }
    const club=select('Mención de club','Todos los clubes'),prov=select('Provincia mencionada','Todas las provincias');
    const status=document.createElement('p');status.setAttribute('role','status');status.style.cssText='width:100%;font-size:13px;margin:0';
    box.append(status);search.after(box);
    function options(){
      club.replaceChildren(new Option('Todos los clubes',''));
      clubs.filter(c=>!province||c.province===province).forEach(c=>club.add(new Option(c.name,String(c.id))));
      club.value=clubId;
    }
    function redraw(){if(typeof render==='function')render()}
    club.onchange=()=>{clubId=club.value;redraw()};
    prov.onchange=()=>{province=prov.value;clubId='';options();redraw()};
    if(typeof db==='undefined')return;
    db.from('clubs').select('id,name,municipality,province').eq('is_active',true).order('name').then(({data,error})=>{
      if(error){status.textContent='No se pudieron cargar los clubes para el filtro.';club.disabled=true;prov.disabled=true;return}
      clubs=data||[];options();
      [...new Set(clubs.map(c=>c.province).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es')).forEach(p=>prov.add(new Option(p,p)));
      status.textContent='Se buscan menciones en el titular y el texto de noticias publicadas.';
    }).catch(()=>{status.textContent='No se pudieron cargar los clubes para el filtro.';club.disabled=true;prov.disabled=true});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})(typeof window==='undefined'?null:window);
