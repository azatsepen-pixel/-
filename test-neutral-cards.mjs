import fs from 'node:fs';
import assert from 'node:assert/strict';
import {initTable,options,tableAction} from './table.mjs';
import {canInclude} from './factions.mjs';
import {tokens} from './tokens.mjs';
import {isAliteliServant} from './objects.mjs';
import {isMorgulServant} from './morgul.mjs';
import {stats} from './abilities.mjs';
const cards=JSON.parse(fs.readFileSync(new URL('./cards.json',import.meta.url)));
const map=new Map([...cards,...tokens].map(c=>[c.id,c]));
const neutral=cards.filter(c=>c.neutral);
assert.equal(neutral.length,60);
function unit(id,hp=4){
 const [,atk,maxHp,def]=map.get(id).stats.split('/').map(Number);
 return {id,atk,baseAtk:atk,maxHp,def,hp,acted:false,used:false};
}
function setup(){
 const r={players:['П-001','П-004'].map(ruler=>({ruler,game:{gold:10,faith:10,mana:10,influence:10,deck:['Ю-001','Ю-002','Ю-003'],hand:[]}}))};
 initTable(r,map);r.phase='battle';
 const [p,q]=r.players;
 p.game.front[0]=unit('Ю-001',1);
 p.game.front[1]=unit('Ю-001',2);
 p.game.front[0].burn=2;p.game.front[0].poison=2;
 q.game.front[0]=unit('Ю-001',5);q.game.front[1]=unit('Ю-001',5);
 return {r,p,q,g:p.game,e:q.game};
}
const unitCards=neutral.filter(c=>c.stats.includes('/'));
const expected={
 'М-065':({e})=>assert.equal(e.front[0].burn,1),
 'М-066':({g})=>assert.equal(g.front[0].hp,3),
 'М-067':({g})=>assert.equal(g.front[0].blessings[0].ward,1),
 'М-068':({g})=>assert.equal(g.deck.at(-1),'Ю-002'),
 'М-069':({g})=>{assert.equal(g.front[0],null);assert.equal(g.front[2].hp,1);},
 'М-070':({e})=>assert.equal(e.front[0].hp,2),
 'М-071':({g})=>assert.equal(g.front[0].blessings[0].def,2),
 'М-072':({g})=>{assert.equal(g.front[0].poison,undefined);assert.equal(g.front[0].burn,undefined);},
 'М-073':({g})=>{assert.equal(g.front[0].hp,2);assert.equal(g.front[1].hp,1);},
 'М-074':({e})=>assert.deepEqual(e.front.slice(0,2).map(u=>u.hp),[2,2]),
 'Р-077':({g})=>assert.equal(g.front[0].blessings[0].def,1),
 'Р-078':({g})=>{assert.equal(g.front[0].hp,3);assert.equal(g.front[0].poison,undefined);},
 'Р-079':({g})=>{assert.equal(g.gold,10);assert.equal(g.influence,10);},
 'Р-080':({g})=>assert.equal(g.front[0].blessings[0].loyalty,true),
 'Р-081':({e})=>assert.equal(e.front[0].hp,3),
 'Р-082':({g})=>assert.deepEqual(g.front.slice(0,2).map(u=>u.hp),[3,4]),
 'Р-083':({g})=>assert.deepEqual(g.front.slice(0,2).map(u=>u.blessings[0].ward),[1,1]),
 'Р-084':({g})=>assert.deepEqual([g.front[0].blessings[0].ward,g.front[0].blessings[0].def],[2,2])
};
for(const card of neutral){
 for(const ruler of cards.filter(c=>c.id.startsWith('П-')))assert.ok(canInclude(card,ruler.id),card.id+' / '+ruler.id);
 const fixture=setup(),{r,p,g}=fixture;
 g.hand=[card.id];
 const o=options(r,p,map);
 if(unitCards.includes(card)){
  const [,row,slot]=o.plays[0][0].split(':');
  tableAction(r,p,{action:'play',index:0,row,slot:+slot},map);
  const u=g[row][slot], [,atk,hp,def]=card.stats.split('/').map(Number);
  assert.deepEqual([u.atk,u.hp,u.def],[atk,hp,def],card.id);
  if(card.id==='Р-072')assert.equal(stats(g,u,row,+slot,r.round,map).def,def+1);
  if(card.id==='М-076'||card.id==='Р-065'){
   const choice=options(r,p,map).special.find(x=>x.kind==='namedPlacement'&&x.mode!=='skip');
   tableAction(r,p,{action:'extra',...choice},map);
   if(card.id==='М-076')assert.ok(g.front.some(u=>u?.id==='T-11'));
   else assert.equal(g.front[0].hp,2);
  }
  if(card.id==='М-079'||card.id==='М-082'){
   u.used=false;
   const choice=options(r,p,map).special.find(x=>x.kind==='summonAbility');
   assert.ok(choice,card.id);
   tableAction(r,p,{action:'extra',...choice},map);
   assert.ok(g.front.some(v=>v?.id===(card.id==='М-079'?'T-1':'T-12')));
  }
 }else{
  const choice=o.extra[0].find(x=>card.id==='М-068'?x.mode==='swap':['Р-082','Р-083'].includes(card.id)?x.mode.includes(','):true);
  assert.ok(choice,card.id);
  tableAction(r,p,{action:'extra',index:0,...choice},map);
  expected[card.id](fixture);
  assert.ok(g.discard.includes(card.id),card.id);
 }
 assert.equal(g.played,1,card.id);
}
assert.ok(isAliteliServant('Р-073'));
assert.ok(isMorgulServant('Р-074'));
console.log('60 нейтральных карт × 9 правителей; характеристики всех юнитов, эффекты 18 разовых карт и новые именные взаимодействия.');
