import {markUnitOwnership} from './card-state.mjs';
import { sealed } from './legacy.mjs';
import { protectedPair } from './identity.mjs';
import { loyalty } from './objects.mjs';
import { sweep } from './abilities.mjs';

const faces=[
  ['conqueror','Завоеватель','kills',3],
  ['judge','Судья','verdicts',3],
  ['sage','Мудрец','cards',5],
  ['lord','Властитель','conversions',2],
  ['unyielding','Несокрушимый','healthLost',10],
  ['punisher','Каратель','servantsLost',3],
];
const label = new Map(faces.map(([key,name])=>[key,name]));
export const faceName=key=>label.get(key);
const units = g => [...g.front,...g.back].filter(u=>u&&!sealed(u));

export const isMorgulServant = id => ['Ю-035','Ю-046','Р-074'].includes(id) ||
  /^Р-0(?:0[1-4]|2[1-6]|3[7-9]|4[0-2])$/.test(id);
export const activeFace = (g,key) => g.ruler==='П-008' && g.morgul?.active===key;
export function recordFace(g,key,amount=1){
  if(g.ruler!=='П-008'||amount<=0)return;
  const state=g.morgul??={progress:{},open:[],spent:[]};
  state.progress[key]=(state.progress[key]??0)+amount;
  for(const [face,,counter,threshold] of faces) {
    if((state.progress[counter]??0)>=threshold&&!state.open.includes(face))state.open.push(face);
  }
}
export const faithPrice = (g,c) => {
  const price=Number(c.stats.split('/')[0]);
  return activeFace(g,'sage')&&!g.firstFaithCard ? Math.max(1,price-1) : price;
};

function eligibleEnemy(r,p,index){
  return r.players[index]!==p&&r.players[index].game.hp>0&&!protectedPair(r,r.players.indexOf(p),index);
}
export function morgulChoices(r,p,map){
  const g=p.game, state=g.morgul;
  if(g.ruler!=='П-008'||!state?.open.length)return [];
  const choices=[];
  if(!state.switched)for(const mode of state.open)if(mode!==state.active)choices.push({kind:'faceSwitch',mode,label:'Принять лик: '+label.get(mode)});
  if(!state.restored&&g.buildings?.some(z=>z?.id==='З-054')){
    for(const mode of state.spent)choices.push({kind:'faceRestore',mode,label:'Престол Шести Ликов · восстановить: '+label.get(mode)});
  }
  const face=state.active;
  if(!face||state.spent.includes(face))return choices;
  const push=(data={},targetLabel='')=>choices.push({kind:'faceUse',mode:face,label:'Лик '+label.get(face)+targetLabel,...data});
  if(!['judge','lord'].includes(face)){push();return choices;}
  for(const [target,enemy] of r.players.entries()){
    if(!eligibleEnemy(r,p,target))continue;
    for(const row of ['front','back'])for(const [targetSlot,u] of enemy.game[row].entries()){
      if(!u||sealed(u))continue;
      const c=map.get(u.id);
      if(face==='judge'){
        if(!u.morgulJudged&&!/Невосприимчивость/.test(c.ability))push({target,targetRow:row,targetSlot},' · '+c.name);
        continue;
      }
      if(u.token||u.borrowed||u.id==='Ю-064'||u.equipment?.includes('М-052')||Number(c.stats.split('/')[0])>5||loyalty(enemy.game,u,row)||
        /Верность|Невосприимчивость/.test(c.ability)||u.blessings?.some(b=>b.loyalty))continue;
      for(const [slot,occupant] of g[row].entries())if(!occupant)push({target,targetRow:row,targetSlot,slot},' · '+c.name+' → '+(slot+1));
    }
  }
  return choices;
}
export function useMorgul(r,p,b,map){
  const g=p.game,state=g.morgul;
  if(b.kind==='faceSwitch'){state.active=b.mode;state.switched=true;return;}
  if(b.kind==='faceRestore'){state.spent.splice(state.spent.indexOf(b.mode),1);state.restored=true;return;}
  state.spent.push(b.mode);
  switch(b.mode){
    case 'conqueror':
      for(const u of units(g))(u.blessings??=[]).push({atk:3,endThisTurn:true});
      break;
    case 'judge':r.players[b.target].game[b.targetRow][b.targetSlot].morgulJudged=true;break;
    case 'sage':
      for(let i=0;i<3;i++)if(g.deck.length)(g.hand.length<10?g.hand:g.discard).push(g.deck.pop());
      g.faith=Math.min(10,g.faith+4);
      break;
    case 'lord': {
      const enemy=r.players[b.target].game;
      g[b.targetRow][b.slot]=enemy[b.targetRow][b.targetSlot];markUnitOwnership(g[b.targetRow][b.slot],b.target);
      enemy[b.targetRow][b.targetSlot]=null;
      recordFace(g,'conversions');
      break;
    }
    case 'unyielding':
      g.hp=Math.min(30,g.hp+8);
      for(const u of units(g))(u.blessings??=[]).push({def:2,expires:r.round+3});
      break;
    case 'punisher': {
      const enemies=r.players.filter((_,i)=>eligibleEnemy(r,p,i));
      for(const x of enemies)for(const u of units(x.game))u.hp-=3;
      for(const x of enemies)sweep(x.game,map);
      break;
    }
  }
}
