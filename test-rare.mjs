import assert from 'node:assert/strict';
import fs from 'node:fs';
import {initTable,tableAction,options} from './table.mjs';
import {rank} from './abilities.mjs';
const map=new Map(JSON.parse(fs.readFileSync('cards.json')).map(c=>[c.id,c]));
function setup(id){const p={name:'A',ruler:'П-001',game:{gold:10,faith:10,mana:10,influence:10,hand:[id],deck:[]}},q={name:'B',ruler:'П-001',game:{}};const r={players:[p,q]};initTable(r,map);r.phase='battle';return {r,p,q};}
let count=0;for(const c of [...map.values()].filter(c=>!c.neutral&&c.rarity===2&&/^[ЮР]-/.test(c.id))){const {r,p}=setup(c.id);const row=/задний ряд/i.test(c.ability)?'back':'front';tableAction(r,p,{action:'play',index:0,row,slot:0},map);assert.equal(p.game[row][0].id,c.id);assert.equal(p.game.played,1);if(c.id==='Ю-043')assert.equal(p.game.front[1].id,'T-21');count++;}assert.equal(count,24);assert.equal(rank('Милосердие IV','Милосердие'),4);
const {r,p,q}=setup('Р-040');tableAction(r,p,{action:'play',index:0,row:'front',slot:0},map);p.game.front[0].used=false;q.game.front[0]={id:'Ю-001',hp:5};const choice=options(r,p,map).special.find(x=>x.kind==='permanentPreach');assert.ok(choice);tableAction(r,p,{action:'extra',...choice},map);assert.equal(q.game.front[0],null);assert.equal(p.game.front[+choice.mode].borrowed,undefined);assert.equal(p.game.permanentPreachUsed,true);console.log('24 rare placement tests + rank IV + permanent preaching passed');
