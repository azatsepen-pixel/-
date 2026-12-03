import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initTable,tableAction,options} from './table.mjs';
import {tokens} from './tokens.mjs';
import {sweep} from './abilities.mjs';
const cards=JSON.parse(readFileSync(new URL('./cards.json',import.meta.url)));
const map=new Map([...cards,...tokens].map(c=>[c.id,c]));
const unit=(id,hp=8)=>({id,hp,maxHp:10,atk:9,baseAtk:9,def:1,used:false,acted:false});
function setup(ruler='П-001'){
 const r={players:[ruler,'П-002','П-009'].map((ruler,i)=>({ruler,name:String(i),game:{
   gold:10,mana:10,faith:10,influence:10,hand:[],deck:['Ю-001','Ю-003','М-007','Ю-049','М-009'],
 }}))};
 initTable(r,map);r.phase='battle';return [r,...r.players];
}
const move=(r,p,b)=>tableAction(r,p,b,map);
function card(r,p,id,check=()=>true){
 const index=p.game.hand.push(id)-1;
 const o=options(r,p,map);
 const e=o.events[index].find(check);
 const x=o.extra[index].find(check);
 assert.ok(e||x,id);
 move(r,p,{action:e?'event':'extra',index,...(e||x)});
}
function choose(r,p,kind,mode){
 const b=options(r,p,map).special.find(x=>x.kind===kind&&(mode===undefined||x.mode===mode));
 assert.ok(b,kind);move(r,p,{action:'extra',...b});
}
{
 const [r,a,b]=setup();a.game.front[0]=unit('Ю-001');
 card(r,a,'С-039',b=>b.target===1&&b.mode==='0:front:0');
 assert.equal(r.phase,'eventDecision');
 assert.throws(()=>choose(r,a,'eventConsent','accept'));
 choose(r,b,'eventConsent','reject');
 assert.ok(a.game.hand.includes('С-039'));
 assert.ok(a.game.front[0]);
 a.game.hand=[];
 card(r,a,'С-039',b=>b.target===1&&b.mode==='0:front:0');
 choose(r,b,'eventConsent','accept');
 assert.equal(a.game.front[0],null);assert.equal(b.game.front[0].id,'Ю-001');
}
{
 const [r,a,b,c]=setup();a.game.front[0]=unit('Ю-001');b.game.front[0]=unit('Ю-002',3);
 a.game.gold=2;
 card(r,a,'С-061');
 move(r,a,{action:'extra',...options(r,a,map).special.find(x=>x.row==='front')});choose(r,c,'eventVote','pass');assert.equal(r.phase,'eventDecision');
 const competing=options(r,b,map).special.find(x=>x.row==='front');
 move(r,b,{action:'extra',...competing});
 assert.equal(r.phase,'battle');assert.equal(a.game.gold,7);assert.equal(b.game.front[0],null);
}
{
 const [r,a]=setup();a.game.front[0]=unit('Ю-001');a.game.front[0].atk=40;
 a.game.gold=0;card(r,a,'С-064');assert.equal(r.dragon.hp,24);
 move(r,a,{action:'attack',row:'front',slot:0,target:-1,targetRow:'dragon',targetSlot:0});
 assert.equal(r.dragon,undefined);assert.equal(a.game.gold,8);
}
{
 const [r,a]=setup('П-008');
 card(r,a,'Р-064');const initial=a.game.hand.length;choose(r,a,'descentFace','sage');
 assert.equal(a.game.hand.length,initial+3);assert.equal(a.game.descentUses,2);
}
{
 const [r,a]=setup('П-009');
 a.game.front[0]=unit('Р-061',0);card(r,a,'Р-054');sweep(a.game,map);assert.equal(a.game.front[0].hp,1);
}
{
 const [r,a,b]=setup();a.game.back[0]=unit('М-002');
 card(r,a,'М-063');a.game.mana=19;a.game.sphereCharges=5;
 b.game.front[0]=unit('Ю-001');
 card(r,a,'М-007',x=>x.kind==='magic'&&x.target===1);
 assert.equal(a.game.mana,19);assert.equal(a.game.sphereCharges,0);
 a.game.back[0].hp=0;sweep(a.game,map);assert.equal(a.game.mana,10);
}
{
 const [r,a,b]=setup();b.game.back[0]=unit('М-061');b.game.front[0]=unit('Ю-001');
 card(r,a,'М-007',x=>x.kind==='magic'&&x.target===1);
 assert.equal(r.phase,'reaction');
 choose(r,b,'magicReaction','cancel');
 assert.equal(b.game.mana,6);assert.equal(a.game.mana,8);
 assert.equal(b.game.front[0].hp,8);assert.ok(a.game.discard.includes('М-007'));
}
console.log('Проверены согласие и отказ, Махакам, дракон, Нисхождение, реликвия, Сфера и отмена заклинания.');


{
 const [r,a,b]=setup();
 const pact=options(r,a,map).special.find(c=>c.kind==='diplomacy'&&c.mode==='Д-004'&&c.target===1);
 move(r,a,{action:'extra',...pact});
 assert.equal(a.game.influence,10);choose(r,b,'eventConsent','accept');
 assert.equal(a.game.influence,8);assert.equal(b.game.influence,8);
 b.game.front[0]=unit('Ю-001',3);
 card(r,a,'М-011',x=>x.kind==='allySpell'&&x.target===1);
 assert.equal(b.game.front[0].hp,3);
 choose(r,b,'eventConsent','accept');
 assert.equal(b.game.front[0].hp,6);
}
console.log('Проверены создание пакта и заклинание в поддержку партнёра после согласия.');

{
 const [r,a]=setup();
 a.game.mana=2;
 a.game.back[0]=unit('М-041');a.game.back[0].equipment=['М-036'];
 choose(r,a,'summonAbility','М-036');
 assert.equal(a.game.mana,0);
 assert.equal(a.game.front[0].id,'T-12');
}
{
 const [r,a,b,c]=setup('П-008');
 card(r,a,'Р-064');choose(r,a,'descentFace','sage');
 move(r,a,{action:'end'});
 for(const p of [b,c]){move(r,p,{action:'income',resource:'gold'});move(r,p,{action:'end'});}
 move(r,a,{action:'income',resource:'gold'});
 assert.equal(r.phase,'startEffects');
 choose(r,a,'descentFace','unyielding');
 assert.equal(a.game.descentUses,1);assert.equal(r.phase,'battle');
}
console.log('Проверены расход посоха у некроманта и последующий лик Нисхождения.');

{
 const [r,a,b]=setup();
 a.game.front[0]=unit('Ю-001');a.game.front[0].atk=6;
 const shield=unit('Ю-040',8);b.game.back[0]=shield;
 move(r,a,{action:'attack',row:'front',slot:0,target:1,targetRow:'ruler',targetSlot:0});
 assert.equal(r.phase,'sacrifice');assert.equal(b.game.hp,30);
 move(r,b,{action:'extra',...options(r,b,map).special.find(x=>x.row==='back')});
 assert.equal(b.game.hp,30);assert.equal(shield.hp,4);assert.equal(a.game.front[0].used,true);
 a.game.front[0].used=false;
 move(r,a,{action:'attack',row:'front',slot:0,target:1,targetRow:'ruler',targetSlot:0});
 assert.equal(r.phase,'battle');assert.equal(b.game.hp,26);
}
{
 const [r,a,b]=setup();
 const golem=unit('Ю-060');b.game.front[0]=golem;b.game.mana=2;
 card(r,a,'М-007',choice=>choice.target===1);
 assert.equal(golem.hp,8);assert.equal(b.game.mana,4);
 card(r,a,'М-007',choice=>choice.target===1);
 assert.equal(golem.hp,5);assert.equal(b.game.mana,4);
}
{
 const [r,a]=setup();
 move(r,a,{action:'play',index:a.game.hand.push('Р-045')-1,row:'front',slot:0});
 choose(r,a,'namedPlacement','8:front:1');
 assert.equal(a.game.front[1].id,'T-8');assert.equal(a.game.mana,8);assert.equal(a.game.played,1);
}
console.log('Подтверждены перенос урона с лимитом раз за раунд, панцирь, поглощение и оплата Великого призыва.');

