const test=require('node:test'),assert=require('node:assert/strict');
const M=require('../interclub-mejoras/model.js');
const clubs=[{id:'a',name:'A'},{id:'b',name:'B'}];
const fixture={id:'f',home_club_id:'a',away_club_id:'b',status:'validated',accepted_report_id:'r'};
const report={id:'r',status:'approved',games:[{sets:[{home:6,away:2},{home:6,away:3}]},{sets:[{home:3,away:6},{home:4,away:6}]},{sets:[{home:6,away:0},{home:6,away:1}]}]};
test('clasificación usa solo actas aceptadas y validadas',()=>{let rows=M.standings(clubs,[fixture],[report]);assert.equal(rows[0].club.id,'a');assert.equal(rows[0].points,2);assert.equal(rows[1].points,1);assert.equal(rows[0].setsFor,4);assert.equal(M.standings(clubs,[{...fixture,status:'scheduled'}],[report])[0].points,0);assert.equal(M.standings(clubs,[fixture],[{...report,status:'pending'}])[0].points,0)});
test('marcador y enlaces seguros',()=>{assert.deepEqual(M.score(report),[2,1]);assert.equal(M.safeUrl('javascript:alert(1)'),'');assert.equal(M.normalize('Córdoba'),'cordoba')});
