import { readFileSync } from 'node:fs';
import { Script, runInNewContext } from 'node:vm';
import assert from 'node:assert/strict';
import { test } from 'node:test';
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const css=readFileSync(new URL('../interclub-base.css',import.meta.url),'utf8');
const js=readFileSync(new URL('../app-historias-v4.js',import.meta.url),'utf8');
test('classic app JavaScript parses',()=>{new Script(js)});
test('initial HTML and JS remain within raw source budgets',()=>{
  assert.ok(Buffer.byteLength(html)<=270*1024,'index.html exceeds 270 KiB');
  assert.ok(Buffer.byteLength(js)<=80*1024,'app script exceeds 80 KiB');
});
test('court preload matches background URL including version',()=>{
  assert.ok(html.includes('href="assets/interclub-court.jpg?v=1"'));
  for(const match of css.matchAll(/url\(["']?(assets\/interclub-court\.jpg[^"')]*?)["']?\)/g)) assert.equal(match[1],'assets/interclub-court.jpg?v=1');
  assert.match(css,/url\(["']?assets\/interclub-court\.jpg\?v=1/);
});
test('lazy images use asynchronous decoding',()=>{
  const lazy=[...js.matchAll(/loading="lazy"[^>]*>/g)];
  assert.ok(lazy.length>0);
  for(const match of lazy) assert.match(match[0],/decoding="async"/);
});
test('rapid input schedules only one render per independent search',()=>{
  const helper=js.slice(js.indexOf('function debounceRender('),js.indexOf('function bindEvents()'));
  let id=0; const pending=new Map();
  const debounce=runInNewContext(helper+';debounceRender',{setTimeout(fn,delay){assert.equal(delay,100);pending.set(++id,fn);return id},clearTimeout(n){pending.delete(n)}});
  let clubs=0, players=0;
  const club=debounce(()=>clubs++),player=debounce(()=>players++);
  club();club();player();club();player();
  assert.equal(pending.size,2);
  for(const fn of pending.values()) fn();
  assert.deepEqual([clubs,players],[1,1]);
  assert.match(js,/state\.search = event\.target\.value; scheduleClubRender\(\)/);
  assert.match(js,/state\.playerSearch = event\.target\.value; state\.playerLimit = 24; schedulePlayerRender\(\)/);
});

