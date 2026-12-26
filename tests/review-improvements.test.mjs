import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('review scripts parse',()=>{
  new Script(read('interclub-mejoras.js'));
  new Script(read('interclub-map.js'));
});
test('review resources are external and initial HTML fits budget',()=>{
  const html=read('index.html');
  assert.ok(Buffer.byteLength(html)<=270*1024);
  assert.match(html,/src="interclub-map.js"/);
  assert.match(html,/src="interclub-auth.js"/);
  assert.match(html,/href="interclub-base.css"/);
});
test('court preload matches background resource version',()=>{
  const html=read('index.html'), css=read('interclub-base.css');
  assert.match(html,/href="assets\/interclub-court.jpg\?v=1"/);
  for(const m of css.matchAll(/url\(["']?(assets\/interclub-court\.jpg[^"')]*?)["']?\)/g)) assert.equal(m[1],'assets/interclub-court.jpg?v=1');
});
test('map explicitly lists clubs without verified coordinates',()=>{
  const map=read('interclub-map.js');
  assert.match(map,/coordenadas pendientes de verificar/);
  assert.match(map,/map-pending/);
});
test('password visibility and login control are accessible',()=>{
  const html=read('index.html'),auth=read('interclub-auth.js');
  assert.equal((html.match(/data-auth="login"/g)||[]).length,1);
  assert.match(auth,/aria-pressed/);
});
