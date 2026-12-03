import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tableAction,initTable,attackCheck,options} from './table.mjs';
import {objectStats,unitPrice,unitPlaced,objectWard,damageRuler,gearCost,barrier,verdictBonus,objectSpellDiscount} from './objects.mjs';
import {sweep} from './abilities.mjs';
import {recordFace} from './morgul.mjs';
import {tokens} from './tokens.mjs';
const cards=JSON.parse(readFileSync(new URL('./cards.json',import.meta.url)));
const {waterSpellIds}=JSON.parse(readFileSync(new URL('./rules.json',import.meta.url)));
const map=new Map([...cards,...tokens].map(c=>[c.id,waterSpellIds.includes(c.id)?{...c,waterSpell:true}:c]));
const failures=[],checked=new Set();
function probe(id,fn){
  checked.add(id);
  try{fn();console.log('PASS',id);}catch(e){failures.push(id);console.log('FAIL',id,e.message.replaceAll('\n',' '));}
}
const unit=(id,hp=6)=>({id,hp,maxHp:10,atk:5,baseAtk:5,def:1,used:false,acted:false});
const obj=(id,hp)=>{const [,maxHp,def]=map.get(id).stats.split('/').map(Number);return {id,hp:hp??maxHp,maxHp,def};};
function setup(id,ruler='П-001'){
  const r={players:[ruler,'П-002'].map((ruler,i)=>({ruler,name:String(i),game:{
    gold:4,faith:4,mana:4,influence:4,hand:[],deck:['Ю-001','Ю-002','Ю-003','М-008','М-009']
  }}))};
  initTable(r,map);
  const [a,b]=r.players,g=a.game;
  if(id)g.buildings[0]=obj(id);
  return {r,a,b,g,h:b.game};
}
const move=(r,p,action,b={})=>tableAction(r,p,{action,...b},map);
const income=(r,p)=>move(r,p,'income',{resource:'gold'});
const special=(r,p,predicate)=>{const b=options(r,p,map).special.find(predicate);assert.ok(b);move(r,p,'extra',b);};
function build(r,a,id,predicate=()=>true){
  const index=a.game.hand.push(id)-1;
  const b=options(r,a,map).extra[index].find(predicate);
  assert.ok(b);
  move(r,a,'extra',{index,...b});
}
const atk=(targetRow,targetSlot=0)=>({row:'front',slot:0,target:1,targetRow,targetSlot});
for(const [id,expected,round,lands] of [
  ['З-005',{gold:8}],['З-008',{gold:8}],['З-008',{mana:6},2],['З-013',{faith:7}],['З-014',{mana:6}],['З-015',{influence:6}],
  ['З-021',{gold:8,mana:6}],['З-037',{gold:9},1,3],['З-037',{gold:7},1,2],['З-038',{gold:8,faith:7}],
  ['Ч-003',{mana:6}],['Ч-004',{mana:6}],['Ч-008',{mana:6}],
])probe(id,()=>{
  const {r,a,g}=setup(id);r.round=round??1;g.territories=lands??1;income(r,a);
  for(const [k,n] of Object.entries(expected))assert.equal(g[k],n,k);
});
for(const [id,unitId,field,bonus,camp] of [
  ['З-003','Ю-003','atk',1],['З-024','Ю-004','def',1],['З-034','Ю-001','atk',1],
  ['З-044','М-058','def',1],['З-045','Ю-026','atk',1,'royal'],['З-051','Ю-001','def',1],
  ['З-053','Ю-063','atk',1],['З-053','Ю-063','def',1],['З-054','Р-002','atk',2],
  ['З-054','Р-002','def',1],['З-056','М-057','atk',2],['З-056','М-057','def',2],
])probe(id,()=>{
  const {r,g}=setup(id);g.front=[unit('Ю-001'),unit('Ю-003'),unit('Ю-020'),null];
  g.buildings[0].side=camp;
  assert.equal(objectStats(g,unit(unitId),'front',r.round,map)[field],bonus);
});
for(const [id,unitId,discount] of [
  ['З-009','Ю-001',1],['З-016','Ю-038',1],['З-022','Ю-001',1],['З-028','Ю-014',1],
  ['З-036','Ю-027',1],['З-044','М-058',1],['Ч-002','Ю-044',1],
])probe(id,()=>{
  const {g}=setup(id);g.front=[unit('Ю-001'),unit('Ю-003'),unit('Ю-020'),null];
  const c=map.get(unitId);
  assert.equal(unitPrice(g,c,1),Number(c.stats.split('/')[0])-discount);
});
for(const [id,rank] of [['З-001',1],['З-002',0],['З-019',0],['З-020',2],['З-033',2],['З-043',3],['З-051',3]])probe(id,()=>{
  const {r,a,b,g,h}=setup();income(r,a);g.front[0]=unit('Ю-001');g.front[0].atk=40;
  h.front[0]=unit('Ю-002');h.buildings[0]=obj(id);
  assert.throws(()=>attackCheck(r,a,atk('front'),map),/Защитник/);
  move(r,a,'attack',atk('building'));
  assert.equal(g.front[0].hp,6-rank);assert.equal(h.buildings[0],null);
});
for(const id of ['З-042','З-057'])probe(id,()=>{
  const {r,a,g,h}=setup();income(r,a);g.front[0]=unit('Ю-044');h.buildings[0]=obj(id);
  assert.throws(()=>attackCheck(r,a,atk('ruler'),map),/защищён/);
});
for(const [id,u,n] of [['З-027','Ю-012',1],['З-040','Ю-042',2],['З-053','М-057',2]])probe(id,()=>{
  assert.equal(objectWard(setup(id).g,unit(u),map),n);
});
for(const [id,n,round] of [['З-004',2],['З-010',1],['З-055',2],['Ч-001',2],['Ч-004',1,2]])probe(id,()=>{
  const {r,a,g}=setup(id);r.round=round??1;g.front[0]=unit('Ю-010');income(r,a);
  if(id==='З-010')special(r,a,b=>b.mode==='heal');
  assert.equal(g.front[0].hp,6+n);
});
probe('З-006',()=>{const {r,a,g}=setup('З-006');income(r,a);special(r,a,b=>b.kind==='buy');assert.equal(g.gold,6);assert.equal(g.territories,2);});
probe('З-007',()=>{const {r,a,g}=setup('З-007');g.territories=2;income(r,a);build(r,a,'З-005');assert.equal(g.influence,4);});
probe('З-011',()=>{const {r,a,g}=setup('З-011');income(r,a);special(r,a,b=>b.mode==='trade');assert.equal(g.gold,5);assert.equal(g.influence,6);});
probe('З-012',()=>{const {r,a,g,h}=setup();income(r,a);g.front[0]=unit('Ю-001');g.front[0].atk=40;h.buildings[0]=obj('З-012');move(r,a,'attack',atk('building'));assert.equal(h.gold,7);});
probe('З-017',()=>{const {r,a,g}=setup();income(r,a);build(r,a,'З-017');assert.deepEqual(g.hand,['М-009','М-008']);});
probe('З-018',()=>{const {r,a,g}=setup('З-018');g.territories=2;g.buildings[1]=obj('З-005',1);income(r,a);special(r,a,b=>b.mode==='repair');assert.equal(g.buildings[1].hp,3);});
for(const [id,dead] of [['З-023','Ю-027'],['Ч-006','Ю-014']])probe(id,()=>{
  const {g}=setup(id);g.front[0]=unit(dead,0);sweep(g,map);g.front[0]=unit(dead,0);sweep(g,map);
  assert.equal(g.gold,id==='З-023'?5:6);
});
probe('З-025',()=>{const {r,a,g}=setup();income(r,a);build(r,a,'З-025');assert.equal(g.votes,1);});
for(const [id,c] of [['З-026','Ю-010'],['З-035','Ю-026']])probe(id,()=>{
  const {g}=setup(id);const u=unit(c);unitPlaced(g,map.get(c),u);assert.equal(u.maxHp,11);assert.equal(u.hp,7);
  const v=unit(c);unitPlaced(g,map.get(c),v);assert.equal(v.maxHp,10);
});
probe('З-029',()=>{const {g}=setup('З-029');assert.equal(verdictBonus(g,1),2);assert.equal(verdictBonus(g,0),0);});
probe('З-030',()=>{const {r,a,g}=setup();g.front[0]=unit('Ю-001');income(r,a);build(r,a,'З-030');assert.equal(g.front[0].hp,8);});
probe('З-031',()=>{const {r,a,g}=setup('З-031');income(r,a);special(r,a,b=>b.mode==='trade');assert.equal(g.gold,9);assert.equal(g.mana,3);});
probe('З-032',()=>{const {r,a,g}=setup('З-032');income(r,a);assert.equal(r.phase,'startEffects');assert.equal(g.hand.length,0);});
probe('З-039',()=>{const {g}=setup('З-039');for(const id of waterSpellIds)assert.equal(objectSpellDiscount(g,map.get(id)),2);g.waterSpellPlayed=true;assert.equal(objectSpellDiscount(g,map.get('М-008')),0);});
for(const [id,mode,token,cost] of [['З-041','10','T-10',3],['Ч-008','1','T-1',4]])probe(id,()=>{
  const {r,a,g}=setup(id);income(r,a);const mana=g.mana;special(r,a,b=>b.mode===mode&&b.targetRow==='front');
  assert.equal(g.front[0].id,token);assert.equal(g.mana,mana-cost);
});
probe('З-046',()=>{const {g}=setup('З-046');const c=map.get('Ю-004'),u=unit(c.id);u.used=true;unitPlaced(g,c,u);assert.equal(u.used,false);});
probe('З-047',()=>{const {r,a,g}=setup('З-047');income(r,a);move(r,a,'play',{index:g.hand.push('Р-001')-1,row:'front',slot:0});assert.equal(g.votes,2);});
probe('З-048',()=>{const {r,a,g}=setup('З-048');g.buildings[1]=obj('З-004');g.front[0]=unit('Ю-001',1);income(r,a);assert.equal(g.front[0].hp,5);});
for(const [id,gear,discount] of [['З-049','М-045',2],['Ч-003','М-045',1]])probe(id,()=>{
  const {g}=setup(id);const c=map.get(gear);assert.equal(gearCost(g,c),Math.max(1,Number(c.stats.split('/')[0])-discount));
});
probe('З-050',()=>{const {r,a,g,h}=setup();income(r,a);h.buildings[0]=obj('З-050');h.back[0]=unit('М-002',8);g.hand=['М-007'];
  const b=options(r,a,map).extra[0].find(b=>b.row==='back');assert.ok(b);move(r,a,'extra',{index:0,...b});
  assert.equal(h.back[0].hp,7);assert.equal(barrier(h,'ruler'),2);
});
probe('З-052',()=>{const {r,a,g}=setup();g.influence=10;g.deck.push('М-007');income(r,a);build(r,a,'З-052',b=>b.mode?.includes(','));assert.equal(g.hand.length,3);assert.equal(objectSpellDiscount(g,map.get('М-008')),2);});
probe('З-054',()=>{const {r,a,g}=setup('З-054','П-008');recordFace(g,'cards',5);income(r,a);special(r,a,b=>b.kind==='faceSwitch');special(r,a,b=>b.kind==='faceUse');special(r,a,b=>b.kind==='faceRestore');assert.equal(g.morgul.spent.length,0);});
probe('З-055',()=>{const {r,g}=setup('З-055');damageRuler(g,90,r);assert.equal(g.hp,1);assert.equal(g.buildings[0],null);});
probe('З-056',()=>{const {r,a,g}=setup('З-056');income(r,a);g.front[0]=unit('Ю-063');g.front[0].used=true;g.front[0].attacked=true;special(r,a,b=>b.mode==='refresh');assert.equal(g.front[0].used,false);});
probe('З-057',()=>{const {r,a,g}=setup('З-057');g.buildings[0].hp=6;income(r,a);assert.equal(g.buildings[0].hp,8);damageRuler(g,4,r,{direct:true});assert.equal(g.hp,28);});
probe('Ч-005',()=>{const {r,g}=setup('Ч-005');damageRuler(g,3,r,{direct:true});damageRuler(g,3,r,{direct:true});assert.equal(g.hp,26);});
probe('З-009',()=>{const {g}=setup('З-009');const prior=map.get('Ю-021');unitPlaced(g,prior,unit(prior.id));
  const ordinary=map.get('Ю-001');assert.equal(unitPrice(g,ordinary,1),2);
});
probe('З-058',()=>{const {r,a,g}=setup();g.influence=10;income(r,a);build(r,a,'З-058',b=>b.mode==='back');assert.equal(g.front.length,4);assert.equal(g.back.length,5);});
const missing=cards.filter(c=>/^[ЗЧ]-/.test(c.id)&&!checked.has(c.id)).map(c=>c.id);
console.log(JSON.stringify({cards:checked.size,missing,failures:[...new Set(failures)]}));
assert.deepEqual(missing,[]);
if(failures.length)process.exitCode=1;
