import assert from 'node:assert/strict';
import fs from 'node:fs';
import {initTable,tableAction,options} from './table.mjs';
const map=new Map(JSON.parse(fs.readFileSync('cards.json')).map(c=>[c.id,c]));
let count=0;
for(const c of [...map.values()].filter(c=>!c.neutral&&c.rarity===1&&/^[ЮР]-/.test(c.id))){const p={name:'A',ruler:'П-001',game:{gold:10,faith:10,mana:10,influence:10,hand:[c.id],deck:[]}},q={name:'B',ruler:'П-001',game:{}};const r={players:[p,q]};initTable(r,map);r.phase='battle';const g=p.game;if(c.stats.includes('/')){const row=/задний ряд/i.test(c.ability)?'back':'front';tableAction(r,p,{action:'play',index:0,row,slot:0},map);assert.equal(g[row][0].id,c.id);assert.equal(g.played,1);assert.equal(g[c.id[0]==='Ю'?'gold':'faith'],10-Number(c.stats.split('/')[0]));if(/^Р-03[0-3]$/.test(c.id))assert.equal(g.front[1].id,'T-'+(Number(c.id.slice(2))-29));}else{const choice=options(r,p,map).extra[0][0];assert.equal(choice.kind,'relic');tableAction(r,p,{action:'extra',index:0,...choice},map);assert.equal(g.relics[0].id,c.id);assert.equal(g.faith,6);}count++;}assert.equal(count,32);console.log(count+' uncommon placement/relic tests passed');
