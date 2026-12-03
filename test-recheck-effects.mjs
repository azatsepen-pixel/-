import assert from 'node:assert/strict';
import fs from 'node:fs';
import {initTable,tableAction,options} from './table.mjs';
import {stats} from './abilities.mjs';
import {tokens} from './tokens.mjs';
const cards=JSON.parse(fs.readFileSync(new URL('./cards.json',import.meta.url)));
const map=new Map([...cards,...tokens].map(c=>[c.id,c]));
const u=(id,hp=8)=>({id,hp,maxHp:10,atk:8,baseAtk:8,def:1,used:false,acted:false});
function setup(ruler='П-001'){
 const r={players:[ruler,'П-002','П-008'].map((ruler,i)=>({ruler,name:String(i),game:{
  gold:10,mana:10,faith:10,influence:10,hand:[],deck:['Ю-001','М-009','М-008','М-007','М-011'],
 }}))};
 initTable(r,map);r.phase='battle';
 return [r,...r.players];
}
const move=(r,p,b)=>tableAction(r,p,b,map);
function play(r,p,id,where,index=p.game.hand.push(id)-1){
 move(r,p,{action:'play',index,row:where,slot:0});
}
function extra(r,p,id,predicate){
 const index=p.game.hand.push(id)-1;
 const action=options(r,p,map).extra[index].find(predicate);
 assert.ok(action,id);move(r,p,{action:'extra',index,...action});
}
function pick(r,p,kind,predicate=()=>true){
 const b=options(r,p,map).special.find(x=>x.kind===kind&&predicate(x));
 assert.ok(b,kind);move(r,p,{action:'extra',...b});
}
const checks=[];
function check(id,name,fn){
 try{fn();checks.push({id,name,ok:true});}
 catch(error){checks.push({id,name,ok:false,reason:error.message.replaceAll('\n',' ')});}
}
check('П-002','Поиск двух Грехов и реальная скидка на найденный экземпляр',()=>{
 const [r,p]=setup('П-002');p.game.deck.push('Ю-049','М-058');
 pick(r,p,'extraRuler',b=>b.mode.includes(','));
 assert.equal(p.game.hand.length,2);
 const start=p.game.gold;
 play(r,p,'Ю-049','back',p.game.hand.indexOf('Ю-049'));
 assert.equal(start-p.game.gold,3);
});
check('П-004','Нильфгаардский бонус и боевой приказ',()=>{
 const [r,p]=setup('П-004');p.game.territories=6;p.game.front[0]=u('Ю-004');
 assert.equal(stats(p.game,p.game.front[0],'front',0,r.round,map).atk,11);
 pick(r,p,'extraRuler');
 assert.equal(stats(p.game,p.game.front[0],'front',0,r.round,map).atk,14);
});
check('П-005','Оба цикла и получение трёх маны',()=>{
 const [r,p]=setup('П-005');p.game.mana=3;p.game.front[0]=u('Ю-010');
 const before=stats(p.game,p.game.front[0],'front',0,r.round,map).def;
 pick(r,p,'extraRuler');assert.equal(p.game.mana,6);
 assert.equal(stats(p.game,p.game.front[0],'front',0,r.round,map).def,before+1);
});
check('П-006','Два энта и усиление уже стоящей дриады',()=>{
 const [r,p]=setup('П-006');p.game.back[0]=u('Ю-012',5);
 pick(r,p,'extraRuler',b=>b.mode==='0,1');
 assert.deepEqual(p.game.front.slice(0,2).map(u=>u.id),['Ю-042','Ю-042']);
 assert.equal(p.game.back[0].hp,7);
});
check('П-007','Урон одному отряду и защита Оберегом',()=>{
 const [r,p,q,x]=setup('П-007');
 q.game.front[0]=u('Ю-001');q.game.back[0]=u('М-050');x.game.front[0]=u('Ю-001');
 pick(r,p,'extraRuler',b=>b.target===1);
 assert.equal(q.game.front[0].hp,5);assert.equal(q.game.back[0].hp,7);assert.equal(x.game.front[0].hp,8);
});
check('П-009','Очищение временных отрицательных эффектов',()=>{
 const [r,p]=setup('П-009');p.game.hp=10;p.game.front[0]={...u('Ю-001'),poison:2,burn:2,prison:true,frozen:true,immobilized:true};
 move(r,p,{action:'ruler'});
 assert.equal(p.game.hp,16);
 assert.ok(!['poison','burn','prison','frozen','immobilized'].some(k=>p.game.front[0][k]));
});
check('Р-063','Покровительство даёт +1 к Малому исцелению',()=>{
 const [r,p]=setup('П-009');p.game.front[0]=u('Ю-001',1);
 extra(r,p,'Р-063',b=>b.kind==='alPatronage');
 extra(r,p,'М-011',b=>b.kind==='magic'&&b.row==='front');
 assert.equal(p.game.front[0].hp,5);
});
check('М-061','При размещении доступен поиск двух заклинаний',()=>{
 const [r,p]=setup();
 play(r,p,'М-061','back');
 const choices=options(r,p,map).special;
 assert.ok(choices.some(x=>/найти|Аэларион/i.test(x.label)&&x.mode?.includes(','))||p.game.hand.length===2,
  'Нет выбора двух заклинаний или выполненного поиска');
 pick(r,p,'namedPlacement',x=>x.mode==='М-009,М-008');
 assert.deepEqual(p.game.hand,['М-009','М-008']);
 assert.ok(!p.game.deck.includes('М-009')&&!p.game.deck.includes('М-008'));
});
check('М-061','Другие союзные маги получают +2 АТК',()=>{
 const [r,p]=setup();p.game.back[0]=u('М-002');p.game.back[1]=u('М-061');
 assert.equal(stats(p.game,p.game.back[0],'back',0,r.round,map).atk,10);
});
check('Ю-049','Копирование числовой способности врага при размещении',()=>{
 const [r,p,q]=setup();q.game.front[0]=u('Ю-010');
 play(r,p,'Ю-049','back');
 const offered=options(r,p,map).special;
 assert.ok(offered.some(x=>/копир|Прилив/i.test(x.label))||p.game.back[0].copiedAbility,
  'Нет выбора способности или сохранённого копирования');
 pick(r,p,'namedPlacement',b=>b.mode==='Прилив 1');
 assert.equal(p.game.back[0].copiedAbility,'Прилив 1');
 assert.equal(stats(p.game,p.game.back[0],'back',0,1,map).atk,4);
});
check('С-064','Древнее пламя учитывает врождённый Оберег',()=>{
 const [r,p,q,x]=setup();p.game.back[0]=u('М-050');
 r.dragon={hp:20,def:3,damage:{0:4},until:3};r.turn=2;
 move(r,x,{action:'end'});
 assert.equal(p.game.back[0].hp,7);
});
check('Р-062','Первое уничтожение последователем даёт 2 веры',()=>{
 const [r,p,q]=setup();p.game.faith=3;p.game.back[0]=u('Р-062');p.game.front[0]=u('Р-016');
 q.game.front[0]=u('Ю-001',1);
 move(r,p,{action:'attack',row:'front',slot:0,target:1,targetRow:'front',targetSlot:0});
 assert.equal(p.game.faith,5);
 p.game.front[1]=u('Р-016');q.game.front[1]=u('Ю-001',1);
 move(r,p,{action:'attack',row:'front',slot:1,target:1,targetRow:'front',targetSlot:1});
 assert.equal(p.game.faith,5);
});
check('М-060','Поиск предмета Наследия Тралла при размещении',()=>{
 const [r,p]=setup();p.game.deck.push('М-045','М-059');
 play(r,p,'М-060','back');
 assert.ok(p.game.hand.includes('М-045')||p.game.hand.includes('М-059')||
   options(r,p,map).special.some(x=>/Тралл|искать|найти/i.test(x.label)),'Нет выбора предмета или взятого из колоды предмета');
 pick(r,p,'namedPlacement',x=>x.mode==='М-059');
 assert.deepEqual(p.game.hand,['М-059']);
 assert.ok(!p.game.deck.includes('М-059')&&p.game.deck.includes('М-045'));
});
check('С-052','Согласие и снятие усиления при расторжении пакта',()=>{
 const [r,p,q]=setup();
 p.game.front[0]=u('Ю-001');q.game.front[0]=u('Ю-002');
 r.pacts=[{id:'Д-001',a:0,b:1,expires:4}];
 const event=id=>{const index=p.game.hand.push(id)-1;const b=options(r,p,map).events[index][0];assert.ok(b);move(r,p,{action:'event',index,...b});};
 event('С-052');
 assert.equal(r.phase,'eventDecision');pick(r,q,'eventConsent',b=>b.mode==='accept');
 assert.equal(stats(p.game,p.game.front[0],'front',0,r.round,map).atk,10);
 p.game.influence=10;
 event('С-041');
 assert.equal(stats(p.game,p.game.front[0],'front',0,r.round,map).atk,8);
});
check('М-063','Бесплатное заклинание при пяти зарядах расходует заряды',()=>{
 const [r,p,q]=setup();p.game.back[0]={...u('М-001'),equipment:['М-063']};
 q.game.front[0]=u('Ю-001');
 p.game.sphereCharges=5;p.game.mana=0;
 extra(r,p,'М-007',b=>b.kind==='magic'&&b.target===1);
 assert.equal(p.game.mana,0);assert.equal(p.game.sphereCharges,0);assert.equal(q.game.front[0].hp,5);
});
check('С-061','Решение не разрешается, пока другие игроки не выбрали действие',()=>{
 const [r,p,q,x]=setup();
 p.game.front[0]=u('Ю-001');q.game.front[0]=u('Ю-002',3);p.game.gold=2;
 const index=p.game.hand.push('С-061')-1;
 move(r,p,{action:'event',index,...options(r,p,map).events[index][0]});
 pick(r,p,'eventVote',b=>b.row==='front');pick(r,q,'eventVote',b=>b.row==='front');
 assert.equal(r.phase,'eventDecision');assert.equal(p.game.gold,2);assert.equal(q.game.front[0].hp,3);
 pick(r,x,'eventVote',b=>b.mode==='pass');
 assert.equal(r.phase,'battle');assert.equal(p.game.gold,7);assert.equal(q.game.front[0],null);
});
console.log('Проверок эффектов: '+checks.filter(x=>x.ok).length+' / '+checks.length);
assert.deepEqual(checks.filter(x=>!x.ok),[]);



