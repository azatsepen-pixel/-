import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tableAction, initTable, options} from './table.mjs';
import {stats, ability} from './abilities.mjs';
import {recordFace} from './morgul.mjs';
import {tokens} from './tokens.mjs';

const catalog=JSON.parse(readFileSync(new URL('./cards.json',import.meta.url)));
const map=new Map([...catalog,...tokens].map(c=>[c.id,c]));
const unit=(id,hp=8)=>({id,hp,maxHp:10,atk:4,baseAtk:4,def:1,used:false});
const obj=id=>({id,hp:10,maxHp:10,def:2});
function setup(count=2,ruler='П-008'){
  const r={players:Array.from({length:count},(_,i)=>({name:String(i),ruler:i?'П-002':ruler,
    game:{gold:10,faith:10,mana:10,influence:10,hand:[],deck:Array(7).fill('Ю-002')}}))};
  initTable(r,map);
  return [r,...r.players];
}
function move(r,p,action,b={}){
  tableAction(r,p,{action,...b},map);
}
function select(r,p,kind,mode){
  const choice=options(r,p,map).special.find(x=>x.kind===kind&&x.mode===mode);
  assert.ok(choice,kind+' '+mode);
  move(r,p,'extra',choice);
}
for(const [face,counter,threshold] of [
  ['conqueror','kills',3],['judge','verdicts',3],['sage','cards',5],
  ['lord','conversions',2],['unyielding','healthLost',10],['punisher','servantsLost',3],
]){
  const [r,p,q]=setup(3);
  recordFace(p.game,counter,threshold-1);
  assert.ok(!p.game.morgul.open.includes(face));
  recordFace(p.game,counter);
  assert.ok(p.game.morgul.open.includes(face));
  move(r,p,'income',{resource:'gold'});
  p.game.front[0]=unit('Ю-035',8);
  q.game.front[0]=unit('Ю-001',8);
  select(r,p,'faceSwitch',face);
  if(face==='conqueror')assert.equal(stats(p.game,p.game.front[0],'front',0,1,map).atk,6);
  if(face==='unyielding'){p.game.hp=18;assert.equal(stats(p.game,p.game.front[0],'front',0,1,map).def,3);}
  if(face==='sage')p.game.faith=5;
  select(r,p,'faceUse',face);
  assert.ok(p.game.morgul.spent.includes(face));
  assert.ok(!options(r,p,map).special.some(x=>x.kind==='faceUse'));
  switch(face){
    case 'conqueror':assert.equal(stats(p.game,p.game.front[0],'front',0,1,map).atk,9);break;
    case 'unyielding':assert.equal(p.game.hp,26);assert.equal(stats(p.game,p.game.front[0],'front',0,1,map).def,5);break;
    case 'sage':assert.equal(p.game.hand.length,4);assert.equal(p.game.faith,9);break;
    case 'lord':assert.equal(q.game.front[0],null);assert.equal(p.game.front[1].id,'Ю-001');break;
    case 'judge':assert.equal(ability(q.game.front[0],map),'');break;
    case 'punisher':assert.equal(q.game.front[0].hp,5);break;
  }
  p.game.buildings[0]=obj('З-054');
  select(r,p,'faceRestore',face);
  select(r,p,'faceUse',face==='judge'||face==='lord'? (q.game.front[1]=unit('Ю-002'),face):face);
  assert.ok(!options(r,p,map).special.some(x=>x.kind==='faceRestore'));
}
{
  const [r,p,q]=setup(2,'П-009');
  p.game.front[0]=unit('Ю-013',1);
  p.game.front[0].burn=2;
  q.game.front[0]=unit('Ю-002');
  p.game.buildings[0]=obj('З-010');
  move(r,p,'income',{resource:'gold'});
  assert.equal(p.game.hand.length,0);
  assert.ok(!options(r,p,map).special.some(x=>x.mode==='regenerate'));
  select(r,p,'startNamed','aliteli');
  select(r,p,'startObject',undefined);
  select(r,p,'object','heal');
  assert.equal(p.game.hand.length,1);
  assert.equal(p.game.front[0].hp,2);
  p.game.front[0]=unit('Ю-052',5);
  p.game.front[0].poison=2;
  move(r,p,'end');
  assert.equal(r.phase,'endEffects');
  select(r,p,'turnUnit','idle');
  assert.equal(p.game.front[0].hp,5);
  assert.equal(r.turn,1);
}
{
  const [r,p,q]=setup();
  move(r,p,'income',{resource:'gold'});
  p.game.buildings[0]=obj('З-039');
  p.game.mana=5;
  q.game.front[0]=unit('Ю-001');
  const prior=map.get('М-007');
  map.set(prior.id,{...prior,waterSpell:true}); // Synthetic annotation for price testing.
  p.game.hand=['М-007','М-007'];
  const cast=()=>move(r,p,'extra',{index:0,...options(r,p,map).extra[0].find(x=>x.kind==='magic')});
  cast();assert.equal(p.game.mana,4);
  cast();assert.equal(p.game.mana,2);
  map.set(prior.id,prior);
}
console.log('Моргул: шесть условий, шесть активных эффектов, восстановление заряда; порядок фаз и скидка по явной метке.');


{
  const [r,p,q,x]=setup(3);
  move(r,p,'income',{resource:'gold'});
  q.game.front[0]=unit('Ю-001');
  x.game.front[0]=unit('Ю-002');
  const base=map.get('Ю-002');
  map.set(base.id,{...base,ability:'Неудержимость'});
  p.game.hand=['М-030'];
  const available=options(r,p,map).extra[0];
  assert.equal(available.length,3);
  assert.throws(()=>move(r,p,'extra',{kind:'magic',index:0,mode:'1:front:0,1:front:0'}),/Недопустимое/);
  const two=available.find(choice=>choice.mode.includes(','));
  move(r,p,'extra',{index:0,...two});
  assert.equal(q.game.front[0].frozen,true);
  assert.equal(x.game.front[0].frozen,undefined);
  assert.ok(q.game.front[0].immobilized&&x.game.front[0].immobilized);
  map.set(base.id,base);
}
console.log('М-030: две цели, защита от повторного выбора и проверка Неудержимости.');

{
  const {waterSpellIds}=JSON.parse(readFileSync(new URL('./rules.json',import.meta.url)));
  assert.deepEqual(waterSpellIds,['М-008','М-030']);
  for(const id of waterSpellIds)map.set(id,{...map.get(id),waterSpell:true});
  for(const order of [waterSpellIds,[...waterSpellIds].reverse()]){
    const [r,p,q]=setup();
    p.game.buildings[0]=obj('З-039');
    move(r,p,'income',{resource:'gold'});
    q.game.front[0]=unit('Ю-001');
    p.game.mana=10;
    p.game.hand=[...order];
    for(const [i,id] of order.entries()){
      const start=p.game.mana;
      const choice=options(r,p,map).extra[0].find(x=>x.kind==='magic');
      assert.ok(choice);
      move(r,p,'extra',{index:0,...choice});
      assert.equal(start-p.game.mana,Math.max(1,Number(map.get(id).stats)-(i===0?2:0)));
    }
    move(r,p,'end');
    move(r,q,'income',{resource:'gold'});
    move(r,q,'end');
    move(r,p,'income',{resource:'gold'});
    assert.equal(p.game.waterSpellPlayed,undefined);
  }
}
console.log('З-039: утверждённые М-008 и М-030 в обоих порядках, минимум 1 мана и сброс скидки на следующем ходу.');
