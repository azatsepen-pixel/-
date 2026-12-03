import fs from 'node:fs';
import assert from 'node:assert/strict';
import {initTable,tableAction,options} from './table.mjs';
import {stats} from './abilities.mjs';
import {tokens} from './tokens.mjs';
const cards=JSON.parse(fs.readFileSync(new URL('./cards.json',import.meta.url)));
const map=new Map([...cards,...tokens].map(c=>[c.id,c]));
function unit(id,more={}){const [,atk,hp,def]=map.get(id).stats.split('/').map(Number);return {id,atk,baseAtk:atk,hp,maxHp:hp,def,used:false,acted:false,...more};}
function setup(ruler='П-001'){
 const r={players:[ruler,'П-002','П-001'].map((ruler,i)=>({name:'Игрок '+i,ruler,game:{
  gold:8,mana:10,faith:10,influence:10,hand:[],deck:['Ю-001','Ю-003','М-007','Ю-020','М-008','М-009'],
 }}))};initTable(r,map);r.phase='battle';
 return [r,...r.players];
}
const move=(r,p,b)=>tableAction(r,p,b,map);
function card(r,p,id,match=()=>true){const index=p.game.hand.push(id)-1;const choice=options(r,p,map).extra[index].find(match);assert.ok(choice,id);move(r,p,{action:'extra',index,...choice});}
function special(r,p,kind,match=()=>true){const choice=options(r,p,map).special.find(x=>x.kind===kind&&match(x));assert.ok(choice,kind);move(r,p,{action:'extra',...choice});}
const attack=(r,p,extra={})=>move(r,p,{action:'attack',row:'front',slot:0,target:1,targetRow:'front',targetSlot:0,...extra});
import {capture,destroyObject} from './objects.mjs';
for(const row of ['front','back']){
 const [r,p,q]=setup();
 p.game.influence=7;
 card(r,p,'З-058',x=>x.kind==='build'&&x.mode===row);
 assert.equal(p.game.influence,0);
 assert.equal(p.game.buildings[0].hp,12);
 assert.equal(p.game.buildings[0].def,5);
 assert.equal(p.game[row].length,5);
 for(let i=0;i<4;i++)p.game[row][i]=unit('Ю-001');
 const id=row==='front'?'Ю-001':'Ю-003';
 p.game.hand=[id];
 assert.deepEqual(options(r,p,map).plays[0],['0:'+row+':4']);
 move(r,p,{action:'play',index:0,row,slot:4});
 assert.equal(p.game[row][4].id,id);
 p.game[row][4].used=false;
 q.game.front[0]=unit('Ю-001');
 assert.ok(options(r,p,map).attacks[row+':4']?.length);
 destroyObject(p.game,0,r);
 assert.equal(p.game[row].length,4);
 assert.ok(p.game.discard.includes(id));
}
{
 const [r,p,q]=setup();
 p.game.influence=7;card(r,p,'З-058',x=>x.mode==='front');
 p.game.front[4]=unit('Ю-001');
 capture(q.game,p.game,r,map);
 assert.equal(p.game.front.length,4);
 assert.equal(q.game.front.length,5);
 assert.equal(q.game.front[4],null);
 assert.ok(p.game.discard.includes('Ю-001'));
}
{
 const [r,p]=setup();
 p.game.front=['Ю-061','Ю-049','Ю-050','Ю-051'].map(id=>unit(id));
 for(const u of p.game.front)u.hp=u.maxHp-2;
 r.phase='income';
 move(r,p,{action:'income',resource:'gold'});
 assert.equal(r.phase,'battle');
 for(const u of p.game.front)assert.equal(u.hp,u.maxHp-1);
}
{
 const [r,p]=setup('П-002');
 p.game.front[0]=unit('Ю-001');p.game.front[1]=unit('Ю-003');
 const sources=[];
 stats(p.game,p.game.front[0],'front',0,r.round,map,sources);
 assert.ok(sources.some(b=>b.source==='Единство'&&b.atk>0));
 assert.ok(sources.some(b=>b.source===map.get('П-002').name&&b.atk>0));
}
console.log('Bastion, collapse and capture, automatic Sin regeneration and labels verified');
