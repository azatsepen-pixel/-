import assert from 'node:assert/strict';
import fs from 'node:fs';
import {initTable,tableAction,options} from './table.mjs';
import {onKill,stats} from './abilities.mjs';
const map=new Map(JSON.parse(fs.readFileSync('cards.json')).map(c=>[c.id,c]));
const unit=id=>{const [,atk,hp,def]=map.get(id).stats.split('/').map(Number);return {id,atk,baseAtk:atk,hp,maxHp:hp,def,used:false}};
function setup(id){const p={name:'A',ruler:'П-001',game:{gold:10,faith:10,mana:5,influence:10,hand:[id],deck:[]}},q={name:'B',ruler:'П-001',game:{}};const r={players:[p,q]};initTable(r,map);r.phase='battle';return {r,p,q,g:p.game};}
function play(r,p){const c=options(r,p,map).extra[0][0];assert.ok(c);tableAction(r,p,{action:'extra',index:0,...c},map)}
for(const id of ['Р-049','Р-052','Р-058','Р-060']){const {r,p,g}=setup(id);g.front[0]=unit('Р-021');g.front[1]=unit('Р-022');g.front[0].hp=1;g.hp=12;play(r,p);if(id==='Р-049')assert.equal(g.front[0].blessings[0].atk,2);if(id==='Р-052')assert.equal(g.faith,5);if(id==='Р-058')assert.equal(g.hp,17);if(id==='Р-060'){assert.equal(g.hp,30);assert.equal(g.front[0].hp,g.front[0].maxHp);}}
{const {r,p,q,g}=setup('Р-057');q.game.front[0]=unit('Ю-001');play(r,p);assert.equal(q.game.front[0],null);assert.equal(g.front[0].id,'Ю-001');}
{const {r,p,q}=setup('Р-059');q.game.front[0]=unit('Ю-001');const hp=q.game.front[0].hp;play(r,p);assert.equal(q.game.front[0]?.hp||0,Math.max(0,hp-3));}
{const {g}=setup('Р-049');const u=unit('Ю-050');for(let i=0;i<4;i++)onKill(g,u,map);assert.equal(u.maxHp,13);}
{const {g}=setup('Р-049');const u=unit('Ю-059');g.front[0]=u;assert.equal(stats(g,u,'front',0,1,map).atk,10);assert.equal(stats(g,u,'front',0,2,map).def,4);}
console.log('8 new high rarity tests passed');
