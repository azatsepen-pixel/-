import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initTable, tableAction, options} from './table.mjs';
import {damageRuler} from './objects.mjs';
import {tokens} from './tokens.mjs';
const cards=JSON.parse(readFileSync(new URL('./cards.json',import.meta.url)));
const map=new Map([...cards,...tokens].map(c=>[c.id,c]));
const unit=(id,hp=8)=>({id,atk:10,baseAtk:10,def:0,hp,maxHp:10,used:false});
const obj=(id,hp)=>{const [,maxHp,def]=map.get(id).stats.split('/').map(Number);return {id,hp:hp??maxHp,maxHp,def};};
function make(defendingRuler='П-001'){
 const r={players:['П-002',defendingRuler].map(ruler=>({ruler,game:{gold:5,faith:5,mana:5,influence:5,hand:[],deck:['Ю-002','Ю-003','Ю-002']}}))};
 initTable(r,map);
 return [r,...r.players];
}
const income=(r,p)=>tableAction(r,p,{action:'income',resource:'gold'},map);
const result=[];
function probe(name, fn) {
 try{fn();result.push(['PASS',name]);}catch(e){result.push(['FAIL',name,e.message]);}
}
probe('Восстановление II ограничено максимумом ОЗ',()=>{
 const [r,a]=make(); a.game.buildings[0]=obj('З-057',19); income(r,a);
 assert.equal(a.game.buildings[0].hp,20);
});
probe('При размещении периодический доход не начисляется',()=>{
 const [r,a]=make();income(r,a);
 a.game.hand.push('З-005');
 const index=a.game.hand.length-1,choice=options(r,a,map).extra[index][0],before=a.game.gold;
 tableAction(r,a,{action:'extra',index,...choice},map);
 assert.equal(a.game.gold,before);
});
probe('Третьего Защитника нельзя разместить',()=>{
 const [r,a]=make(); a.game.territories=3;a.game.buildings=[obj('З-001'),obj('З-002'),null];income(r,a);
 a.game.hand.push('З-019');const index=a.game.hand.length-1;
 assert.deepEqual(options(r,a,map).extra[index],[]);
 assert.throws(()=>tableAction(r,a,{action:'extra',index,kind:'build',slot:2},map),/Недопустимое/);
});
probe('М-009 воспринимает сооружение и исключает чудо',()=>{
 const [r,a,b]=make(); b.game.territories=2;b.game.buildings=[obj('З-002'),obj('Ч-003')];income(r,a);
 a.game.hand.push('М-009');
 const slots=options(r,a,map).extra[a.game.hand.length-1].filter(x=>x.kind==='magicBuilding').map(x=>x.slot);
 assert.deepEqual(slots,[0]);
});
probe('Покои блокируют обычную атаку летающего юнита',()=>{
 const [r,a,b]=make(); b.game.buildings[0]=obj('З-042');income(r,a);
 a.game.front[0]=unit('Ю-044');
 assert.throws(()=>tableAction(r,a,{action:'attack',row:'front',slot:0,target:1,targetRow:'ruler',targetSlot:0},map),/защищён/);
});
probe('Редания доступна для атаки без переднего ряда и Покоя',()=>{
 const [r,a,b]=make('П-003');income(r,a);a.game.front[0]=unit('Ю-001');a.game.front[0].atk=80;
 tableAction(r,a,{action:'attack',row:'front',slot:0,target:1,targetRow:'ruler',targetSlot:0},map);
 assert.equal(b.game.hp,0);
});
probe('З-048 усиливает первое исцеление от З-004 на 2 ОЗ',()=>{
 const [r,a]=make();a.game.buildings=[obj('З-004'),obj('З-048')];a.game.front[0]=unit('Ю-001',1);income(r,a);
 assert.equal(a.game.front[0].hp,5);
});
probe('З-010 разрешается до обязательного добора',()=>{
 const [r,a]=make();a.game.buildings[0]=obj('З-010');a.game.front[0]=unit('Ю-001',1);income(r,a);
 assert.ok(options(r,a,map).special.some(x=>x.mode==='heal'));assert.equal(a.game.hand.length,0);
});
probe('Первый прямой урон в раунде, но не атака, уменьшается Ледником',()=>{
  const [r,a]=make();a.game.buildings[0]=obj('Ч-005');
  damageRuler(a.game,4,r); assert.equal(a.game.hp,26);
  damageRuler(a.game,4,r,{direct:true}); assert.equal(a.game.hp,24);
  damageRuler(a.game,4,r,{direct:true}); assert.equal(a.game.hp,20);
  r.round++;damageRuler(a.game,4,r,{direct:true});assert.equal(a.game.hp,18);
});
probe('Два эффекта объектов можно упорядочить до добора',()=>{
  const [r,a]=make(); a.game.buildings=[obj('З-010'),obj('З-004')];a.game.front[0]=unit('Ю-001',1);
  income(r,a);assert.equal(r.phase,'startEffects');assert.equal(a.game.hand.length,0);
  const act=(b)=>tableAction(r,a,{action:'extra',...b},map);
  act(options(r,a,map).special.find(c=>c.slot===0));
  act(options(r,a,map).special.find(c=>c.mode==='heal'));
  assert.equal(a.game.front[0].hp,4);assert.equal(a.game.hand.length,1);assert.equal(r.phase,'battle');
});
for(const [status,name,message] of result)console.log(status+' '+name+(message?' → '+message.replaceAll('\n',' '):''));

if(result.some(([status])=>status==='FAIL'))process.exitCode=1;
