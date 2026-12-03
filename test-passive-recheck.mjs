import assert from 'node:assert/strict';
import fs from 'node:fs';
import {initTable,tableAction,options,attackCheck} from './table.mjs';
import {stats,rank,ability,startEffects,endEffects,sweep,onHit,onKill} from './abilities.mjs';
import {tokens} from './tokens.mjs';
import {loyalty,objectStats} from './objects.mjs';
import {recordFace} from './morgul.mjs';
const cards=JSON.parse(fs.readFileSync(new URL('./cards.json',import.meta.url)));
const map=new Map([...cards,...tokens].map(c=>[c.id,c]));
const unit=(id,hp)=>{const c=map.get(id),s=c.stats.split('/').map(Number);return {
 id,hp:hp??s[2],maxHp:s[2],atk:s[1],baseAtk:s[1],def:s[3],used:false,acted:false,token:c.token,
};};
function setup(ruler='П-001',side='royal'){
 const r={players:[ruler,'П-002','П-008'].map((ruler,i)=>({ruler,redaniaSide:side,name:String(i),game:{
   gold:3,mana:3,faith:3,influence:3,hand:[],deck:['Ю-003','Ю-004','М-007','М-009'],
 }}))};
 initTable(r,map);r.phase='battle';return [r,...r.players];
}
const doAction=(r,p,action)=>tableAction(r,p,action,map);
function play(r,p,id,row,slot=0){
 p.game.gold=p.game.mana=p.game.faith=10;
 doAction(r,p,{action:'play',index:p.game.hand.push(id)-1,row,slot});
}
function special(r,p,kind,find=()=>true){
 const b=options(r,p,map).special.find(x=>x.kind===kind&&find(x));
 assert.ok(b,'Недоступно: '+kind);doAction(r,p,{action:'extra',...b});
}
function cast(r,p,id,find=()=>true){
 const index=p.game.hand.push(id)-1;
 const b=options(r,p,map).extra[index].find(find);
 assert.ok(b,'Нет цели для '+id);doAction(r,p,{action:'extra',index,...b});
}
const board=(r,p,id,row='front',slot=0)=>{
 const u=unit(id);p.game[row][slot]=u;return u;
};
function stat(r,p,row='front',slot=0){
 return stats(p.game,p.game[row][slot],row,slot,r.round,map);
}
const checkArgs={row:'front',slot:0,target:1,targetRow:'front',targetSlot:0};
const strike=(r,p,fields={})=>doAction(r,p,{action:'attack',...checkArgs,...fields});
const income=(r,p)=>{
 r.phase='income';r.turn=r.players.indexOf(p);
 doAction(r,p,{action:'income',resource:'gold'});
};
const result=[];
function probe(name,ids,fn){
 try{fn();result.push({name,ids,passed:true});}
 catch(e){result.push({name,ids,passed:false,message:e.message.replaceAll('\n',' ')});}
}
for(const [name,id,ally,key,delta,row,allyRow,slot] of [
 ['Братство','Ю-008','Ю-009','atk',1],['Единство','Ю-001','Ю-003','atk',1],
 ['Единство у знаменосца','Ю-037','Ю-003','atk',2],['Симбиоз','Ю-042','Ю-012','atk',2],
 ['Воодушевление','Ю-001','Ю-029','atk',1],['Строй','Ю-025','Ю-025','def',1],
 ['Стая','Ю-033','Ю-033','atk',1],['Командование','Ю-004','Ю-055','atk',2],
 ['Восстание','Ю-027','Ю-039','atk',1],
])probe(name,[id,ally],()=>{
 const [r,p]=setup();board(r,p,id,row,slot);const before=stat(r,p,row,slot)[key];
 board(r,p,ally,allyRow??row??'front',1);assert.equal(stat(r,p,row,slot)[key]-before,delta);
});
probe('Объединение: защита другого союзника при трёх расах',['Ю-037','Ю-001','Ю-003','Ю-020'],()=>{
 const [r,p]=setup();board(r,p,'Ю-001');board(r,p,'Ю-037','front',1);board(r,p,'Ю-003','back');
 const before=stat(r,p).def;board(r,p,'Ю-020','front',2);assert.equal(stat(r,p).def-before,1);
});
probe('Прилив только в нечётном раунде',['Ю-010'],()=>{const [r,p]=setup();const u=board(r,p,'Ю-010');assert.equal(stat(r,p).atk,u.atk+1);r.round=2;assert.equal(stat(r,p).atk,u.atk);});
probe('Отлив только в чётном раунде',['Ю-011'],()=>{const [r,p]=setup();const u=board(r,p,'Ю-011');assert.equal(stat(r,p).def,u.def);r.round=2;assert.equal(stat(r,p).def,u.def+1);});
probe('Гордыня и сравнение базовой атаки',['Ю-051'],()=>{const [r,p]=setup();const u=board(r,p,'Ю-051');assert.equal(stat(r,p).atk,u.atk+2);const ally=board(r,p,'Ю-001','front',1);ally.baseAtk=u.baseAtk+1;assert.equal(stat(r,p).atk,u.atk);});
probe('Ярость на половине максимальных ОЗ',['Ю-022'],()=>{const [r,p]=setup();const u=board(r,p,'Ю-022');assert.equal(stat(r,p).atk,u.atk);u.hp=Math.floor(u.maxHp/2);assert.equal(stat(r,p).atk,u.atk+2);});
probe('Разрастание ограничено тремя срабатываниями',['Ю-042'],()=>{const [r,p]=setup();const u=board(r,p,'Ю-042');const hp=u.maxHp;for(let i=0;i<4;i++)startEffects(p.game,map);assert.equal(u.maxHp,hp+6);});
probe('Регенерация в начале хода',['Ю-013'],()=>{const [r,p]=setup();const u=board(r,p,'Ю-013');u.hp=1;startEffects(p.game,map);assert.equal(u.hp,2);});
probe('Бездействие и расход действия',['Ю-052'],()=>{const [r,p]=setup();const u=board(r,p,'Ю-052');u.hp=1;endEffects(p.game,map);assert.equal(u.hp,3);u.acted=true;endEffects(p.game,map);assert.equal(u.hp,3);});
probe('Яд и горение ждут правильной фазы',['Ю-015','М-003'],()=>{const [r,p,q]=setup();const u=board(r,q,'Ю-026');const hp=u.hp;onHit(unit('Ю-015'),u,map,q.game);onHit(unit('М-003'),u,map,q.game);assert.equal(u.hp,hp);startEffects(q.game,map);assert.equal(u.hp,hp-1);endEffects(q.game,map);assert.equal(u.hp,hp-2);});
probe('Невосприимчивость защищает от яда и горения',['Ю-048'],()=>{const [r,p]=setup();const u=board(r,p,'Ю-048');onHit(unit('Ю-015'),u,map,p.game);onHit(unit('М-003'),u,map,p.game);assert.ok(!u.poison&&!u.burn);});
probe('Возвращение расходуется при первом уничтожении',['Ю-034'],()=>{const [r,p]=setup();const u=board(r,p,'Ю-034');u.hp=0;sweep(p.game,map);assert.equal(u.hp,2);u.hp=0;sweep(p.game,map);assert.equal(p.game.front[0],null);});
probe('Натиск срабатывает только при первом уничтожении',['Ю-004'],()=>{const [r,p]=setup();const u=board(r,p,'Ю-004');const base=u.atk;onKill(p.game,u,map);onKill(p.game,u,map);assert.equal(u.atk,base+1);});
probe('Алчность даёт золото один раз за ход',['Ю-053'],()=>{const [r,p]=setup();const u=board(r,p,'Ю-053');onKill(p.game,u,map);onKill(p.game,u,map);assert.equal(p.game.gold,5);});
probe('Экспансия даёт влияние после уничтожения',['Ю-055'],()=>{const [r,p,q]=setup();const u=board(r,p,'Ю-055');u.atk=40;board(r,q,'Ю-001');strike(r,p);assert.equal(p.game.influence,4);});
probe('Полёт через передний ряд и Стража',['Ю-044','Ю-002'],()=>{const [r,p,q]=setup();board(r,p,'Ю-044');board(r,q,'Ю-002');board(r,q,'М-001','back');attackCheck(r,p,{...checkArgs,targetRow:'back'},map);});
probe('Дальний бой через занятый передний ряд',['Ю-003'],()=>{const [r,p,q]=setup();board(r,p,'Ю-003','back');board(r,q,'Ю-002');board(r,q,'М-001','back');attackCheck(r,p,{...checkArgs,row:'back',targetRow:'back'},map);});
probe('Страж блокирует атаку по другой цели в ряду',['Ю-002'],()=>{const [r,p,q]=setup();board(r,p,'Ю-001');board(r,q,'Ю-002');board(r,q,'Ю-001','front',1);assert.throws(()=>attackCheck(r,p,{...checkArgs,targetSlot:1},map),/Страж/);});
probe('Неподконтрольность позволяет атаковать юнита партнёра',['Ю-033','Д-001'],()=>{const [r,p,q]=setup();board(r,p,'Ю-033');board(r,q,'Ю-001');r.pacts=[{id:'Д-001',a:0,b:1,expires:4}];attackCheck(r,p,checkArgs,map);});
probe('Вероломство позволяет обычную атаку через пакт',['Ю-007','Д-001'],()=>{const [r,p,q]=setup();board(r,p,'Ю-007');board(r,q,'Ю-001');r.pacts=[{id:'Д-001',a:0,b:1,expires:4}];attackCheck(r,p,checkArgs,map);});
probe('Устрашение предлагает цель при размещении',['Ю-024'],()=>{const [r,p,q]=setup();board(r,q,'Ю-001');play(r,p,'Ю-024','front');assert.ok(options(r,p,map).special.some(b=>/устраш/i.test(b.label)),'Нет выбора цели Устрашения');});
probe('Подавление предлагает цель при размещении',['Ю-041'],()=>{const [r,p,q]=setup();board(r,q,'Ю-001');play(r,p,'Ю-041','front');assert.ok(options(r,p,map).special.some(b=>/подавл/i.test(b.label)),'Нет выбора цели Подавления');});
probe('Мятеж повышает обычный урон по королевскому юниту',['Ю-027','Ю-026'],()=>{const [r,p,q]=setup();const a=board(r,p,'Ю-027'),v=board(r,q,'Ю-026');v.hp=12;const hp=v.hp;strike(r,p);assert.equal(hp-v.hp,Math.max(1,a.atk+1-v.def));});
probe('Поглощение выдаёт ману после первого вражеского заклинания',['Ю-060','М-007'],()=>{const [r,p,q]=setup();board(r,q,'Ю-060','front',1);board(r,q,'Ю-001');cast(r,p,'М-007',b=>b.slot===0&&b.target===1);assert.equal(q.game.mana,5);});
probe('Магический панцирь блокирует первое направленное заклинание',['Ю-060','М-007'],()=>{const [r,p,q]=setup();const v=board(r,q,'Ю-060');const hp=v.hp;cast(r,p,'М-007',b=>b.slot===0&&b.target===1);assert.equal(v.hp,hp);});
probe('Оберег снижает прямой магический урон',['М-050','М-007'],()=>{const [r,p,q]=setup();q.game.mana=0;const v=board(r,q,'М-050','back');const hp=v.hp;cast(r,p,'М-007',b=>b.row==='back');assert.equal(v.hp,hp);});
probe('Магический источник суммируется с лимитом 4',['М-061','М-060','М-001'],()=>{const [r,p]=setup();p.game.mana=0;board(r,p,'М-061','back');board(r,p,'М-060','back',1);board(r,p,'М-001','back',2);startEffects(p.game,map);assert.equal(p.game.mana,4);});
probe('Печать Азариуса меняет АТК',['М-051'],()=>{const [r,p,q]=setup();board(r,p,'М-051','back');const v=board(r,q,'Ю-001');const before=stat(r,q).atk;special(r,p,'legacySeal',x=>x.mode==='atk');assert.equal(stat(r,q).atk,before-2);assert.ok(v.seal);});
probe('Некромантия II призывает двух жетонов и списывает 3 маны',['М-041'],()=>{const [r,p]=setup();board(r,p,'М-041','back');special(r,p,'summonAbility',b=>b.mode==='front:0,front:1');assert.equal(p.game.mana,0);assert.deepEqual(p.game.front.slice(0,2).map(u=>u.id),['T-10','T-10']);});
probe('Некромантия без достаточной маны недоступна',['М-041'],()=>{const [r,p]=setup();p.game.mana=2;board(r,p,'М-041','back');assert.ok(!options(r,p,map).special.some(b=>b.kind==='summonAbility'));});
probe('Самопожертвование предлагает принять удар по правителю',['Ю-040'],()=>{const [r,p,q]=setup();board(r,p,'Ю-001');board(r,q,'Ю-040','back');strike(r,p,{targetRow:'ruler'});assert.ok(options(r,q,map).special.some(b=>/самопожертв/i.test(b.label)),'Нет реакции на удар по правителю');});
probe('Лик Завоевателя усиливает служителей',['П-008','Р-001'],()=>{const [r,p]=setup('П-008');const u=board(r,p,'Р-001');recordFace(p.game,'kills',3);special(r,p,'faceSwitch',b=>b.mode==='conqueror');assert.equal(stat(r,p).atk,u.atk+2);});
probe('Совет Шести даёт веру в начале хода',['П-001'],()=>{const [r,p]=setup();income(r,p);assert.equal(p.game.faith,5);});
probe('Совет Шести даёт паладину +1 ЗЩТ',['П-001','Ю-036'],()=>{const [r,p]=setup();const u=board(r,p,'Ю-036');assert.equal(stat(r,p).def,u.def+1);});
probe('Руздон даёт бонусы за три расы',['П-002'],()=>{const [r,p]=setup('П-002');const u=board(r,p,'Ю-001');board(r,p,'Ю-003','back');board(r,p,'Ю-020','front',1);const delta=objectStats(p.game,u,'front',1,map);assert.deepEqual(delta,{atk:1,def:1});});
probe('Рейнард даёт защиту и Верность',['П-003','Ю-026'],()=>{const [r,p]=setup('П-003');const u=board(r,p,'Ю-026');assert.equal(stat(r,p).def,u.def+1);assert.equal(loyalty(p.game,u,'front'),true);});
probe('Эмгыр даёт нильфгаардцам бонус за территории',['П-004','Ю-004'],()=>{const [r,p]=setup('П-004');const u=board(r,p,'Ю-004');p.game.territories=4;assert.equal(stat(r,p).atk,u.atk+2);});
probe('Нарах’Зул усиливает Прилив и даёт бонус нечётного раунда',['П-005','Ю-010'],()=>{const [r,p]=setup('П-005');const u=board(r,p,'Ю-010');assert.equal(stat(r,p).atk,u.atk+3);});
probe('Эйлен’Тара усиливает Разрастание Энта',['П-006','Ю-042'],()=>{const [r,p]=setup('П-006');const u=board(r,p,'Ю-042');const hp=u.maxHp;startEffects(p.game,map);assert.equal(u.maxHp,hp+3);});
probe('Аурегон даёт чудищам АТК, Неподконтрольным ЗЩТ',['П-007','Ю-033'],()=>{const [r,p]=setup('П-007');const u=board(r,p,'Ю-033');assert.deepEqual(stat(r,p),{atk:u.atk+1,def:u.def+1});});
probe('Алители лечит своих в светлой ипостаси',['П-009'],()=>{const [r,p]=setup('П-009');const u=board(r,p,'Ю-001');u.hp=1;p.game.hp=15;income(r,p);assert.equal(u.hp,2);assert.equal(p.game.hp,16);});
probe('Комплект Тралла: два предмета дают +2 АТК',['М-045','М-046'],()=>{
 const [r,p]=setup();const u=board(r,p,'Ю-001');const base=u.atk;
 p.game.mana=10;cast(r,p,'М-045',b=>b.kind==='gear'&&b.slot===0);
 p.game.mana=10;cast(r,p,'М-046',b=>b.kind==='gear'&&b.slot===0);
 assert.ok(u.equipment.length===2);assert.equal(stat(r,p).atk,base+3+2);
});
probe('Два Греха при Алдосе дают +1 АТК',['Ю-061','Ю-049'],()=>{
 const [r,p]=setup();board(r,p,'Ю-061');board(r,p,'Ю-049','back');
 assert.equal(objectStats(p.game,p.game.back[0],'back',r.round,map).atk,1);
});
for(const id of ['Р-045','Р-046'])probe('Великий призыв при размещении',[''+id],()=>{
 const [r,p]=setup();
 const c=map.get(id),row=/задний ряд/i.test(c.ability)?'back':'front';
 play(r,p,id,row);
 const result=options(r,p,map).special.some(b=>/призыв|элементал/i.test(b.label))||
 [...p.game.front,...p.game.back].some(u=>/^T-[5-8]$/.test(u?.id??''));
 assert.ok(result,'Нет выбора Великого призыва или призванного элементаля');
});
probe('Перестроение после атаки не обновляет действие союзника',['Ю-054'],()=>{
 const [r,p]=setup();const source=board(r,p,'Ю-054'),ally=board(r,p,'Ю-001','front',1);
 source.used=source.acted=true;
 ally.used=ally.acted=true;
 special(r,p,'reform',b=>b.targetSlot===1&&b.mode==='front:2');
 assert.equal(p.game.front[2],ally);assert.equal(ally.used,true);
});
probe('Мицентриус усиливает последователя за 2 веры',['Р-062','Р-016'],()=>{
 const [r,p]=setup();board(r,p,'Р-062','back');const u=board(r,p,'Р-016');
 const [atk,hp,max]=[u.atk,u.hp,u.maxHp];
 special(r,p,'micBless');
 assert.deepEqual([u.atk,u.hp,u.maxHp,p.game.faith],[atk+2,hp+2,max+2,1]);
 assert.ok(!options(r,p,map).special.some(b=>b.kind==='micBless'));
});
probe('Разрушение расходует веру и наносит прямой урон',['Р-016'],()=>{
 const [r,p,q]=setup();board(r,p,'Р-016');const v=board(r,q,'Ю-026');const before=v.hp;
 special(r,p,'unitDestruction',b=>b.target===1);assert.equal(v.hp,before-1);assert.equal(p.game.faith,2);
});
probe('Копия Благословения Верности защищает от Проповеди',['Р-001','Ю-026'],()=>{
 const [r,p,q]=setup();board(r,p,'Р-001');board(r,q,'Ю-026');
 assert.ok(!options(r,p,map).special.some(b=>b.kind==='preach'&&b.target===1));
});
probe('М-034: один призыв за раунд даже после обновления действия',['М-034','З-056','М-057'],()=>{
 const [r,p]=setup();const u=board(r,p,'М-057','back');u.equipment=['М-034'];
 p.game.mana=10;u.attacked=true;
 p.game.buildings[0]={id:'З-056',hp:16,def:3,maxHp:16};
 special(r,p,'summonAbility',b=>b.mode==='М-034');
 special(r,p,'object',b=>b.mode==='refresh');
 assert.ok(!options(r,p,map).special.some(b=>b.kind==='summonAbility'&&b.mode==='М-034'),
  'Повторный призыв доступен в том же раунде');
});
assert.deepEqual(result.filter(x=>!x.passed),[]);
for(const item of result)console.log((item.passed?'PASS':'FAIL')+' '+item.name+(item.message?' · '+item.message:''));
console.log('SUMMARY '+JSON.stringify({scenarios:result.length,passed:result.filter(x=>x.passed).length,failed:result.filter(x=>!x.passed).length}));



