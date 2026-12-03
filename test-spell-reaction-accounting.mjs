import fs from 'node:fs';import assert from 'node:assert/strict';
import {initTable,options,tableAction} from './table.mjs';
import {tokens} from './tokens.mjs';
const cards=JSON.parse(fs.readFileSync('cards.json'));const map=new Map([...cards,...tokens].map(c=>[c.id,c]));
function u(id,hp){const [,atk,maxHp,def]=map.get(id).stats.split('/').map(Number);return {id,hp:hp??maxHp,maxHp,atk,baseAtk:atk,def,used:false};}
function setup(){const r={players:['П-001','П-008'].map(ruler=>({ruler,game:{gold:10,mana:10,faith:10,influence:10,hand:[],deck:['Ю-001']}}))};initTable(r,map);r.phase='battle';return [r,...r.players];}
function spell(r,p,id,pick=()=>true){p.game.hand=[id];const b=options(r,p,map).extra[0].find(pick);assert.ok(b,id);tableAction(r,p,{action:'extra',index:0,...b},map);}
for(const mode of ['pass','cancel']){
 for(const action of ['spell','extra']){
  const [r,p,q]=setup();
  p.ruler=p.game.ruler='П-008';
  q.game.front[0]=u('Ю-001',1);q.game.back[0]=u('М-061');
  p.game.hand=['М-007'];
  tableAction(r,p,{action,index:0,kind:'magic',target:1,row:'front',slot:0},map);
  assert.equal(r.phase,'reaction');assert.equal(q.game.front[0].hp,1);
  const response=options(r,q,map).special.find(x=>x.mode===mode);
  assert.ok(response);
  tableAction(r,q,{action:'extra',...response},map);
  assert.equal(r.phase,'battle');
  assert.equal(p.game.morgul.progress.cards,1);
  assert.equal(p.game.morgul.progress.kills??0,mode==='pass'?1:0);
  assert.equal(q.game.front[0]?.hp,mode==='pass'?undefined:1);
  assert.equal(p.game.played,1);
  assert.ok(p.game.discard.includes('М-007'));
 }
}
console.log('Both spell paths: reactions, kills, cancellation and one counted play.');
