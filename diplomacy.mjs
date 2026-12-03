import {protectedPair} from './identity.mjs';
import {resourceLimit} from './objects.mjs';

const settings={
 'Д-001':{cost:1,duration:2},'Д-002':{cost:2,duration:3,trade:['gold','influence']},
 'Д-003':{cost:3,duration:3},'Д-004':{cost:2,duration:2,trade:['mana','faith']},
};
const pairKey=(a,b)=>Math.min(a,b)+':'+Math.max(a,b);
const livingPlayers=r=>r.players.filter(p=>p.game.hp>0).length;
export function diplomacyChoices(r,p,map){
 if(livingPlayers(r)<3)return [];
 const a=r.players.indexOf(p),results=[];
 for(const [target,partner] of r.players.entries()){
  if(target===a||partner.game.hp<=0||protectedPair(r,a,target)||r.round<(r.pactCooldowns?.[pairKey(a,target)]??0))continue;
  for(const [id,{cost,trade}] of Object.entries(settings)){
   if(p.game.influence<cost||partner.game.influence<cost)continue;
   const title=map.get(id).name+' · '+partner.name;
   if(id==='Д-003'){
    for(const [common,enemy] of r.players.entries())if(common!==a&&common!==target&&enemy.game.hp>0&&
       !protectedPair(r,a,common)&&!protectedPair(r,target,common))
     results.push({kind:'diplomacy',mode:id,target,targetSlot:common,label:title+' против '+enemy.name});
   }else if(trade){
    for(const forward of [true,false])results.push({kind:'diplomacy',mode:id,target,targetSlot:Number(forward),
     label:title+' · первый ресурс передаёт '+(forward?p.name:partner.name)});
   }else results.push({kind:'diplomacy',mode:id,target,label:title});
  }
 }
 return results;
}
export function proposePact(r,p,b){
 r.eventDecision={kind:'pact',target:b.target,id:b.mode,option:b.targetSlot};
 r.phase='eventDecision';
}
export function resolvePact(r,b){
 const proposal=r.eventDecision;
 if(b.mode==='accept'){
  const {cost,duration}=settings[proposal.id];
  const a=r.turn,t=proposal.target;
  const g=r.players[a].game,h=r.players[t].game;
  if(livingPlayers(r)<3||g.hp<=0||h.hp<=0||protectedPair(r,a,t)||r.round<(r.pactCooldowns?.[pairKey(a,t)]??0))throw Error('Сейчас нельзя заключить пакт');
  if(g.influence<cost||h.influence<cost)throw Error('Недостаточно влияния');
  g.influence-=cost;h.influence-=cost;
  (r.pacts??=[]).push({id:proposal.id,a,b:t,expires:r.round+duration+1,
   firstRound:r.round+1,option:proposal.option});
 }
 delete r.eventDecision;r.phase='battle';
}
export function tradeRound(r){
 for(const pact of r.pacts??[]){
  const trade=settings[pact.id]?.trade;
  if(!trade||r.round<pact.firstRound||r.round>=pact.expires)continue;
  const [first,second]=trade;
  const a=r.players[pact.option?pact.a:pact.b].game,b=r.players[pact.option?pact.b:pact.a].game;
  if(a.hp<=0||b.hp<=0||a[first]<1||b[second]<1||b[first]>=resourceLimit(b,first)||a[second]>=resourceLimit(a,second))continue;
  a[first]--;b[first]++;b[second]--;a[second]++;
 }
}
export function pactBonus(r,player,target){
 return Number((r.pacts??[]).some(z=>z.id==='Д-003'&&z.option===target&&z.expires>r.round&&[z.a,z.b].includes(player)&&r.players[z.option].game.hp>0));
}
function recordTermination(r,pact,expired){
 const key=pairKey(pact.a,pact.b),until=expired?r.round+1:r.round+2;
 const cooldowns=r.pactCooldowns??={};
 cooldowns[key]=Math.max(cooldowns[key]??0,until);
}
export function endPact(r,index){
 const [pact]=r.pacts.splice(index,1);
 recordTermination(r,pact,false);
 return pact;
}
export function cleanPacts(r){
 if(!r.pacts)return;
 const enough=livingPlayers(r)>=3;
 r.pacts=r.pacts.filter(pact=>{
  const expired=pact.expires<=r.round;
  const active=enough&&!expired&&r.players[pact.a].game.hp>0&&r.players[pact.b].game.hp>0&&
    (pact.id!=='Д-003'||r.players[pact.option].game.hp>0);
  if(!active)recordTermination(r,pact,expired);
  return active;
 });
}
