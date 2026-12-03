import assert from 'node:assert/strict';
import fs from 'node:fs';
import {initTable,tableAction,options} from './table.mjs';
import {tokens} from './tokens.mjs';
import {recordFace} from './morgul.mjs';
import {backOnly} from './extra.mjs';
import {stats} from './abilities.mjs';
const read=n=>JSON.parse(fs.readFileSync(new URL('./'+n,import.meta.url)));
const cards=read('cards.json'), rules=read('rules.json');
const map=new Map([...cards,...tokens].map(c=>[c.id,rules.waterSpellIds.includes(c.id)?{...c,waterSpell:true}:c]));
const unit=(id,hp=8)=>({id,hp,maxHp:10,atk:9,baseAtk:9,def:1,used:false,acted:false});
const obj=id=>{const [,hp,def]=map.get(id).stats.split('/').map(Number);return {id,hp,maxHp:hp,def};};
const starters=['Ю-049','М-058','Ю-050','М-007','М-008','М-009','Ю-003','М-030','Ю-020'];
function setup(ruler='П-001',side='royal'){
 const r={players:[ruler,'П-002','П-008'].map((ruler,i)=>({ruler,redaniaSide:side,name:String(i),game:{
   faith:10,mana:10,gold:10,influence:10,hand:[],deck:[...starters],
 }}))};
 initTable(r,map);
 const [p,q,x]=r.players,g=p.game;
 g.territories=4;q.game.territories=4;
 g.front=[unit('Ю-001',3),unit('Ю-010',4),null,null];
 g.back=[unit('М-002',4),null,null,null];
 q.game.front=[unit('Ю-001'),unit('Ю-004'),unit('Ю-017'),null];
 q.game.back=[unit('М-002'),null,null,null];
 q.game.buildings[0]=obj('З-005');g.buildings[0]=obj('З-005');
 q.game.discard=['Ю-001','Ю-003','М-007'];g.discard=['М-009','Ю-001'];
 p.game.votes=6;g.hp=19;
 r.phase='battle';
 return {r,p,q,x,g};
}
const move=(r,p,action,b={})=>tableAction(r,p,{action,...b},map);
function action(r,p,kind,mode){
 const b=options(r,p,map).special.find(x=>x.kind===kind&&(mode===undefined||x.mode===mode));
 assert.ok(b,kind+' '+mode);move(r,p,'extra',b);
}
const verdicts=[];
function check(group,id,scenario,fn){
 try{fn();verdicts.push({group,id,scenario,passed:true});}
 catch(e){verdicts.push({group,id,scenario,passed:false,detail:e.message.split('\n').join(' ')});}
}
for(const mode of ['hp','units','resources'])check('Правители','П-001','Совет Шести · '+mode,()=>{
 const {r,p,g}=setup();g.gold=3;g.faith=3;g.influence=3;
 action(r,p,'council',mode);
 assert.equal(g.votes,0);assert.ok(g.rulerUsed);
 if(mode==='hp')assert.equal(g.hp,29);
 if(mode==='units')assert.equal(g.front[0].hp,8);
 if(mode==='resources')assert.deepEqual([g.gold,g.faith,g.influence],[7,7,7]);
 assert.ok(!options(r,p,map).special.some(b=>b.kind==='council'));
});
check('Правители','П-002','Поиск двух разных карт Семи Грехов и скидка',()=>{
 const {r,p,g}=setup('П-002');g.deck=['Ю-049','М-058','Ю-050'];
 const b=options(r,p,map).special.find(x=>/грех/i.test(x.label));
 assert.ok(b,'Сервер не предлагает поиск при наличии трёх разных Грехов в колоде');
});
for(const [side,mode] of [['royal','2,3'],['rebel','rally']])check('Правители','П-003',side,()=>{
 const {r,p,g}=setup('П-003',side);g.front[0]=unit('Ю-027');g.front[0].used=true;g.front[0].acted=true;
 const before=stats(g,g.front[0],'front',0,r.round,map).atk;
 action(r,p,'redania',mode);assert.ok(g.rulerUsed);
 if(side==='royal')assert.deepEqual(g.front.slice(2).map(u=>u.id),['Ю-026','Ю-026']);
 else {assert.equal(stats(g,g.front[0],'front',0,r.round,map).atk,before+3);assert.equal(g.front[0].used,true);}
});
for(const [id,label,pattern] of [
 ['П-004','Имперский приказ при живом союзнике Нильфгаарда',/эмгыр|импер|легион/i],
 ['П-005','Оба цикла при наличии рыболюда',/нарах|цикл|прилив/i],
 ['П-006','Призыв энтов при двух свободных ячейках',/эйл|энт|брокел/i],
 ['П-007','Урон по отряду допустимого противника',/аурегон|всем юнитам/i],
])check('Правители',id,label,()=>{
 const {r,p,g}=setup(id);g.front[0]=unit(id==='П-004'?'Ю-004':id==='П-006'?'Ю-012':'Ю-010');
 assert.ok(options(r,p,map).special.some(b=>pattern.test(b.label))||options(r,p,map).ruler.enabled,'Сервер не предлагает активное действие');
});
for(const [mode,counter,amount] of [
 ['conqueror','kills',3],['judge','verdicts',3],['sage','cards',5],['lord','conversions',2],['unyielding','healthLost',10],['punisher','servantsLost',3],
])check('Правители','П-008',mode,()=>{
 const {r,p,g}=setup('П-008');recordFace(g,counter,amount);action(r,p,'faceSwitch',mode);action(r,p,'faceUse',mode);
 assert.ok(g.morgul.spent.includes(mode));assert.ok(!options(r,p,map).special.some(b=>b.kind==='faceUse'&&b.mode===mode));
});
for(const [hp,mode] of [[12,'heal'],[4,'wrath']])check('Правители','П-009',mode,()=>{
 const {r,p,q,g}=setup('П-009');g.hp=hp;
 if(mode==='heal'){g.front[0].burn=1;move(r,p,'ruler');assert.equal(g.hp,18);assert.ok(!g.front[0].burn);}
 else {action(r,p,'wrath');assert.equal(q.game.front[0].hp,3);assert.equal(g.front[0],null);}
 assert.ok(g.rulerUsed);
});
check('Правители','П-009','Очищение заморозки и обездвиживания',()=>{
 const {r,p,g}=setup('П-009');g.front[0].frozen=true;g.front[0].immobilized=true;
 move(r,p,'ruler');
 assert.ok(!g.front[0].frozen&&!g.front[0].immobilized,'Активка оставляет заморозку и обездвиживание');
});
const abilityCases=[
 ['Р-040','permanentPreach'],['Р-061','isildur'],['Р-062','micDamage'],
 ['М-026','summonAbility'],['М-037','tideHeal'],['М-039','legacyPortal'],['М-041','summonAbility'],
 ['М-049','legacyFate'],['М-051','legacySeal'],['М-057','legacyHighMagic'],
 ['М-058','alinaCharm'],['М-058','alinaConstruct'],['Ю-062','legacyRevive'],['Ю-064','legacyWish'],
];
for(const [id,kind] of abilityCases)check('Карты',id,kind,()=>{
 const {r,p,g}=setup();const row=backOnly(map.get(id))?'back':'front';
 g[row][3]=unit(id);if(id==='Ю-064')g[row][3].sealsRemoved=10;
 action(r,p,kind);
});
for(const [id,kind] of [['М-034','summonAbility'],['М-036','summonAbility'],['М-064','legacyGrimoire']])
 check('Карты',id,kind,()=>{const {r,p,g}=setup();g.back[0].equipment=[id];action(r,p,kind);});
for(const [id,mana] of [['М-050',2],['М-061',4]])check('Карты',id,'Реакция на вражескую Огненную стрелу',()=>{
 const {r,p,q}=setup();q.game.back[0]=unit(id);
 p.game.hand=['М-007'];const b=options(r,p,map).extra[0].find(x=>x.kind==='magic'&&x.target===1);
 assert.ok(b);move(r,p,'extra',{index:0,...b});
 assert.equal(r.phase,'reaction','Сервер разрешил заклинание, не предложив реакцию');
 const reaction=options(r,q,map).special.find(x=>!['pass','skip'].includes(x.mode));
 assert.ok(reaction);
 const before=q.game.mana;
 move(r,q,'extra',reaction);assert.equal(q.game.mana,before-mana);
});
check('Карты','М-047','Голос Эйрвена после уничтожения противника',()=>{
 const {r,p,q,g}=setup();g.front[0].equipment=['М-047'];q.game.front[0].hp=1;
 const before=g.hand.length;
 move(r,p,'attack',{row:'front',slot:0,target:1,targetRow:'front',targetSlot:0});
 const trigger=options(r,p,map).special.find(x=>/эйрвен|голос/i.test(x.label));
 assert.ok(g.hand.length>before||trigger,'После уничтожения нет добора или выбора добора');
});
const overview=[];
for(const c of cards){
 const {r,p,g}=setup(c.id==='Р-063'?'П-009':c.id==='Р-064'?'П-008':'П-001');g.buildings.fill(null);g.hand=[c.id];
 if(c.id==='Р-052')g.front=[unit('Р-021'),unit('Р-022'),null,null];
 if(c.id==='Р-055')g.front=[{...unit('T-1'),token:true},{...unit('T-2'),token:true},null,null];
 if(c.id==='Р-056')g.front[0]=unit('Р-016');
 if(c.id==='С-009')g.deck.push('Ю-017');
 if(c.id==='С-021')g.front=[unit('Ю-001'),unit('Ю-003'),unit('Ю-020'),null];
 if(['С-023','С-041','С-052'].includes(c.id))r.pacts=[{a:0,b:1,expires:r.round+1}];
 if(c.neutral){g.front[0]=unit('Ю-001',1);g.front[0].burn=1;g.front[0].poison=1;r.players[1].game.front[0]=unit('Ю-001');r.players[1].game.front[1]=unit('Ю-001');}
 const o=options(r,p,map);
 const choices=[...o.plays[0].map(value=>({kind:'play',value})),...o.extra[0],...o.events[0].map(b=>({kind:'event',...b}))];
 let exercised=false,error='';
 if(choices.length){
   const b=choices[0];
   try{
     if(b.kind==='play'){const [,row,slot]=b.value.split(':');move(r,p,'play',{index:0,row,slot:+slot});}
     else if(b.kind==='event')move(r,p,'event',{index:0,...b});
     else move(r,p,'extra',{index:0,...b});
     exercised=true;
   }catch(e){error=e.message;}
 }
 overview.push({id:c.id,name:c.name,type:c.type??c.id.split('-')[0],choices:choices.length,exercised,error});
}
const result={verdicts,overview};
assert.equal(overview.filter(x=>x.exercised).length,381);
assert.deepEqual(verdicts.filter(x=>!x.passed),[]);
console.log(JSON.stringify({
 checks:verdicts.length,failed:verdicts.filter(x=>!x.passed),
 offered:overview.filter(x=>x.choices).length,exercised:overview.filter(x=>x.exercised).length,
 errors:overview.filter(x=>x.error),noChoice:overview.filter(c=>!c.choices).map(c=>c.id),
},null,2));





