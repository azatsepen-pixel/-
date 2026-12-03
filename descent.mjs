import {markUnitOwnership} from './card-state.mjs';
import {sealed} from './legacy.mjs';
import {protectedPair} from './identity.mjs';
import {backOnly} from './extra.mjs';
import {objectWard,loyalty} from './objects.mjs';
import {ability,rank,sweep} from './abilities.mjs';
const labels={conqueror:'Завоеватель',judge:'Судья',sage:'Мудрец',lord:'Властитель',unyielding:'Несокрушимый',punisher:'Каратель'};
const rows=['front','back'];
const units=g=>rows.flatMap(row=>g[row].flatMap((u,slot)=>u&&!sealed(u)?[{u,row,slot}]:[]));
function enemies(r,p){
 const i=r.players.indexOf(p);
 return r.players.flatMap((x,target)=>x!==p&&x.game.hp>0&&!protectedPair(r,i,target)?[{x,target}]:[]);
}
export function descentChoices(r,p,map){
 const g=p.game;
 if(!g.descentPending)return [];
 const result=[];
 for(const mode of Object.keys(labels)){
   if(g.descentFaces.includes(mode))continue;
   const action=(additional={})=>({kind:'descentFace',mode,label:'Нисхождение · '+labels[mode],...additional});
   if(!['judge','lord'].includes(mode))result.push(action());
   if(mode==='judge')for(const {x,target} of enemies(r,p))result.push(action({target,label:'Судья · '+x.name}));
   if(mode==='lord')for(const {x,target} of enemies(r,p))for(const {u,row,slot} of units(x.game)){
     const c=map.get(u.id);
     if(u.token||u.borrowed||u.id==='Ю-064'||u.equipment?.includes('М-052')||!u.id.startsWith('Ю-')||
       Number(c.stats.split('/')[0])>5||/Верность|Невосприимчивость/.test(c.ability)||loyalty(x.game,u,row)||
       u.blessings?.some(b=>b.loyalty))continue;
     const destRow=backOnly(c)?'back':'front';
     for(const [dest,occupant] of g[destRow].entries())if(!occupant)
       result.push(action({target,row,slot,targetRow:destRow,targetSlot:dest,label:'Властитель · '+c.name+' → '+(dest+1)}));
   }
 }
 return result;
}
export function activateDescent(r,p,b,map){
 const g=p.game;
 delete g.descentPending;
 g.descentFaces.push(b.mode);
 g.descentUses--;
 if(b.mode==='conqueror'||b.mode==='unyielding'){
   for(const {u} of units(g))(u.blessings??=[]).push({[b.mode==='conqueror'?'atk':'def']:3,ownStart:true});
   if(b.mode==='unyielding')g.hp=Math.min(30,g.hp+5);
 }
 if(b.mode==='sage'){
   for(let i=0;i<3&&g.deck.length;i++)(g.hand.length<10?g.hand:g.discard).push(g.deck.pop());
   g.faith=Math.min(10,g.faith+3);
 }
 if(b.mode==='judge')for(const {u} of units(r.players[b.target].game))
   if(!/Невосприимчивость/.test(map.get(u.id).ability))u.descentJudgeBy=r.players.indexOf(p);
 if(b.mode==='lord'){
   const opponent=r.players[b.target].game;
   g[b.targetRow][b.targetSlot]=opponent[b.row][b.slot];markUnitOwnership(g[b.targetRow][b.targetSlot],b.target);opponent[b.row][b.slot]=null;
 }
 if(b.mode==='punisher'){
   for(const {x} of enemies(r,p))for(const {u} of units(x.game))
     u.hp-=Math.max(0,4-Math.max(rank(ability(u,map),'Оберег'),objectWard(x.game,u,map)));
   for(const {x} of enemies(r,p))sweep(x.game,map);
 }
}
