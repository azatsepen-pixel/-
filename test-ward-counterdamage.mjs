import fs from 'node:fs';import assert from 'node:assert/strict';
import {initTable,options,tableAction} from './table.mjs';
import {tokens} from './tokens.mjs';
const cards=JSON.parse(fs.readFileSync('cards.json'));const map=new Map([...cards,...tokens].map(c=>[c.id,c]));
function u(id,hp){const [,atk,maxHp,def]=map.get(id).stats.split('/').map(Number);return {id,hp:hp??maxHp,maxHp,atk,baseAtk:atk,def,used:false};}
function setup(){const r={players:['П-001','П-008'].map(ruler=>({ruler,game:{gold:10,mana:10,faith:10,influence:10,hand:[],deck:['Ю-001']}}))};initTable(r,map);r.phase='battle';return [r,...r.players];}
function spell(r,p,id,pick=()=>true){p.game.hand=[id];const b=options(r,p,map).extra[0].find(pick);assert.ok(b,id);tableAction(r,p,{action:'extra',index:0,...b},map);}
for(const id of ['Ю-020','Ю-025','Ю-030']){
 const [r,p,q]=setup();
 const attacker=p.game.front[0]=u('Ю-001',5);attacker.atk=20;
 q.game.front[0]=u(id,1);
 spell(r,p,'Р-084');
 assert.equal(attacker.blessings[0].ward,2);
 tableAction(r,p,{action:'attack',row:'front',slot:0,target:1,targetRow:'front',targetSlot:0},map);
 assert.equal(attacker.hp,5,id);
}
{
 const [r,p,q]=setup();const a=p.game.front[0]=u('Ю-001',5);a.atk=2;q.game.front[0]=u('Ю-020',5);
 tableAction(r,p,{action:'attack',row:'front',slot:0,target:1,targetRow:'front',targetSlot:0},map);
 assert.equal(a.hp,4);
}

