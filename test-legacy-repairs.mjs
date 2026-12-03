import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initTable,options,tableAction,attackCheck} from './table.mjs';
import {tokens} from './tokens.mjs';
import {sweep,stats} from './abilities.mjs';
import {sealed} from './legacy.mjs';
const cards=JSON.parse(readFileSync(new URL('./cards.json',import.meta.url)));
const map=new Map([...cards,...tokens].map(c=>[c.id,c]));
const unit=(id,hp=8)=>({id,atk:4,baseAtk:4,def:1,hp,maxHp:10,used:false,acted:false});
function setup(){
  const r={players:Array.from({length:3},(_,i)=>({name:String(i),ruler:'П-002',game:{
    gold:10,faith:10,mana:10,influence:10,hand:[],deck:['Ю-001','М-007','М-008','М-009','Ю-003','Ю-004'],
  }}))};
  initTable(r,map);
  const [p,q]=r.players;
  move(r,p,'income',{resource:'mana'});
  q.game.front[0]=unit('Ю-001');
  return [r,p,q,p.game,q.game];
}
function move(r,p,action,b={}){tableAction(r,p,{action,...b},map);}
function action(r,p,kind,check=()=>true){
  const b=options(r,p,map).special.find(c=>c.kind===kind&&check(c));assert.ok(b,kind);
  move(r,p,'extra',b);
}
function card(r,p,id,kind,check=()=>true){
  const index=p.game.hand.push(id)-1;
  const b=options(r,p,map).extra[index].find(c=>c.kind===kind&&check(c));assert.ok(b,id);
  move(r,p,'extra',{index,...b});
}

{
 const [r,p,q,g,h]=setup();
 g.back[0]=unit('М-039');const u=unit('Ю-001'),v=unit('Ю-002');g.front[0]=u;g.front[1]=v;
 action(r,p,'legacyPortal',b=>b.mode==='front:0>front:1,front:1>front:0');
 assert.equal(g.front[0],v);assert.equal(g.front[1],u);assert.equal(g.mana,9);assert.equal(g.back[0].used,true);
 g.back[1]=unit('М-049');const first=g.deck.at(-1);
 action(r,p,'legacyFate',b=>b.mode==='0,1,2,3,4');
 assert.equal(g.hand.at(-1),first);assert.equal(g.mana,7);
 g.back[2]=unit('М-051');
 action(r,p,'legacySeal',b=>b.mode==='atk');assert.equal(stats(h,h.front[0],'front',0,r.round,map).atk,2);
 assert.equal(g.mana,5);
 g.back[3]=unit('М-057');
 action(r,p,'legacyHighMagic',b=>b.targetRow==='front');assert.equal(h.front[0].hp,2);assert.equal(g.mana,2);
}
{
 const [r,p,q,g,h]=setup();
 g.front[0]=unit('Ю-062');
 h.discard.push('Ю-001');
 action(r,p,'legacyRevive',b=>b.target===1&&b.targetSlot===1);
 assert.equal(g.front[1].id,'Ю-001');assert.equal(g.front[1].hp,3);assert.equal(h.discard.length,0);
 assert.equal(g.front[1].used,true);
 g.front[0].hp=0;sweep(g,map);assert.equal(g.front[0],null);
 move(r,p,'end');
 for(const x of r.players.slice(1)){move(r,x,'income',{resource:'gold'});move(r,x,'end');}
 move(r,p,'income',{resource:'gold'});assert.equal(g.front[0].id,'Ю-062');assert.equal(g.front[0].hp,5);
}
{
 const [r,p,q,g,h]=setup();
 move(r,p,'play',{index:g.hand.push('Ю-056')-1,row:'front',slot:0});
 action(r,p,'legacyHypnosis');assert.equal(h.front[0].hypnosis,true);
}
{
 const [r,p,q,g,h]=setup();
 move(r,p,'play',{index:g.hand.push('Ю-064')-1,row:'front',slot:0});
 const djinn=g.front[0];assert.ok(sealed(djinn));g.mana=10;
 card(r,p,'М-056','legacySpell',b=>b.slot===1);assert.equal(djinn.sealsRemoved,4);
 card(r,p,'М-007','magic');assert.equal(djinn.sealsRemoved,5);
 assert.throws(()=>attackCheck(r,p,{row:'front',slot:0,target:1,targetRow:'front',targetSlot:0},map),/не готов/);
 djinn.sealsRemoved=10;djinn.used=false;
 action(r,p,'legacyWish',b=>b.mode==='income');
 assert.equal(g.mana,3);
 assert.ok(!options(r,p,map).special.some(b=>b.kind==='legacyWish'));
}
{
 const [r,p,q,g,h]=setup();
 card(r,p,'М-044','legacySpell',b=>b.target===1);assert.ok(h.front[0].prison);
 g.mana=10;card(r,p,'М-053','legacySpell',b=>b.target===1);assert.ok(h.magicSilence);
 h.front[0].blessings=[{id:'М-010',def:2,ownStart:true},{id:'Р-005',def:2,expires:3}];
 g.mana=10;card(r,p,'М-043','legacySpell',b=>b.mode==='stripArmy'&&b.target===1);
 assert.equal(h.front[0].blessings.length,1);assert.equal(h.front[0].blessings[0].id,'Р-005');
}
{
 const [r,p,q,g,h]=setup();
 h.back[0]=unit('М-050');
 card(r,p,'М-007','magic');
 assert.equal(r.phase,'reaction');assert.equal(h.front[0].hp,8);
 assert.deepEqual(options(r,p,map).special,[]);
 action(r,q,'magicReaction',b=>b.mode==='reduce');
 assert.equal(h.mana,8);assert.equal(h.front[0].hp,8);assert.equal(r.phase,'battle');
}
for(const id of ['М-052','М-054','М-059','М-062','М-064']){
 const [r,p,q,g]=setup();g.back[0]=unit('М-002');
 card(r,p,id,'gear');assert.ok(g.back[0].equipment.includes(id),id);
 if(id==='М-064'){
   g.mana=10;g.discard.push('М-007');
   action(r,p,'legacyGrimoire');assert.ok(g.hand.includes('М-007'));assert.equal(g.mana,7);
 }
}
console.log('Проверены последствия новых действий старых карт, заклинаний и предметов.');

{
 const [r,p,q,g]=setup();
 g.back[0]=unit('М-002');
 g.back[0].equipment=['М-064'];
 g.discard.push('М-007','М-007');
 action(r,p,'legacyGrimoire',b=>b.mode==='0');
 g.mana=10;
 const index=g.hand.indexOf('М-007');
 const play=options(r,p,map).extra[index].find(b=>b.kind==='magic');
 move(r,p,'extra',{index,...play});
 g.grimoireUsed=false;
 const eligible=options(r,p,map).special.filter(b=>b.kind==='legacyGrimoire');
 assert.equal(eligible.length,1);
 assert.equal(eligible[0].mode,'0');
}
{
 const [r,p,q,g]=setup();
 g.front[0]=unit('Ю-064');g.front[0].sealsRemoved=10;g.front[0].used=true;
 action(r,p,'legacyWish',b=>b.mode==='income');
 assert.ok(g.front[0].wishUsed);
}
console.log('Лимит возврата соблюдается для физической копии, а желание доступно после обычной атаки.');
