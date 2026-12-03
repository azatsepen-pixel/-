import fs from 'node:fs';import assert from 'node:assert/strict';
import {initTable,options,tableAction} from './table.mjs';
import {tokens} from './tokens.mjs';
const cards=JSON.parse(fs.readFileSync('cards.json'));const map=new Map([...cards,...tokens].map(c=>[c.id,c]));
function u(id,hp){const [,atk,maxHp,def]=map.get(id).stats.split('/').map(Number);return {id,hp:hp??maxHp,maxHp,atk,baseAtk:atk,def,used:false};}
function setup(){const r={players:['П-001','П-008'].map(ruler=>({ruler,game:{gold:10,mana:10,faith:10,influence:10,hand:[],deck:['Ю-001']}}))};initTable(r,map);r.phase='battle';return [r,...r.players];}
function spell(r,p,id,pick=()=>true){p.game.hand=[id];const b=options(r,p,map).extra[0].find(pick);assert.ok(b,id);tableAction(r,p,{action:'extra',index:0,...b},map);}
{
 const [r,p,q]=setup();p.game.back[0]=u('М-080');q.game.front[0]=u('М-081',10);
 spell(r,p,'М-070');assert.equal(q.game.front[0].hp,10);
 p.game.played=0;spell(r,p,'М-070');assert.equal(q.game.front[0].hp,6);
 q.game.front[0]=u('Р-065',10);p.game.played=0;spell(r,p,'М-070');assert.equal(q.game.front[0].hp,7);
}
{
 const [r,p,q]=setup();q.game.front[0]=u('Ю-001');r.pacts=[{a:0,b:1,expires:2}];
 p.game.hand=['М-070','Р-081'];assert.deepEqual(options(r,p,map).extra,{0:[],1:[]});
}
{
 const [r,p,q]=setup();p.game.front[0]=u('Ю-001');spell(r,p,'Р-080');assert.equal(p.game.front[0].blessings[0].loyalty,true);
 r.phase='income';tableAction(r,p,{action:'income',resource:'faith'},map);assert.equal(p.game.front[0].blessings.length,0);
}
for(const id of ['М-079','М-082','Р-069','Р-071']){
 const [r,p,q]=setup();
 const row=id==='Р-071'?'front':'back';
 const actor=p.game[row][0]=u(id);
 p.game.front[1]=u('Ю-001',1);q.game.front[0]=u('Ю-001');
 actor.frozen=true;
 assert.ok(!options(r,p,map).special.some(b=>b.row===row&&b.slot===0));
 assert.equal(options(r,p,map).attacks[row+':0'].length,0);
 assert.throws(()=>tableAction(r,p,{action:'attack',row,slot:0,target:1,targetRow:'front',targetSlot:0},map));
 tableAction(r,p,{action:'end'},map);
 assert.equal(actor.frozen,undefined);
}
{
 const [r,p,q]=setup();p.game.back[0]=u('М-083',2);p.game.back[0].frozen=true;q.game.back[0]=u('М-061');
 p.game.deck.push('Ю-002');spell(r,p,'М-068');assert.equal(r.phase,'reaction');
 tableAction(r,q,{action:'extra',...options(r,q,map).special.find(x=>x.mode==='cancel')},map);
 assert.equal(p.game.back[0].hp,4);
 assert.equal(p.game.played,1);assert.ok(p.game.discard.includes('М-068'));
 p.game.played=0;q.game.back[0]=null;spell(r,p,'М-068');assert.equal(p.game.back[0].hp,4);
}
console.log('Freeze blocks attacks and powers, clears at turn end, and leaves Magic Link active.');
