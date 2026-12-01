import assert from 'node:assert/strict';
import fs from 'node:fs';
import {initTable,tableAction,options} from './table.mjs';
import {summon} from './tokens.mjs';
const map=new Map(JSON.parse(fs.readFileSync('cards.json')).map(c=>[c.id,c]));
function setup(id){const p={name:'A',ruler:'П-001',game:{gold:10,faith:10,mana:5,influence:10,hand:[id],deck:[]}},q={name:'B',ruler:'П-001',game:{}};const r={players:[p,q]};initTable(r,map);r.phase='battle';return {r,p,q,g:p.game};}
function play(r,p,choice){assert.ok(choice);tableAction(r,p,{action:'extra',index:0,...choice},map)}
function choices(r,p){return options(r,p,map).extra[0]||[]}
{const {r,p,g}=setup('Р-053');summon(g,map,1,1);summon(g,map,2,1);g.front[0].hp=1;g.front[1].hp=1;play(r,p,choices(r,p).find(x=>x.mode==='front:0,front:1'));assert.equal(g.front[0].hp,3);assert.equal(g.front[1].hp,5);assert.equal(g.faith,3);}
{const {r,p,g}=setup('Р-055');summon(g,map,1,1);summon(g,map,2,1);play(r,p,choices(r,p).find(x=>x.row==='back'&&x.slot===2));assert.equal(g.back[2].id,'T-9');assert.equal(g.front[0],null);assert.equal(g.front[1],null);}
{const {r,p,g}=setup('Р-056');g.front[0]={id:'Р-016',atk:2,hp:2,maxHp:3,def:0,used:false};play(r,p,choices(r,p)[0]);assert.equal(g.front[0].hp,5);assert.equal(g.front[0].maxHp,6);assert.equal(g.front[0].grantedDestruction,3);}
{const {r,p,g}=setup('Р-051');g.deck=['Ю-001','Ю-002','Ю-003','Ю-004','Ю-005','Ю-006','Ю-007'];play(r,p,choices(r,p).find(x=>x.mode==='4,3,2,1,0'));assert.deepEqual(g.hand,['Ю-007','Ю-006']);assert.equal(g.deck.at(-1),'Ю-001');assert.equal(g.mana,7);}
console.log('4 high rarity faith tests passed');
