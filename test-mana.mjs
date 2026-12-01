import assert from 'node:assert/strict';import fs from 'node:fs';import {tableAction,options} from './table.mjs';
const map=new Map(JSON.parse(fs.readFileSync('cards.json')).map(c=>[c.id,c]));
const u=id=>({id,atk:2,baseAtk:2,hp:5,maxHp:5,def:0,used:false});
const g=()=>({front:[u('Ю-001'),null,null,null],back:[u('М-002'),null,null,null],hp:30,discard:[],mana:10,gold:10,faith:10,influence:10,hand:[],played:0,deck:['Ю-001','Ю-002','Ю-003'],buildings:[null],territories:1});
const p={name:'A',game:g()},q={name:'B',game:g()},r={players:[p,q],turn:0,phase:'battle',round:1,log:[]};
for(const id of ['М-007','М-008','М-009','М-010','М-011','М-012','М-013','М-015','М-016','М-017','М-018','М-019','М-020']){p.game=g();q.game=g();p.game.hand=[id];const choices=options(r,p,map).extra[0];assert.ok(choices.length,id);tableAction(r,p,{action:'extra',index:0,...choices[0]},map);assert.equal(p.game.hand.length,0,id);assert.ok(p.game.mana>=0,id);if(id==='М-007')assert.equal(q.game.front[0].hp,1);if(id==='М-008')assert.equal(q.game.front[0].frozen,true);if(id==='М-015')assert.equal(p.game.played,0);}
console.log('13 mana card smoke tests passed');
