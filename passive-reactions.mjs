import {protectedPair} from './identity.mjs';
import {ability,rank,hurt,sweep} from './abilities.mjs';
import {resourceLimit,damageRuler,capture,reduceRulerDamage} from './objects.mjs';
const units=g=>['front','back'].flatMap(row=>g[row].flatMap((u,slot)=>u?[{u,row,slot}]:[]));
export function absorbHostileSpell(r,p,map){
 const source=r.players.indexOf(p);
 for(const [target,x] of r.players.entries()){
  if(x===p||x.game.hp<=0||protectedPair(r,source,target))continue;
  const g=x.game;
  for(const {u} of units(g)){
   const n=rank(ability(u,map),'Поглощение магии');
   if(n&&u.absorptionRound!==r.round){u.absorptionRound=r.round;g.mana=Math.min(resourceLimit(g,'mana'),g.mana+n);}
  }
 }
}
export function spellShell(r,u,map){
 if(!u||u.shellRound===r.round||!/Магический панцирь/.test(ability(u,map)))return false;
 u.shellRound=r.round;return true;
}
const validDefenders=(r,p,map)=>p.game.sacrificeRound===r.round?[]:units(p.game).filter(({u})=>
 /Самопожертвование/.test(ability(u,map))&&u.hp>0);
export function offerSacrifice(r,target,damage,map){
 if(!damage||!validDefenders(r,r.players[target],map).length)return false;
 r.pendingSacrifice={source:r.turn,target,damage};
 r.phase='sacrifice';
 return true;
}
export function hitRuler(r,p,target,damage,map,traits){
 const g=p.game,enemy=r.players[target].game;
 if(traits)damage=reduceRulerDamage(enemy,damage,r,traits);
 if(offerSacrifice(r,target,damage,map))return;
 damageRuler(enemy,damage,r);
 if(enemy.hp===0){
  for(const k of ['gold','faith','mana','influence'])g[k]=Math.min(resourceLimit(g,k),g[k]+Math.floor(enemy[k]/2));
  capture(g,enemy,r,map);
 }
}
export function sacrificeChoices(r,p,map){
 if(r.players[r.pendingSacrifice?.target]!==p)return [];
 return [{kind:'sacrifice',mode:'pass',label:'Принять урон правителем'},
  ...validDefenders(r,p,map).map(({u,row,slot})=>({kind:'sacrifice',row,slot,label:'Самопожертвование · '+map.get(u.id).name}))];
}
export function resolveSacrifice(r,p,b,map){
 const pending=r.pendingSacrifice,g=p.game;
 if(b.action!=='extra'||!sacrificeChoices(r,p,map).some(c=>['kind','mode','row','slot'].every(k=>c[k]===b[k])))throw Error('Недопустимая реакция');
 delete r.pendingSacrifice;r.phase='battle';
 if(b.mode==='pass'){
  const victor=r.players[pending.source].game;
  damageRuler(g,pending.damage,r);
  if(g.hp===0){
   for(const k of ['gold','faith','mana','influence'])victor[k]=Math.min(resourceLimit(victor,k),victor[k]+Math.floor(g[k]/2));
   capture(victor,g,r,map);
  }
 }else{
  g.sacrificeRound=r.round;
  hurt(g[b.row][b.slot],pending.damage);
  sweep(g,map);
 }
 if(r.players.filter(x=>x.game.hp>0).length<=1)r.phase='finished';
}
