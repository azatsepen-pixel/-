import assert from 'node:assert/strict';
import fs from 'node:fs';
import {stats,startEffects,endEffects,onHit,onKill} from './abilities.mjs';
import {attackCheck,tableAction} from './table.mjs';
const map=new Map(JSON.parse(fs.readFileSync(new URL('./cards.json',import.meta.url))).map(c=>[c.id,c]));
const u=id=>{const [cost,atk,hp,def]=map.get(id).stats.split('/').map(Number);return {id,atk,baseAtk:atk,hp,maxHp:hp,def,used:false}};
const g=(...us)=>({front:[...us,null,null,null,null].slice(0,4),back:Array(4).fill(null),hp:30,discard:[],mana:0,gold:10,faith:0,influence:0,hand:[],played:0});
let a=u('Ю-001'),b=u('Ю-003'),x=g(a);x.back[0]=b;assert.equal(stats(x,a,'front',0,1,map).atk,4);x.back[0]=u('Ю-002');assert.equal(stats(x,a,'front',0,1,map).atk,3);
a=u('Ю-008');x=g(a,u('Ю-009'));assert.equal(stats(x,a,'front',0,1,map).atk,4);
a=u('Ю-010');assert.equal(stats(g(a),a,'front',0,1,map).atk,4);a=u('Ю-011');assert.equal(stats(g(a),a,'front',0,2,map).def,2);
a=u('Ю-012');x=g();x.back[0]=a;for(let i=0;i<4;i++)startEffects(x,map);assert.equal(a.maxHp,6);
a=u('Ю-013');a.hp=2;startEffects(g(a),map);assert.equal(a.hp,3);
a=u('Ю-004');x=g(a);onKill(x,a,map);onKill(x,a,map);assert.equal(a.atk,5);
a=u('Ю-014');a.hp=1;onKill(g(a),a,map);assert.equal(a.hp,2);
a=u('Ю-015');b=u('Ю-002');onHit(a,b,map);endEffects(g(b),map);assert.equal(b.hp,4);
const p={name:'A',game:g(u('Ю-007')),ruler:'П-009'},q={name:'B',game:g(u('Ю-005')),ruler:'П-009'};q.game.back[0]=u('Ю-003');const r={players:[p,q],phase:'battle',turn:0,round:1,log:[]};const target={row:'front',slot:0,target:1,targetRow:'back',targetSlot:0};assert.doesNotThrow(()=>attackCheck(r,p,target,map));q.game.front[0]=u('Ю-002');assert.throws(()=>attackCheck(r,p,target,map));q.game.front[0]=null;q.game.back[0]=u('Ю-002');assert.doesNotThrow(()=>attackCheck(r,p,{...target,targetRow:'ruler'},map));
for(let i=1;i<=20;i++){const id='Ю-'+String(i).padStart(3,'0');p.game=g();p.game.hand=[id];const row=/задний ряд/i.test(map.get(id).ability)?'back':'front';tableAction(r,p,{action:'play',index:0,row,slot:0},map);assert.equal(p.game[row][0].id,id);assert.equal(p.game.gold,10-Number(map.get(id).stats.split('/')[0]));assert.equal(p.game[row][0].used,id!=='Ю-016');}
console.log('ordinary unit tests passed');
