import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepare} from './setup.mjs';
import {initTable, tableAction, options} from './table.mjs';
import {tokens} from './tokens.mjs';
const cards=JSON.parse(readFileSync(new URL('./cards.json',import.meta.url)));
const map=new Map([...cards,...tokens].map(c=>[c.id,c]));
const deck=cards.filter(c=>c.rarity===0&&c.id.startsWith('Ю-')).slice(0,10).flatMap(c=>Array(4).fill(c.id));
let turns=0, attacks=0, plays=0;
for(const n of [2,3,4]) {
 let completed=0;
 for(let seed=0;seed<6;seed++) {
  const r={players:prepare(Array.from({length:n},()=>deck)).map((game,i)=>({
   name:String(i+1),ruler:'П-00'+((i+seed)%9+1),game,
  }))};
  initTable(r,map);
  const move=(p,b)=>tableAction(r,p,b,map);
  for(let t=0;t<450&&r.phase!=='finished';t++) {
   const p=r.players[r.turn];
   move(p,{action:'income',resource:'gold'});turns++;
   if(r.phase!=='battle')continue;
   for(let j=0;j<3;j++){
    const action=Object.entries(options(r,p,map).plays).find(([,v])=>v.length);
    if(!action)break;
    const [index,[target]]=action,[,row,slot]=target.split(':');
    move(p,{action:'play',index:+index,row,slot:+slot});plays++;
   }
   for(let j=0;j<8&&r.phase==='battle';j++){
    const action=Object.entries(options(r,p,map).attacks).find(([,v])=>v.length);
    if(!action)break;
    const [source,targets]=action,[row,slot]=source.split(':');
    const goal=targets.find(x=>x.split(':')[1]==='ruler')??targets[0];
    const [target,targetRow,targetSlot]=goal.split(':');
    move(p,{action:'attack',row,slot:+slot,target:+target,targetRow,targetSlot:+targetSlot});attacks++;
   }
   if(r.phase==='battle')move(p,{action:'end'});
   for(const x of r.players)for(const key of ['gold','faith','mana','influence'])
    assert.ok(x.game[key]>=0&&x.game[key]<=10,key);
  }
  assert.equal(r.phase,'finished','Игра не завершилась');
  assert.ok(r.players.filter(p=>p.game.hp>0).length<=1);
  completed++;
 }
 console.log(n+' игрока: '+completed+' завершённых партий движка.');
}
console.log(turns+' ходов, '+plays+' размещений и '+attacks+' атак.');
