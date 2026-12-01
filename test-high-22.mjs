import assert from 'node:assert/strict';
import fs from 'node:fs';
import {initTable,tableAction,options} from './table.mjs';
import {ability} from './abilities.mjs';
import {extraStart} from './extra.mjs';
const map=new Map(JSON.parse(fs.readFileSync('cards.json')).map(c=>[c.id,c]));
const unit=id=>{const [,atk,hp,def]=map.get(id).stats.split('/').map(Number);return {id,atk,baseAtk:atk,hp,maxHp:hp,def,used:false}};
const p={name:'A',ruler:'П-001',game:{gold:10,faith:10,mana:5,influence:10,hand:['Р-050'],deck:[]}},q={name:'B',ruler:'П-001',game:{}};const r={players:[p,q]};initTable(r,map);r.phase='battle';p.game.front[0]=unit('Р-022');q.game.front[0]=unit('Ю-001');q.game.front[1]=unit('Ю-002');const choice=options(r,p,map).extra[0].find(x=>x.mode==='1:front:0,1:front:1');assert.ok(choice);tableAction(r,p,{action:'extra',index:0,...choice},map);assert.equal(p.game.faith,4);assert.equal(ability(q.game.front[0],map),'');assert.equal(q.game.front[1].judgeBy,0);assert.equal(p.game.front[0].blessings[0].verdict,3);assert.ok(p.game.scriptures.includes('Р-050'));extraStart(r,q,map);assert.equal(q.game.front[0].judgeBy,0);extraStart(r,p,map);assert.equal(q.game.front[0].judgeBy,undefined);console.log('Judge: selection, cost, suppression, buff, expiration passed');
