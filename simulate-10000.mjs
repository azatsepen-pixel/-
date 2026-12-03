import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Worker,isMainThread,parentPort,workerData} from 'node:worker_threads';
import {initTable,tableAction,options,attackCheck} from './table.mjs';
import {extraChoices,backOnly,rulerChoices} from './extra.mjs';
import {eventChoices} from './events.mjs';
import {unitPrice,resourceLimit} from './objects.mjs';
import {faithPrice} from './morgul.mjs';
import {tokens} from './tokens.mjs';
const cards=JSON.parse(readFileSync(new URL('./cards.json',import.meta.url)));
const {waterSpellIds}=JSON.parse(readFileSync(new URL('./rules.json',import.meta.url)));
const map=new Map([...cards,...tokens].map(c=>[c.id,waterSpellIds.includes(c.id)?{...c,waterSpell:true}:c]));
const rarities=[4,3,2,1,1,1];
const collection=cards.filter(c=>Number.isInteger(c.rarity));
const expansion=collection.filter(c=>/^[ЗЧ]-/.test(c.id));
const rulers=cards.filter(c=>c.id.startsWith('П-'));
const rows=['front','back'];
const resource=['gold','mana','influence','faith'];
const keys={Ю:'gold',М:'mana',Р:'faith'};
const nd=(x)=>(x+1).toString();
function random(seed){
  let n=(seed+1)*7919;
  return limit=>{n^=n<<13;n^=n>>>17;n^=n<<5;return (n>>>0)%limit;};
}
function sampleDeck(pick,focus){
  const copies={},tiers=[0,0,0,0,0,0],list=[];
  const candidates=collection.filter(c=>/^[ЮРМС]-/.test(c.id)||c.type==='building'||c.type==='wonder');
  const types=candidates.filter(c=>/^\d+\/\d+\/\d+\/\d+$/.test(c.stats));
  while(list.length<40){
    const pool=list.length===0?[focus]:list.length<13?expansion:list.length<33?types:candidates;
    const c=pool[pick(pool.length)], t=c.rarity;
    if((copies[c.id]??0)>=(c.type==='wonder'?1:rarities[t])||t===4&&tiers[t]>=4||t===5&&tiers[t]>=2)continue;
    list.push(c.id);copies[c.id]=(copies[c.id]??0)+1;tiers[t]++;
  }
  for(let i=list.length-1;i>0;i--){const j=pick(i+1);[list[i],list[j]]=[list[j],list[i]];}
  return list;
}
function game(seed,report){
  const pick=random(seed),n=2+seed%3;
  const r={players:Array.from({length:n},(_,i)=>{
    const deck=sampleDeck(pick,expansion[(seed+i)%expansion.length]);
    return {name:nd(i),ruler:rulers[pick(rulers.length)].id,redaniaSide:pick(2)?'royal':'rebel',
      game:{deck,hand:deck.splice(0,n===2&&i===1?7:6),gold:n===2&&i===1?4:2,mana:2,influence:2,faith:2}};
  })};
  initTable(r,map);
  const record=(key)=>{report.actions[key]=(report.actions[key]??0)+1;};
  let lastAction; function act(p,b){lastAction={p:p.name,mana:p.game.mana,card:p.game.hand[b.index],...b};
    try{tableAction(r,p,b,map);}catch(e){e.message+=" | "+r.phase+" | "+JSON.stringify(lastAction);throw e;}
    for(const x of r.players)assert.ok(x.game.mana>=0,"Мана сразу после действия: "+JSON.stringify(lastAction)+" → "+x.game.mana); record(b.kind??b.action);
    while(r.phase==='survival'||r.phase==='sacrifice'){const candidates=r.players.flatMap(p=>options(r,p,map).special.map(b=>({p,b})));const c=candidates[pick(candidates.length)];tableAction(r,c.p,{action:'extra',...c.b},map);}
  }
  for(let t=0;t<450&&r.phase!=='finished';t++){
    const p=r.players[r.turn],g=p.game;
    act(p,{action:'income',resource:resource[pick(resource.length)]});
    report.turns++;
    let steps=0;
    const turnEffects=()=>{
      while(r.phase==='startEffects'||r.phase==='endEffects'){
        assert.ok(++steps<120,'Зациклились эффекты');
        const choices=options(r,p,map).special;
        assert.ok(choices.length,'Нет доступных обязательных эффектов');
        act(p,{action:'extra',...choices[pick(choices.length)]});
      }
    };
    turnEffects();
    if(r.phase!=='battle')continue;
    if(pick(3)===0){
      const buy=rulerChoices(r,p,map).find(x=>x.kind==='buy');
      if(buy)act(p,{action:'extra',...buy});
    }
    for(let j=0;j<5&&r.phase==='battle';j++){
      const play=[];
      for(const [index,id] of g.hand.entries()){
        const c=map.get(id);
        const extras=extraChoices(r,p,c,map);
        if(extras.length)play.push({card:id,action:'extra',index,...extras[pick(extras.length)]});
        const events=eventChoices(r,p,c,map);
        if(events.length)play.push({card:id,action:'event',index,...events[pick(events.length)]});
        const k=keys[id[0]], row=backOnly(c)?'back':'front', slot=g[row].findIndex(u=>!u);
        if(k&&g.played<3&&slot>=0&&/^\d+\/\d+\/\d+\/\d+$/.test(c.stats)&&g[k]>=(k==='faith'?faithPrice(g,c):unitPrice(g,c,r.round,index))){
          play.push({card:id,action:'play',index,row,slot});
        }
      }
      if(!play.length)break;
      const chosen=play[pick(play.length)];
      act(p,chosen);
      while(r.phase==='eventDecision'){for(const voter of r.players){const choices=options(r,voter,map).special;if(r.phase==='eventDecision'&&choices.length)act(voter,{action:'extra',...choices[pick(choices.length)]});}}
      while(r.phase==='reaction'){const responder=r.players[r.pendingReaction.target];const choices=options(r,responder,map).special;act(responder,{action:'extra',...choices[pick(choices.length)]});}
      report.cards[chosen.card]=(report.cards[chosen.card]??0)+1;
      while(r.phase==='battle'&&(g.alinaPlacement||g.hypnosisPlacement||g.descentPending||g.namedPlacement)){
        const choices=options(r,p,map).special;
        act(p,{action:'extra',...choices[pick(choices.length)]});
      }
    }
    for(let j=0;j<3&&r.phase==='battle';j++){
      const specials=rulerChoices(r,p,map).filter(b=>b.kind!=='buy');
      if(!specials.length||pick(4)===0)break;
      act(p,{action:'extra',...specials[pick(specials.length)]});
      if(r.phase==='eventDecision'){const responder=r.players[r.eventDecision.target];const decisions=options(r,responder,map).special;act(responder,{action:'extra',...decisions[pick(decisions.length)]});}
    }
    for(const row of rows)for(let slot=0;slot<4&&r.phase==='battle';slot++){
      if(!g[row][slot]||g[row][slot].used)continue;
      const enemies=r.players.flatMap((x,i)=>x===p||x.game.hp<=0?[]:[i]);
      const checked=[];
      for(const target of enemies){
        const e=r.players[target].game;
        const targets=[['ruler',0],...rows.flatMap(k=>e[k].flatMap((u,i)=>u?[[k,i]]:[])),
          ...e.buildings.flatMap((z,i)=>z?[['building',i]]:[])];
        for(const [targetRow,targetSlot] of targets){
          const b={action:'attack',row,slot,target,targetRow,targetSlot};
          try{attackCheck(r,p,b,map);checked.push(b);}catch{}
        }
      }
      if(checked.length)act(p,checked.find(b=>b.targetRow==='ruler')??checked[pick(checked.length)]);
    }
    if(r.phase==='battle'){act(p,{action:'end'});turnEffects();}
    const wonders=new Set();
    for(const x of r.players){
      for(const k of resource)assert.ok(Number.isInteger(x.game[k])&&x.game[k]>=0&&x.game[k]<=resourceLimit(x.game,k),'Ресурс '+k+'='+x.game[k]+', предел '+resourceLimit(x.game,k)+'; '+JSON.stringify(lastAction));
      for(const z of x.game.buildings.filter(Boolean)){
        if(map.get(z.id).type!=='wonder')continue;
        assert.ok(!wonders.has(z.id),'Дубликат '+z.id);wonders.add(z.id);
      }
    }
  }
  assert.equal(r.phase,'finished','Лимит ходов');
  assert.ok(r.players.filter(p=>p.game.hp>0).length<=1);
  report.complete[n]=(report.complete[n]??0)+1;
}
if(!isMainThread){
  const report={turns:0,complete:{},actions:{},cards:{},failures:[]};
  for(const seed of (workerData.seeds?.filter((_,i)=>i%workerData.workers===workerData.i)??Array.from({length:Math.ceil((workerData.count-workerData.i)/workerData.workers)},(_,i)=>workerData.i+i*workerData.workers))){
    try{game(seed,report);}catch(e){report.failures.push({seed,error:e.message,stack:e.stack.split('\n').slice(1,9).join(' | ')});}
  }
  parentPort.postMessage(report);
}else{
  const count=Number(process.argv[2]??10000),workers=Number(process.argv[3]??6);
  const results=await Promise.all(Array.from({length:workers},(_,i)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{i,count,workers,seeds:process.argv[4]?.split(",").map(Number)}});
    worker.on('message',r=>{console.log('worker',i,JSON.stringify(r.complete),r.failures.length);resolve(r);});
    worker.on('error',reject);
  })));
  const aggregate={count,turns:0,complete:{},actions:{},cards:{},failures:[]};
  for(const r of results){
    aggregate.turns+=r.turns;
    for(const key of ['complete','actions','cards'])for(const [id,n] of Object.entries(r[key]))aggregate[key][id]=(aggregate[key][id]??0)+n;
    aggregate.failures.push(...r.failures);
  }
  console.log('SUMMARY '+JSON.stringify(aggregate));
}







