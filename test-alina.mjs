import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {tableAction,initTable,options} from './table.mjs';
import {tokens} from './tokens.mjs';

const cards=JSON.parse(readFileSync(new URL('./cards.json',import.meta.url)));
const map=new Map([...cards,...tokens].map(c=>[c.id,c]));
const unit=(id,used=false)=>({id,atk:3,baseAtk:3,def:1,hp:5,maxHp:5,used,acted:used});
const move=(r,p,action,b={})=>tableAction(r,p,{action,...b},map);
const pick=(r,p,match)=>{
  const b=options(r,p,map).special.find(match);assert.ok(b);
  move(r,p,'extra',b);
};
const room=()=>{
  const r={players:Array.from({length:3},(_,i)=>({name:String(i),ruler:i?'П-002':'П-001',game:{
    gold:8,faith:8,mana:10,influence:10,hand:[],deck:['Ю-001','Ю-002','Ю-003','Ю-004','Ю-005','Ю-006'],
  }}))};
  initTable(r,map);
  return r;
};
{
  const r=room(),[p,q,x]=r.players,g=p.game;
  move(r,p,'income',{resource:'mana'});
  g.hand=['М-058'];
  move(r,p,'play',{index:0,row:'back',slot:0});
  assert.equal(g.mana,3);
  assert.throws(()=>move(r,p,'end'),/иллюзию/);
  pick(r,p,b=>b.kind==='alinaIllusions'&&b.mode==='front:0,front:1');
  assert.deepEqual(g.front.slice(0,2).map(u=>u.id),['T-11','T-11']);
  assert.ok(!options(r,p,map).special.some(b=>b.kind==='alinaConstruct'));
  move(r,p,'end');
  for(const player of [q,x]){move(r,player,'income',{resource:'gold'});move(r,player,'end');}
  move(r,p,'income',{resource:'mana'});
  assert.equal(r.phase,'startEffects');
  const handSize=g.hand.length;
  const expected=g.deck.at(-3);
  pick(r,p,b=>b.kind==='alinaForesight'&&b.mode==='2,1,0');
  assert.equal(g.hand.length,handSize+1);
  assert.equal(g.hand.at(-1),expected);
  const before=g.mana;
  pick(r,p,b=>b.kind==='alinaConstruct'&&b.mode==='front:2,front:3');
  assert.equal(g.mana,before-3);
  assert.equal(g.front[2].id,'T-12');
  assert.equal(g.front[3].id,'T-12');
  assert.ok(g.back[0].used);
  assert.ok(!options(r,p,map).special.some(b=>b.kind==='alinaCharm'||b.kind==='alinaConstruct'));
}
{
  const r=room(),[p,q,x]=r.players,g=p.game,enemy=q.game;
  move(r,p,'income',{resource:'gold'});
  g.back[0]=unit('М-058');
  const victim=unit('Ю-001',true);
  enemy.front[0]=victim;
  enemy.front[1]=unit('Ю-026');
  enemy.front[2]=unit('Ю-064');
  assert.ok(!options(r,p,map).special.some(b=>b.kind==='alinaCharm'&&b.targetSlot!==0));
  const before=g.mana;
  pick(r,p,b=>b.kind==='alinaCharm'&&b.target===1&&b.targetSlot===0&&b.mode==='0');
  assert.equal(g.mana,before-2);
  assert.equal(g.front[0],victim);
  assert.equal(enemy.front[0],null);
  assert.equal(victim.used,true);
  assert.ok(g.back[0].used);
  move(r,p,'end');
  for(const player of [q,x]){move(r,player,'income',{resource:'gold'});move(r,player,'end');}
  assert.equal(g.front[0],victim);
  move(r,p,'income',{resource:'gold'});
  assert.equal(g.front[0],null);
  assert.equal(enemy.front[0],victim);
}
console.log('Алина: размещение, выбор двух иллюзий, Предвидение до добора, два конструкта, Чары любви и возврат.');

{
  const r=room(),[p,q]=r.players;
  move(r,p,'income',{resource:'mana'});
  p.game.hand=['М-031'];
  q.game.front[0]=unit('Ю-001');
  q.game.front[0].blessings=[
    {atk:2,expires:3},
    {id:'М-010',def:2,ownStart:true},
    {id:'Р-005',def:2,expires:3},
  ];
  const b=options(r,p,map).extra[0].find(choice=>choice.kind==='magic'&&choice.target===1);
  assert.ok(b);
  move(r,p,'extra',{index:0,...b});
  assert.deepEqual(q.game.front[0].blessings,[{atk:2,expires:3},{id:'Р-005',def:2,expires:3}]);
}
console.log('М-031: снятие магических эффектов при наличии временных усилений без ID.');
