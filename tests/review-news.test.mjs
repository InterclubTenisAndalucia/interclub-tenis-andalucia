import {test} from 'node:test';
import assert from 'node:assert/strict';
import filters from '../interclub-noticias.js';
const clubs=[{id:'a',name:'CD Tenis Gilena',municipality:'Gilena',province:'Sevilla'},{id:'b',name:'Club Tenis Montoro',municipality:'Montoro',province:'Córdoba'}];
test('normalizes accents and matches municipality as a whole word',()=>{
 assert.equal(filters.matches({title:'Gran torneo en GILENA'},clubs,'a',''),true);
 assert.equal(filters.matches({title:'Gilenas nuevas'},clubs,'a',''),false);
 assert.equal(filters.matches({title:'Tenis en Cordoba'},clubs,'','Córdoba'),true);
});
test('filters by club and province together',()=>{
 assert.equal(filters.matches({title:'Montoro gana'},clubs,'b','Córdoba'),true);
 assert.equal(filters.matches({title:'Montoro gana'},clubs,'b','Sevilla'),false);
 assert.equal(filters.matches({title:'Noticias generales'},clubs,'',''),true);
});
