import fs from 'node:fs';
import assert from 'node:assert/strict';
import {initTable,tableAction,options,attackCheck} from './table.mjs';
import {stats} from './abilities.mjs';
import {tradeRound,cleanPacts} from './diplomacy.mjs';
import {manaSphere} from './objects.mjs';
import {recordFace} from './morgul.mjs';
import {tokens} from './tokens.mjs';
const cards=JSON.parse(fs.readFileSync(new URL('./cards.json',import.meta.url)));
const rules=JSON.parse(fs.readFileSync(new URL('./rules.json',import.meta.url)));
const wet=new Set(rules.waterSpellIds);
const map=new Map([...cards,...tokens].map(c=>[c.id,wet.has(c.id)?{...c,waterSpell:true}:c]));
function unit(id,more={}){const [,atk,hp,def]=map.get(id).stats.split('/').map(Number);return {id,atk,baseAtk:atk,hp,maxHp:hp,def,used:false,acted:false,...more};}
function building(id,more={}){const [,hp,def]=map.get(id).stats.split('/').map(Number);return {id,hp,maxHp:hp,def,...more};}
function setup(ruler='П-001',n=3){
 const r={players:Array.from({length:n},(_,i)=>({name:'Игрок '+i,ruler:i?'П-002':ruler,game:{
   gold:8,mana:10,faith:10,influence:10,hand:[],deck:['Ю-003','Ю-004','М-007','М-008','М-009','Ю-020','М-011'],
 }}))};initTable(r,map);r.phase='battle';return [r,...r.players];
}
const move=(r,p,b)=>tableAction(r,p,b,map);
const at=(p,r,row='front',slot=0)=>stats(p.game,p.game[row][slot],row,slot,r.round,map);
function special(r,p,kind,filter=()=>true){const b=options(r,p,map).special.find(c=>c.kind===kind&&filter(c));assert.ok(b,kind);move(r,p,{action:'extra',...b});}
function card(r,p,id,group='extra',filter=()=>true){const index=p.game.hand.push(id)-1;const b=options(r,p,map)[group][index].find(filter);assert.ok(b,id);move(r,p,{action:group==='events'?'event':'extra',index,...b});return b;}
const attack=(r,p,extra={})=>move(r,p,{action:'attack',row:'front',slot:0,target:1,targetRow:'front',targetSlot:0,...extra});
function chooseStart(r,p){
 while(r.phase==='startEffects'){const b=options(r,p,map).special[0];assert.ok(b,'Нет обязательной цели');move(r,p,{action:'extra',...b});}
}
const results=[];
function test(type,ids,title,fn){try{fn();results.push({type,ids,title,ok:true});}catch(e){results.push({type,ids,title,ok:false,detail:e.message.replaceAll('\n',' ')});}}
test('Юниты','Ю-040 / П-001','Самопожертвование принимает полный рассчитанный урон только один раз за раунд',()=>{
 const [r,a,b]=setup();a.game.front[0]=unit('Ю-001',{atk:6});b.game.back[0]=unit('Ю-040',{hp:8,def:10});
 attack(r,a,{targetRow:'ruler'});assert.equal(r.phase,'sacrifice');
 special(r,b,'sacrifice',c=>c.row==='back');assert.deepEqual([b.game.hp,b.game.back[0].hp],[30,4]);
 a.game.front[0].used=false;attack(r,a,{targetRow:'ruler'});assert.equal(b.game.hp,26);
});
test('Юниты','Ю-040 / Ю-026','Первым атаковать требуется допустимого Стража',()=>{
 const [r,a,b]=setup();a.game.front[0]=unit('Ю-001');b.game.front[0]=unit('Ю-036');b.game.front[1]=unit('Ю-001');
 assert.throws(()=>attackCheck(r,a,{row:'front',slot:0,target:1,targetRow:'front',targetSlot:1},map),/Страж/);
});
test('Юниты','Ю-060 / М-007','Панцирь и поглощение раз за раунд, без возврата цены заклинания',()=>{
 const [r,a,b]=setup();b.game.mana=1;b.game.front[0]=unit('Ю-060');const u=b.game.front[0],initial=u.hp;
 card(r,a,'М-007','extra',c=>c.target===1);assert.equal(u.hp,initial);assert.equal(b.game.mana,3);assert.equal(a.game.mana,8);
 card(r,a,'М-007','extra',c=>c.target===1);assert.equal(u.hp,initial-3);assert.equal(b.game.mana,3);
});
test('Заклинания','М-032','Обмен двух союзников при занятых ячейках',()=>{
 const [r,a]=setup();a.game.front=['Ю-001','Ю-002','Ю-004','Ю-005'].map(id=>unit(id));
 a.game.back=['М-001','М-002','М-039','М-025'].map(id=>unit(id));a.game.hand=['М-032'];
 const choices=options(r,a,map).extra[0];
 const swap=choices.find(c=>c.kind==='riftMove'&&c.mode==='front:0>front:1,front:1>front:0');
 assert.ok(swap,'Сервер не предлагает обмен при заполненных рядах');
 const first=a.game.front[0],second=a.game.front[1];
 first.used=true;first.acted=true;
 move(r,a,{action:'extra',index:0,...swap});
 assert.equal(a.game.front[0],second);
 assert.equal(a.game.front[1],first);
 assert.equal(first.used,true);assert.equal(second.used,false);
 assert.equal(a.game.mana,6);
});
test('Заклинания','М-029','Цепная молния задевает цель и обоих соседей',()=>{
 const [r,a,b]=setup();b.game.front=Array.from({length:4},()=>unit('Ю-001',{hp:10,maxHp:10}));
 card(r,a,'М-029','extra',c=>c.target===1&&c.slot===1&&c.row==='front');
 assert.deepEqual(b.game.front.map(x=>x.hp),[8,6,8,10]);
});
test('Заклинания','М-009 / Ч-001','Урон по сооружениям не выбирает чудо',()=>{
 const [r,a,b]=setup();b.game.territories=2;
 b.game.buildings=[building('З-005'),building('Ч-001')];a.game.hand=['М-009'];
 assert.deepEqual(options(r,a,map).extra[0].filter(c=>c.kind==='magicBuilding'&&c.target===1).map(c=>c.slot),[0]);
});
test('Снаряжение','М-046','Свежий юнит становится готов, использованный сохраняет расход действия',()=>{
 for(const acted of [false,true]){
   const [r,a]=setup();const u=unit('Ю-001',{summonedRound:r.round,acted,used:true});a.game.front[0]=u;
   card(r,a,'М-046','extra',c=>c.row==='front');assert.equal(u.used,acted);
 }
});
test('Снаряжение','М-035 / М-043','Снятие проклятия отправляет предмет в сброс и сохраняет носителя',()=>{
 const [r,a]=setup();const u=unit('М-001',{equipment:['М-035']});a.game.back[0]=u;
 card(r,a,'М-043','extra',c=>c.mode==='М-035');
 assert.ok(!u.equipment.includes('М-035'));assert.ok(a.game.discard.includes('М-035'));assert.equal(a.game.back[0],u);
});
test('Снаряжение','М-063','Пятый заряд даёт бесплатное заклинание, затем заряды обнуляются',()=>{
 const [r,a,b]=setup();a.game.back[0]=unit('М-001',{equipment:['М-063']});a.game.mana=0;a.game.sphereCharges=5;b.game.front[0]=unit('Ю-001');
 assert.ok(manaSphere(a.game));
 card(r,a,'М-007','extra',c=>c.target===1);
 assert.deepEqual([a.game.mana,a.game.sphereCharges,b.game.front[0].hp],[0,0,2]);
});
test('Религия','Р-016 / З-005','Разрушение служителя может выбирать допустимые сооружения',()=>{
 const [r,a,b]=setup();a.game.front[0]=unit('Р-016');b.game.buildings[0]=building('З-005');
 const choices=options(r,a,map).special.filter(c=>c.kind==='unitDestruction');
 const action=choices.find(c=>c.target===1&&c.targetRow==='building');
 assert.ok(action,'Вражеское сооружение не предлагается как цель');
 b.game.buildings[0].hp=1;b.game.buildings[1]=building('Ч-001');
 assert.ok(!options(r,a,map).special.some(c=>c.kind==='unitDestruction'&&c.target===1&&c.targetSlot===1));
 move(r,a,{action:'extra',...action});
 assert.equal(b.game.buildings[0],null);
 assert.equal(b.game.territories,2);
 assert.equal(a.game.faith,9);
 assert.equal(a.game.front[0].used,false);
});
test('Религия','Р-061 / Ю-036','Аура Исильдура даёт защиту другому служителю и пропадает после его ухода',()=>{
 const [r,a]=setup('П-009');a.game.front[0]=unit('Ю-036');const base=at(a,r).def;a.game.back[0]=unit('Р-061');
 assert.equal(at(a,r).def,base+1);a.game.back[0]=null;assert.equal(at(a,r).def,base);
});
test('Религия','Р-064 / П-008','Лики Нисхождения не тратят заряд ликa правителя',()=>{
 const [r,a]=setup('П-008');recordFace(a.game,'cards',5);special(r,a,'faceSwitch',b=>b.mode==='sage');
 card(r,a,'Р-064');special(r,a,'descentFace',b=>b.mode==='sage');
 assert.ok(!a.game.morgul.spent.includes('sage'));assert.ok(options(r,a,map).special.some(x=>x.kind==='faceUse'&&x.mode==='sage'));
});
test('События','С-006 / М-046','Неудержимость сапог защищает от пропуска атаки',()=>{
 const [r,a,b]=setup();const u=unit('Ю-001',{equipment:['М-046']});b.game.front[0]=u;
 const index=a.game.hand.push('С-006')-1;
 const choice=options(r,a,map).events[index].find(c=>c.target===1&&c.mode==='front:0');
 if(choice)move(r,a,{action:'event',index,...choice});
 assert.ok(!u.frozen,'Событие наложило пропуск атаки на носителя Неудержимости');
});
test('События','С-037','Повтор события заменяет старое усиление',()=>{
 const [r,a]=setup();a.game.front[0]=unit('Ю-026');const base=at(a,r).atk;
 card(r,a,'С-037','events',c=>c.mode==='royal');assert.equal(at(a,r).atk,base+3);
 a.game.influence=10;card(r,a,'С-037','events',c=>c.mode==='rebel');
 assert.equal(at(a,r).atk,Math.max(0,base-2));
});
test('События','С-049','Порог 8 текущих ОЗ и обязательная цель сооружение',()=>{
 const [r,a,b]=setup();b.game.territories=3;b.game.buildings=[
  building('З-043',{hp:8}),building('З-043',{hp:9}),building('Ч-001',{hp:3})];
 a.game.hand=['С-049'];assert.deepEqual(options(r,a,map).events[0].filter(c=>c.target===1).map(c=>c.mode),[0]);
});
test('Сооружения','С-045','Динамическая защита действует только в переднем ряду',()=>{
 const [r,a]=setup();const u=unit('Ю-001');a.game.buildings[0]=building('С-045');a.game.front[0]=u;
 assert.equal(at(a,r).def,u.def+2);a.game.front[0]=null;a.game.back[0]=u;
 assert.equal(at(a,r,'back').def,u.def);
});
test('Сооружения','З-005, С-044, З-038, С-045','Периодическая прибавка к золоту ограничена четырьмя',()=>{
 const [r,a]=setup();a.game.gold=0;a.game.buildings=['З-005','С-044','З-038','С-045'].map(id=>building(id));
 r.phase='income';move(r,a,{action:'income',resource:'gold'});chooseStart(r,a);assert.equal(a.game.gold,7);
});
test('Сооружения','З-048','Усиление применяется только к первому исцелению в ход',()=>{
 const [r,a]=setup();a.game.buildings[0]=building('З-048');a.game.front[0]=unit('Ю-001',{hp:1,maxHp:10});
 a.game.front[1]=unit('Ю-001',{hp:1,maxHp:10});
 card(r,a,'М-011','extra',c=>c.slot===0&&c.row==='front');card(r,a,'М-011','extra',c=>c.slot===1&&c.row==='front');
 assert.deepEqual(a.game.front.slice(0,2).map(u=>u.hp),[6,4]);
});
test('Чудеса','Ч-008','Абсолютно все четыре стихии доступны, один призыв за ход',()=>{
 for(const n of [1,2,3,4]){
  const [r,a]=setup();a.game.buildings[0]=building('Ч-008');special(r,a,'object',b=>b.mode===String(n)&&b.targetRow==='front');
  assert.equal(a.game.front[0].id,'T-'+n);assert.equal(a.game.mana,6);
  assert.ok(!options(r,a,map).special.some(c=>c.kind==='object'&&c.slot===0));
 }
});
test('Чудеса','Ч-003','После уничтожения чудо можно разместить в другой копии',()=>{
 const [r,a,b]=setup();a.game.hand=['Ч-003'];b.game.buildings[0]=building('Ч-003');
 assert.ok(!options(r,a,map).extra[0].some(c=>c.kind==='build'));
 a.game.front[0]=unit('Ю-001',{atk:40});attack(r,a,{targetRow:'building'});
 assert.ok(options(r,a,map).extra[0].some(c=>c.kind==='build'));
});
test('Пакты','Д-001','Открытие пактов ограничено партиями на 3–4 игроков',()=>{
 const [r,a]=setup('П-001',2);
 assert.ok(!options(r,a,map).special.some(c=>c.kind==='diplomacy'),'Пакт предлагается в дуэли');
});
test('Пакты','Д-001 / С-041','После расторжения один полный раунд нельзя повторно заключить пакт с тем же игроком',()=>{
 const [r,a,b]=setup();
 r.pacts=[{id:'Д-001',a:0,b:1,expires:r.round+3}];card(r,a,'С-041','events');
 const offers=()=>options(r,a,map).special.some(c=>c.kind==='diplomacy'&&c.target===1);
 assert.equal(offers(),false,'Повторное предложение доступно в том же раунде');
 r.round++;
 assert.equal(offers(),false,'Нужен один полный раунд без пакта');
 r.round++;
 assert.equal(offers(),true,'Пакт доступен после полного раунда');
});
test('Пакты','Д-001','При двух оставшихся игроках прекращаются действующие пакты',()=>{
 const [r,a,b,c]=setup();r.pacts=[{id:'Д-001',a:0,b:1,expires:r.round+3}];
 a.game.front[0]=unit('Ю-001',{atk:40});attack(r,a,{target:2,targetRow:'ruler'});
 assert.equal(c.game.hp,0);assert.equal(r.pacts.length,0);
});
test('Пакты','Д-002 / Д-004','Обмен атомарный при наличии ресурса и места',()=>{
 for(const [id,first,second] of [['Д-002','gold','influence'],['Д-004','mana','faith']]){
  const [r,a,b]=setup();r.round=2;r.pacts=[{id,a:0,b:1,option:1,firstRound:2,expires:5}];
  a.game[first]=3;b.game[first]=4;a.game[second]=5;b.game[second]=6;
  tradeRound(r);assert.deepEqual([a.game[first],b.game[first],a.game[second],b.game[second]],[2,5,6,5]);
  b.game[first]=10;tradeRound(r);assert.deepEqual([a.game[first],b.game[first],a.game[second],b.game[second]],[2,10,6,5]);
 }
});
test('Пакты','Д-003','Военный союз усиливает атаку на выбранного противника',()=>{
 const [r,a,b,c]=setup();
 r.pacts=[{id:'Д-003',a:0,b:1,option:2,expires:5}];
 a.game.front[0]=unit('Ю-001');c.game.front[0]=unit('Ю-001');const initial=c.game.front[0].hp;
 attack(r,a,{target:2});assert.equal(initial-c.game.front[0].hp,3);
});
test('Правители','П-002','Скидка применяется к выбранной физической копии Греха',()=>{
 const [r,a]=setup('П-002');a.game.deck.push('Ю-049','Ю-050');a.game.hand=['Ю-050'];
 special(r,a,'extraRuler',c=>c.mode.includes(','));
 a.game.gold=10;const old=a.game.gold;move(r,a,{action:'play',index:0,row:'front',slot:0});
 assert.equal(old-a.game.gold,Number(map.get('Ю-050').stats.split('/')[0]));
 a.game.gold=10;const index=a.game.hand.lastIndexOf('Ю-050'),before=a.game.gold;move(r,a,{action:'play',index,row:'front',slot:1});
 assert.equal(before-a.game.gold,Number(map.get('Ю-050').stats.split('/')[0])-2);
});
test('Правители','П-004','Территория дешевле на 1 золото и 1 влияние',()=>{
 const [r,a]=setup('П-004');const [gold,influence]=[a.game.gold,a.game.influence];
 special(r,a,'buy');assert.deepEqual([a.game.gold,a.game.influence],[gold-1,influence-1]);
});
test('Правители','П-007','Массовый урон применяется только к выбранному противнику',()=>{
 const [r,a,b,c]=setup('П-007');for(const p of [b,c])p.game.front[0]=unit('Ю-001',{hp:8,maxHp:8});
 special(r,a,'extraRuler',x=>x.target===1);assert.deepEqual([b.game.front[0].hp,c.game.front[0].hp],[4,8]);
});
test('Правители','П-009','Светлая активка снимает темницу и горение',()=>{
 const [r,a]=setup('П-009');a.game.hp=10;a.game.front[0]=unit('Ю-001',{burn:3,prison:true});
 move(r,a,{action:'ruler'});assert.equal(a.game.hp,16);assert.ok(!a.game.front[0].burn&&!a.game.front[0].prison);
});
test('Пакты','Д-001','При естественном окончании блокируется один следующий полный раунд',()=>{
 const [r,a]=setup();
 r.pacts=[{id:'Д-001',a:0,b:1,expires:4}];
 r.round=4;cleanPacts(r);
 assert.ok(!options(r,a,map).special.some(c=>c.kind==='diplomacy'&&c.target===1));
 r.round=5;assert.ok(options(r,a,map).special.some(c=>c.kind==='diplomacy'&&c.target===1));
});
assert.deepEqual(results.filter(x=>!x.ok),[]);
for(const r of results)console.log((r.ok?'PASS':'FAIL')+' '+r.type+' '+r.ids+' '+r.title+(r.detail?' · '+r.detail:''));
console.log('SUMMARY '+JSON.stringify({total:results.length,failed:results.filter(r=>!r.ok).length}));


