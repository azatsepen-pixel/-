import fs from 'node:fs';
import assert from 'node:assert/strict';
import {initTable,tableAction,options,attackCheck} from './table.mjs';
import {stats} from './abilities.mjs';
import {tokens} from './tokens.mjs';

const cards=JSON.parse(fs.readFileSync(new URL('./cards.json',import.meta.url)));
const map=new Map([...cards,...tokens].map(c=>[c.id,c]));
function unit(id,hp){
 const [,atk,maxHp,def]=map.get(id).stats.split('/').map(Number);
 return {id,hp:hp??maxHp,maxHp,atk,baseAtk:atk,def,used:false,acted:false};
}
const obj=id=>{const [,hp,def]=map.get(id).stats.split('/').map(Number);return {id,hp,maxHp:hp,def};};
function setup(ruler='П-001'){
 const r={players:[ruler,'П-002','П-008'].map((ruler,i)=>({ruler,name:String(i),game:{
  gold:10,mana:10,faith:10,influence:10,hand:[],deck:['Ю-003','Ю-020','М-007','Ю-004','М-009','М-011'],
 }}))};
 initTable(r,map);r.phase='battle';return [r,...r.players];
}
const move=(r,p,b)=>tableAction(r,p,b,map);
const baseAttack={action:'attack',row:'front',slot:0,target:1,targetRow:'front',targetSlot:0};
function action(r,p,kind,choose=()=>true){
 const b=options(r,p,map).special.find(x=>x.kind===kind&&choose(x));assert.ok(b,kind);
 move(r,p,{action:'extra',...b});
}
function card(r,p,id,kind,choose=()=>true){
 const index=p.game.hand.push(id)-1;
 const b=options(r,p,map).extra[index].find(x=>x.kind===kind&&choose(x));
 assert.ok(b,id);move(r,p,{action:'extra',index,...b});
}
const tests=[];
function probe(ids,theme,title,fn){
 try{fn();tests.push({ids,theme,title,passed:true});}
 catch(e){tests.push({ids,theme,title,passed:false,reason:e.message.replaceAll('\n',' ')});}
}
probe('М-046','Пассивка','Сапоги позволяют атаковать юниту, размещённому в этом раунде',()=>{
 const [r,p,q]=setup();q.game.front[0]=unit('Ю-001');
 const index=p.game.hand.push('Ю-001')-1;
 move(r,p,{action:'play',index,row:'front',slot:0});
 assert.equal(p.game.front[0].used,true);
 card(r,p,'М-046','gear',x=>x.row==='front');
 assert.equal(p.game.front[0].used,false);
});
probe('М-046','Пассивка','Сапоги не дают вторую атаку уже действовавшему юниту',()=>{
 const [r,p,q]=setup();p.game.front[0]=unit('Ю-001');q.game.front[0]=unit('Ю-001');move(r,p,baseAttack);
 card(r,p,'М-046','gear',x=>x.row==='front');assert.equal(p.game.front[0].used,true);
});
probe('Р-061, Ю-036','Пассивка','Исильдур даёт другому служителю Алители +1 ЗЩТ',()=>{
 const [r,p]=setup('П-009');p.game.back[0]=unit('Р-061');p.game.front[0]=unit('Ю-036');
 const v=p.game.front[0];assert.equal(stats(p.game,v,'front',0,r.round,map).def,v.def+1);
});
probe('Р-061','Пассивка','Исильдур лечит непосредственно соседние ячейки',()=>{
 const [r,p]=setup('П-009');
 p.game.back=[unit('М-001',1),unit('Р-061'),unit('М-002',1),unit('М-003',1)];
 r.phase='income';move(r,p,{action:'income',resource:'gold'});
 const sequence=options(r,p,map).special;
 if(r.phase==='startEffects')for(const mode of ['alitel','isildur']) {
  const b=options(r,p,map).special.find(x=>x.mode?.startsWith(mode));
  if(b)move(r,p,{action:'extra',...b});
 }
 assert.equal(p.game.back[0].hp,p.game.back[0].maxHp);assert.equal(p.game.back[2].hp,p.game.back[2].maxHp);
 assert.equal(p.game.back[3].hp,2);
});
probe('Ю-061','Пассивка','При ярости 3+ соседние с целью враги получают 2 урона',()=>{
 const [r,p,q]=setup();p.game.front[0]=unit('Ю-061');p.game.front[0].rage=3;
 q.game.front=[unit('Ю-001',10),unit('Ю-026',12),unit('Ю-001',10),null];
 move(r,p,{...baseAttack,targetSlot:1});
 assert.deepEqual([q.game.front[0].hp,q.game.front[2].hp],[8,8]);
});
probe('Ю-061, Ю-049','Пассивка','Меркул предотвращает соседний урон от ярости Алдоса',()=>{
 const [r,p,q]=setup();p.game.front[0]=unit('Ю-061');p.game.front[0].rage=3;p.game.back[0]=unit('Ю-049');
 q.game.front=[unit('Ю-001',10),unit('Ю-026',12),unit('Ю-001',10),null];
 move(r,p,{...baseAttack,targetSlot:1});assert.deepEqual([q.game.front[0].hp,q.game.front[2].hp],[10,10]);
});
probe('М-058, М-045','Смена владельца','Уничтожение переманенного юнита кладёт экипировку в сброс её владельца',()=>{
 const [r,p,q]=setup();p.game.back[0]=unit('М-058');q.game.front[0]=unit('Ю-001');
 q.game.front[0].equipment=['М-045'];
 action(r,p,'alinaCharm',x=>x.target===1&&x.targetSlot===0&&x.mode==='0');
 q.game.front[0]={...unit('Ю-001'),atk:30};r.turn=1;
 move(r,q,{...baseAttack,target:0});
 assert.ok(q.game.discard.includes('М-045'),'Предмет оказался в сбросе игрока, который временно управлял юнитом');
 assert.ok(!p.game.discard.includes('М-045'));
 assert.ok(q.game.discard.includes('Ю-001'));
});
probe('З-056, М-034','Ограничение','Зеркало нельзя использовать дважды за раунд после обновления действия',()=>{
 const [r,p]=setup();p.game.back[0]={...unit('М-057'),equipment:['М-034'],attacked:true};
 p.game.buildings[0]=obj('З-056');action(r,p,'summonAbility',x=>x.mode==='М-034');
 action(r,p,'object',x=>x.mode==='refresh');
 assert.ok(!options(r,p,map).special.some(x=>x.kind==='summonAbility'&&x.mode==='М-034'));
 r.round++;assert.ok(options(r,p,map).special.some(x=>x.kind==='summonAbility'&&x.mode==='М-034'));
});
probe('Ю-040','Реакция','Самопожертвование переносит полный урон без ЗЩТ и недоступно второй раз',()=>{
 const [r,p,q]=setup();p.game.front[0]={...unit('Ю-001'),atk:6};q.game.back[0]={...unit('Ю-040',9),def:8};
 move(r,p,{...baseAttack,targetRow:'ruler'});assert.equal(r.phase,'sacrifice');
 action(r,q,'sacrifice',x=>x.row==='back');assert.equal(q.game.hp,30);assert.equal(q.game.back[0].hp,5);
 p.game.front[0].used=false;move(r,p,{...baseAttack,targetRow:'ruler'});
 assert.equal(r.phase,'battle');assert.equal(q.game.hp,26);
});
probe('Ю-060','Ограничение','Панцирь и поглощение восстанавливаются в следующем раунде',()=>{
 const [r,p,q]=setup();p.game.mana=10;q.game.mana=1;q.game.front[0]=unit('Ю-060');
 const u=q.game.front[0];card(r,p,'М-007','magic',x=>x.target===1);
 assert.deepEqual([u.hp,q.game.mana],[10,3]);
 card(r,p,'М-007','magic',x=>x.target===1);assert.deepEqual([u.hp,q.game.mana],[7,3]);
 r.round++;card(r,p,'М-007','magic',x=>x.target===1);assert.deepEqual([u.hp,q.game.mana],[7,5]);
});
probe('Р-051','Активный эффект карты','Порядок пяти карт Предвидения сохраняет шестую карту',()=>{
 const [r,p]=setup('П-008');
 p.game.deck=['Ю-001','Ю-002','Ю-003','Ю-004','Ю-005','Ю-006','Ю-007','Ю-008'];
 const before=[...p.game.deck].sort();
 card(r,p,'Р-051','highFaith');
 assert.deepEqual([...p.game.hand,...p.game.deck].sort(),before);
});
probe('С-056','Длительность','Роща наращивает ОЗ трижды, затем сохраняет рост',()=>{
 const [r,p]=setup();p.game.front[0]=unit('Ю-013');p.game.buildings[0]=obj('С-056');
 const max=p.game.front[0].maxHp;
 for(let i=0;i<4;i++){
  r.phase='income';move(r,p,{action:'income',resource:'gold'});
  while(r.phase==='startEffects'){
   const b=options(r,p,map).special[0];
   assert.ok(b);move(r,p,{action:'extra',...b});
  }
 }
 assert.equal(p.game.front[0].maxHp,max+3);
 p.game.buildings[0]=null;
 assert.equal(p.game.front[0].maxHp,max+3);
});
probe('С-060','Смена владельца','При захвате Склепа бонус ОЗ снимается и применяется к армии победителя',()=>{
 const [r,p,q]=setup();
 const own=unit('Ю-063'),other=unit('Ю-063');p.game.back[0]=own;q.game.back[0]=other;
 q.game.buildings[0]={...obj('С-060'),serial:1};p.game.front[0]={...unit('Ю-001'),atk:44};
 move(r,p,{action:'extra',...options(r,p,map).special.find(x=>x.kind==='buy')});
 assert.equal(other.maxHp,unit('Ю-063').maxHp+2);
 move(r,p,{...baseAttack,targetRow:'ruler'});
 assert.equal(own.maxHp,unit('Ю-063').maxHp+2);
 assert.equal(other.maxHp,unit('Ю-063').maxHp);
});
probe('З-055','Пассивка','Святилище предотвращает поражение только один раз за партию',()=>{
 const [r,p,q]=setup();p.game.front[0]={...unit('Ю-001'),atk:40};q.game.buildings[0]=obj('З-055');
 move(r,p,{...baseAttack,targetRow:'ruler'});assert.equal(q.game.hp,1);assert.equal(q.game.buildings[0],null);
 q.game.buildings[0]=obj('З-055');p.game.front[0].used=false;
 move(r,p,{...baseAttack,targetRow:'ruler'});assert.equal(q.game.hp,0);
});
probe('Ч-008','Активка','Можно выбрать каждого из четырёх обычных элементалей',()=>{
 for(const n of [1,2,3,4]){
  const [r,p]=setup();p.game.buildings[0]=obj('Ч-008');
  action(r,p,'object',x=>+x.mode===n&&x.targetRow==='front');
  assert.equal(p.game.front[0].id,'T-'+n);assert.equal(p.game.mana,6);
 }
});
probe('М-050, М-061','Реакция','Отмена после подавления сохраняет оплату обоих реакций',()=>{
 const [r,p,q,x]=setup();q.game.front[0]=unit('Ю-001');q.game.back[0]=unit('М-050');x.game.back[0]=unit('М-061');
 card(r,p,'М-007','magic',b=>b.target===1&&b.row==='front');
 assert.equal(r.phase,'reaction');action(r,q,'magicReaction',b=>b.mode==='reduce');assert.equal(r.phase,'reaction');
 action(r,x,'magicReaction',b=>b.mode==='cancel');assert.equal(r.phase,'battle');
 assert.deepEqual([q.game.mana,x.game.mana,p.game.mana,q.game.front[0].hp],[8,6,8,5]);
});
probe('С-059','Пассивка','Периодический доход не появляется сразу после размещения',()=>{
 const [r,p]=setup();p.game.mana=4;
 card(r,p,'С-059','build');
 assert.equal(p.game.mana,4);
});
probe('Ю-033, Д-001','Ограничение','Неподконтрольность сохраняет запрет на атаку правителя партнёра',()=>{
 const [r,p,q]=setup();p.game.front[0]=unit('Ю-033');q.game.buildings[0]=obj('З-005');
 r.pacts=[{id:'Д-001',a:0,b:1,expires:4}];
 for(const targetRow of ['ruler','building'])assert.throws(()=>attackCheck(r,p,{...baseAttack,targetRow},map),/пакт/i);
});
probe('М-058, З-027','Смена владельца','Дриада с Оберегом от сооружения теряет бонус при переманивании',()=>{
 const [r,p,q]=setup();p.game.back[0]=unit('М-058');q.game.front[0]=unit('Ю-013');q.game.buildings[0]=obj('З-027');
 action(r,p,'alinaCharm',x=>x.target===1&&x.mode==='0');
 assert.ok(p.game.front[0]);q.game.mana=10;r.turn=1;
 card(r,q,'М-007','magic',x=>x.target===0&&x.row==='front');
 assert.equal(p.game.front[0].hp,1);
});
probe('М-025','Эффект размещения','Совершенная иллюзия позволяет не призывать жетоны',()=>{
 const [r,p]=setup();move(r,p,{action:'play',index:p.game.hand.push('М-025')-1,row:'back',slot:0});
 const boxes=options(r,p,map).special;
 assert.ok(boxes.some(x=>x.kind==='alinaIllusions'&&x.mode==='')||
  [...p.game.front,...p.game.back].every(x=>x?.id!=='T-11'),
  'Два жетона призываются автоматически, выбор пропустить отсутствует');
});
probe('М-049','Эффект размещения','Морвенна может выбрать ровно одну иллюзию',()=>{
 const [r,p]=setup();move(r,p,{action:'play',index:p.game.hand.push('М-049')-1,row:'back',slot:0});
 action(r,p,'alinaIllusions',x=>x.mode==='front:0');
 assert.equal([...p.game.front,...p.game.back].filter(x=>x?.id==='T-11').length,1);
});
probe('Р-040, С-053','Смена владельца','Верность от сооружения защищает от постоянного переманивания',()=>{
 const [r,p,q]=setup();p.game.front[0]=unit('Р-040');q.game.front[0]=unit('Ю-001');q.game.buildings[0]=obj('С-053');
 assert.ok(!options(r,p,map).special.some(x=>x.kind==='permanentPreach'&&x.target===1));
});
probe('М-053, М-041','Ограничение','Безмолвие блокирует Некромантию II',()=>{
 const [r,p,q]=setup();q.game.back[0]=unit('М-041');
 card(r,p,'М-053','legacySpell',x=>x.target===1);r.turn=1;
 assert.ok(!options(r,q,map).special.some(x=>x.kind==='summonAbility'));
});
probe('М-044, М-046','Реакция','Неудержимость обходит запрет атаки, но не снимает темницу',()=>{
 const [r,p,q]=setup();p.game.front[0]=unit('Ю-001');q.game.front[0]={...unit('Ю-001'),equipment:['М-046']};
 card(r,p,'М-044','legacySpell',x=>x.target===1&&x.row==='front');r.turn=1;
 assert.equal(q.game.front[0].prison,true);
 assert.ok(options(r,q,map).attacks['front:0'].includes('0:front:0'));
});
probe('З-054, П-008','Активка','Захват Престола не обновляет уже потраченное восстановление',()=>{
 const [r,p,q]=setup('П-008');p.game.morgul={active:'sage',open:['sage'],spent:['sage'],restored:true,progress:{}};
 p.game.front[0]={...unit('Ю-001'),atk:40};q.game.buildings[0]=obj('З-054');
 move(r,p,{...baseAttack,targetRow:'ruler'});
 assert.ok(p.game.buildings.some(z=>z?.id==='З-054'));
 assert.ok(!options(r,p,map).special.some(x=>x.kind==='faceRestore'));
});
probe('Р-061','Пассивка','Исильдур не может атаковать чудо, если явно не атакует',()=>{
 const [r,p,q]=setup();p.game.back[0]=unit('Р-061');q.game.buildings[0]=obj('Ч-001');
 assert.throws(()=>attackCheck(r,p,{...baseAttack,row:'back',targetRow:'building'},map));
});
assert.deepEqual(tests.filter(t=>!t.passed),[]);
for(const t of tests)console.log((t.passed?'PASS':'FAIL')+' '+t.ids+' · '+t.title+(t.reason?' · '+t.reason:''));
console.log('SUMMARY '+JSON.stringify({tests:tests.length,passed:tests.filter(t=>t.passed).length,failed:tests.filter(t=>!t.passed).length}));




{
 const [r,p,q]=setup();
 p.game.back[0]=unit('М-058');q.game.front[0]=unit('Ю-001');
 q.game.front[0].equipment=['М-045'];
 action(r,p,'alinaCharm',x=>x.target===1&&x.targetSlot===0&&x.mode==='0');
 card(r,p,'М-046','gear',x=>x.row==='front'&&x.slot===0);
 q.game.front[0]={...unit('Ю-001'),atk:30};r.turn=1;
 move(r,q,{...baseAttack,target:0});
 assert.deepEqual(q.game.discard,['Ю-001','М-045']);
 assert.deepEqual(p.game.discard,['М-046']);
}
console.log('Снаряжение двух владельцев возвращается в два правильных сброса.');
