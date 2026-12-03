import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initTable, tableAction, options } from './table.mjs';
import { tokens } from './tokens.mjs';
import { canonicalId } from './objects.mjs';

const cards=JSON.parse(readFileSync(new URL('./cards.json',import.meta.url),'utf8'));
const map=new Map([...cards,...tokens].map(c=>[c.id,c]));
assert.equal(cards.length,333);
assert.equal(new Set(cards.map(c=>c.id)).size,333);
assert.equal(cards.filter(c=>c.type==='wonder').length,9);
assert.equal(canonicalId('Ч-007'),'С-056');
assert.equal(canonicalId('Ч-009'),'С-059');

function match(count) {
  const r={players:Array.from({length:count},(_,i)=>({
    name:'Игрок '+(i+1),ruler:i===0?'П-002':'П-004',
    game:{gold:10,faith:10,mana:10,influence:10,hand:[],deck:['Ю-002','Ю-002','Ю-002']},
  }))};
  initTable(r,map);
  return r;
}
const act=(r,p,b)=>tableAction(r,p,b,map);
function turn(r,p) {
  while(r.players[r.turn]!==p || r.phase==='battle') {
    const current=r.players[r.turn];
    if(r.phase==='income') act(r,current,{action:'income',resource:'gold'});
    act(r,current,{action:'end'});
  }
  act(r,p,{action:'income',resource:'gold'});
}
function build(r,p,id,slot) {
  p.game.hand.push(id);
  const index=p.game.hand.length-1;
  const choice=options(r,p,map).extra[index].find(x=>x.kind==='build'&&x.slot===slot);
  assert.ok(choice,id);
  act(r,p,{action:'extra',index,...choice});
}
function attacker(p,id='Ю-001') {
  p.game.front[0]={id,atk:35,baseAtk:35,def:0,hp:8,maxHp:8,used:false};
}
function hit(r,p,target,targetRow,targetSlot=0) {
  act(r,p,{action:'attack',row:'front',slot:0,target,targetRow,targetSlot});
}
function object(id,hp) {
  const [,maxHp,def]=map.get(id).stats.split('/').map(Number);
  return {id,hp:hp??maxHp,maxHp,def};
}

for(const count of [2,3,4]) {
  const r=match(count),[a,b]=r.players;
  turn(r,a);
  build(r,a,'Ч-003',0);
  build(r,a,'З-007',1);
  assert.equal(a.game.influence,3);
  turn(r,b);
  b.game.hand.push('Ч-003');
  const i=b.game.hand.length-1;
  assert.deepEqual(options(r,b,map).extra[i],[]);
  assert.throws(()=>act(r,b,{action:'extra',index:i,kind:'build',slot:0}),/Недопустимое/);
  attacker(b);
  hit(r,b,0,'building');
  assert.equal(a.game.buildings[0],null);
  assert.equal(a.game.territories,2);
  const rebuild=options(r,b,map).extra[i].find(x=>x.kind==='build');
  assert.ok(rebuild,'Уничтоженное чудо можно разместить заново');
  act(r,b,{action:'extra',index:i,...rebuild});
  assert.equal(b.game.buildings[0].id,'Ч-003');
  assert.equal(b.game.buildings[0].hp,8);
  assert.ok(a.game.discard.includes('Ч-003'));
  for(let n=0;n<3;n++)turn(r,a);
  assert.equal(a.game.buildings[1]?.id,'З-007');

  a.game.territories=4;
  a.game.buildings=[object('З-002'),object('З-019'),object('З-005'),object('З-014')];
  b.game.front.fill(null);
  b.game.territories=4;
  b.game.buildings=[{...object('С-056',5),starts:2},object('З-001'),object('З-005'),object('З-042')];
  attacker(a);
  assert.throws(()=>hit(r,a,1,'ruler'),/защищён/);
  hit(r,a,1,'building',3);
  attacker(a);
  hit(r,a,1,'ruler');
  assert.equal(a.game.territories,8);
  assert.equal(b.game.territories,0);
  assert.equal(a.game.buildings[4].id,'С-056');
  assert.equal(a.game.buildings[4].hp,5);
  assert.equal(a.game.buildings[4].starts,2);
  assert.deepEqual(a.game.buildings.slice(5,8),[null,null,null]);
  assert.ok(a.game.discard.includes('З-001'));
  assert.ok(a.game.discard.includes('З-005'));
  const restored=JSON.parse(JSON.stringify(r));
  assert.equal(restored.players[0].game.buildings[4].id,'С-056');
  if(count>2) {
    const challenger=r.players[2];
    turn(r,challenger);
    challenger.game.hand.push('С-056');
    const index=challenger.game.hand.length-1;
    assert.deepEqual(options(r,challenger,map).extra[index],[]);
  }
  console.log(count+' игрока: уникальность, уничтожение, повторное размещение и захват чудес, Защитники, Покои, сохранение состояния');
}

{
  const r=match(3),[a,b]=r.players;
  a.game.gold=0;
  a.game.territories=5;
  a.game.buildings=['С-044','С-055','З-005','З-038','З-037'].map(id=>object(id));
  turn(r,a);
  assert.equal(a.game.gold,7); // ordinary income 3 + periodic cap 4
  b.game.territories=3;
  b.game.buildings=[object('З-001',1),object('З-002'),object('Ч-001')];
  b.game.front[0]={id:'Ю-002',hp:10,maxHp:10,atk:2,baseAtk:2,def:1};
  attacker(a);
  assert.throws(()=>hit(r,a,1,'front'),/Защитник/);
  hit(r,a,1,'building');
  assert.equal(a.game.front[0].hp,7);
  attacker(a,'Ю-003');
  hit(r,a,1,'front');
  attacker(a);
  hit(r,a,1,'building',2);
  assert.equal(b.game.buildings[2],null);
}
{
  const r=match(2),[a]=r.players;
  turn(r,a);
  build(r,a,'З-007',0);
  turn(r,a);
  build(r,a,'З-005',1);
  assert.equal(a.game.influence,7);
}
console.log('Лимит дохода, доступность целей, Шипы и скидка проверены.');


for (const c of cards.filter(c=>['building','wonder'].includes(c.type))) {
  const r=match(2), [p]=r.players;
  turn(r,p);
  build(r,p,c.id,0);
  assert.equal(p.game.buildings[0].id,c.id);
}
for (const ruler of cards.filter(c=>c.id.startsWith('П-'))) {
  const r=match(2), [p]=r.players;
  p.ruler=ruler.id;
  turn(r,p);
  build(r,p,'З-042',0);
  assert.ok(options(r,p,map));
}
console.log('Все 94 сооружения и чуда размещаются, проверены основные действия всех 9 правителей.');
const allUnits=cards.filter(c=>/^[ЮРМ]-/.test(c.id)&&/^\d+\/\d+\/\d+\/\d+$/.test(c.stats));
for (const ruler of cards.filter(c=>c.id.startsWith('П-'))) {
  const r=match(2),[a,b]=r.players;
  b.ruler=ruler.id;
  turn(r,a);
  for (const c of allUnits) {
    attacker(a,c.id);
    if(c.id==='Ю-064')a.game.front[0].sealsRemoved=10;
    b.game.front.fill(null);
    b.game.buildings[0]=object('З-042');
    assert.ok(!options(r,a,map).attacks['front:0'].includes('1:ruler:0'),c.id+' '+ruler.id);
    b.game.buildings[0]=object('Ч-001');
    assert.equal(options(r,a,map).attacks['front:0'].includes('1:building:0'),c.id!=='Р-061',c.id+' '+ruler.id);
  }
}
console.log('Матрица целей: '+allUnits.length+' карт юнитов × 9 правителей.');
