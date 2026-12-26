(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else root.InterclubModel=factory()})(globalThis,function(){
 const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
 const safeUrl=s=>{try{const u=new URL(s);return u.protocol==='https:'?u.href:''}catch{return ''}};
 function standings(clubs,fixtures,reports){
  const rows=new Map(clubs.map(c=>[c.id,{club:c,points:0,setsFor:0,setsAgainst:0,gamesFor:0,gamesAgainst:0}]));
  const byReport=new Map(reports.map(r=>[r.id,r]));
  for(const f of fixtures){if(f.status!=='validated')continue;const r=byReport.get(f.accepted_report_id);if(!r||r.status!=='approved'||!Array.isArray(r.games)||r.games.length!==3)continue;
   const h=rows.get(f.home_club_id),a=rows.get(f.away_club_id);if(!h||!a)continue;
   for(const g of r.games){let hs=0,as=0;for(const set of g.sets||[]){const x=Number(set.home),y=Number(set.away);if(!Number.isFinite(x)||!Number.isFinite(y))continue;if(x>y)hs++;if(y>x)as++;h.gamesFor+=x;h.gamesAgainst+=y;a.gamesFor+=y;a.gamesAgainst+=x}
    if(hs>as)h.points++;else if(as>hs)a.points++;h.setsFor+=hs;h.setsAgainst+=as;a.setsFor+=as;a.setsAgainst+=hs;
   }
  }
  return [...rows.values()].sort((a,b)=>b.points-a.points||b.setsFor-a.setsFor||a.setsAgainst-b.setsAgainst||b.gamesFor-a.gamesFor||a.gamesAgainst-b.gamesAgainst);
 }
 function score(report){if(!report||!Array.isArray(report.games))return null;let home=0,away=0;for(const g of report.games){let h=0,a=0;for(const s of g.sets||[]){if(+s.home>+s.away)h++;else if(+s.away>+s.home)a++}if(h>a)home++;else if(a>h)away++}return [home,away]}
 return {normalize,safeUrl,standings,score};
});
