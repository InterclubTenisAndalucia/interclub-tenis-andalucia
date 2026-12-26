/* Enhancements for the review branch. Uses the existing public competition model. */
(() => {
  'use strict';
  function init() {
    const heading = document.getElementById('clasificacion');
    const body = document.getElementById('standings-rows');
    if (heading && body && !document.getElementById('review-standings-tools')) {
      const tools = document.createElement('div');
      tools.id = 'review-standings-tools';
      tools.className = 'review-tools';
      const label = document.createElement('label');
      label.textContent = 'Filtrar clasificación por provincia';
      const select = document.createElement('select');
      select.add(new Option('Todas las provincias', ''));
      label.append(select);
      const note = document.createElement('p');
      note.setAttribute('role','status');
      tools.append(label,note);
      const table = heading.querySelector('.table-shell');
      if (table) table.before(tools);
      const refresh = () => {
        const clubs = window.iaFanData?.()?.clubs || [];
        const byName = new Map(clubs.map(c => [c.name,c.province]));
        const selected = select.value;
        const provinces = [...new Set(clubs.map(c=>c.province).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'es'));
        select.replaceChildren(new Option('Todas las provincias',''), ...provinces.map(p=>new Option(p,p)));
        select.value = provinces.includes(selected) ? selected : '';
        const rows = [...body.rows];
        let count = 0;
        for (const row of rows) {
          const name = row.querySelector('[data-open-club]')?.getAttribute('data-open-club');
          const province = byName.get(name);
          row.hidden = !!select.value && province !== select.value;
          if (!row.hidden) count++;
        }
        note.textContent = select.value ? count+' equipos de '+select.value+' · se conserva la posición global.' : 'Las posiciones se calculan con las actas validadas.';
      };
      select.addEventListener('change',refresh);
      new MutationObserver(refresh).observe(body,{childList:true});
      refresh();
    }
    const team = document.getElementById('s9-team');
    const banner = team?.querySelector('.s9-banner');
    if (team && banner && !team.querySelector('#review-roster')) {
      const roster = document.createElement('div');
      roster.id='review-roster';
      roster.className='review-roster';
      const title=document.createElement('strong');
      title.textContent='Plantilla del club';
      const list=document.createElement('p');
      roster.append(title,list);
      team.append(roster);
      const update = () => {
        const name = document.getElementById('s9-team-name')?.textContent?.trim();
        const club = window.iaFanData?.()?.clubs.find(c=>c.name===name);
        const value = club ? (club.players||[]).map(p=>p.name).join(' · ') || 'Plantilla pendiente' : 'Selecciona un club para consultar su plantilla.';
        if(list.textContent!==value) list.textContent=value;
      };
      new MutationObserver(update).observe(document.getElementById('s9-team-name'),{childList:true,subtree:true,characterData:true});
      document.addEventListener('click',()=>requestAnimationFrame(update),true);
      update();
    }
    const network = document.createElement('div');
    network.className='review-network';
    network.setAttribute('role','status');
    network.hidden=navigator.onLine;
    network.textContent='Sin conexión. Los resultados en directo pueden estar desactualizados.';
    document.body.append(network);
    window.addEventListener('offline',()=>{network.hidden=false});
    window.addEventListener('online',()=>{network.hidden=true});
  }
  if(document.readyState==='loading') document.addEventListener('DOMContentLoaded',init,{once:true});
  else init();
})();
