import {protectedPair} from './identity.mjs';
import {sealed} from './legacy.mjs';
import {ability} from './abilities.mjs';
import {boostedHeal} from './objects.mjs';
const rows=['front','back'];
const occupants=(g,map)=>rows.flatMap(row=>g[row].flatMap((u,slot)=>u&&u.hp>0&&!sealed(u)?[{u,row,slot,name:map.get(u.id).name}]:[]));
const pairs=list=>list.flatMap((x,i)=>list.slice(i+1).map(y=>[x,y]));
const key=x=>x.row+':'+x.slot;
const read=(g,k)=>{const [row,slot]=k.split(':');return g[row][Number(slot)];};
const hostile=new Set(['М-065','М-070','М-074','Р-081']);
export const neutralAction=c=>c?.neutral&&!c.stats.includes('/');
export function neutralChoices(r,p,c,map){
 const g=p.game;
 const single=(x,label)=>({kind:'neutral',row:x.row,slot:x.slot,label:label+' · '+x.name});
 const own=occupants(g,map);
 const id=c.id;
 if(hostile.has(id)){
  return r.players.flatMap(({game},target)=>{
   if(target===r.players.indexOf(p)||game.hp<=0||protectedPair(r,r.players.indexOf(p),target))return [];
   const enemies=occupants(game,map).filter(x=>id!=='М-065'||!/Невосприимчивость/.test(ability(x.u,map)));
   if(id==='М-074')return pairs(enemies).filter(([a,b])=>a.row===b.row).map(([a,b])=>({...single(a,c.name),target,targetSlot:b.slot,label:c.name+' · '+a.name+' и '+b.name}));
   return enemies.map(x=>({...single(x,c.name),target}));
  });
 }
 if(id==='М-068')return g.deck.length>=2?[{kind:'neutral',mode:'keep',label:'Оставить сверху · '+map.get(g.deck.at(-1)).name},{kind:'neutral',mode:'swap',label:'Переставить наверх · '+map.get(g.deck.at(-2)).name}]:[];
 if(id==='Р-079')return [{kind:'neutral',label:'Получить 1 золото и 1 влияние'}];
 if(id==='М-069')return own.filter(({u})=>!u.immobilized&&!u.prison).flatMap(x=>g[x.row].flatMap((u,targetSlot)=>u?[]:[{...single(x,c.name),targetSlot,label:c.name+' · '+x.name+' → '+(targetSlot+1)}]));
 if(id==='М-073')return pairs(own.filter(({u})=>!u.immobilized&&!u.prison)).filter(([a,b])=>a.row===b.row).map(([a,b])=>({...single(a,c.name),targetSlot:b.slot,label:c.name+' · '+a.name+' и '+b.name}));
 if(id==='Р-082'||id==='Р-083'){
  const eligible=id==='Р-082'?own.filter(({u})=>u.hp<u.maxHp):own;
  return [...eligible.map(x=>[x]),...pairs(eligible)].map(group=>({kind:'neutral',mode:group.map(key).join(','),label:c.name+' · '+group.map(x=>x.name).join(' и ')}));
 }
 return own.filter(({u})=>id==='М-066'?u.hp<u.maxHp:id==='М-072'?u.burn||u.poison||u.immobilized:id==='Р-078'?u.hp<u.maxHp||u.poison:true).map(x=>single(x,c.name));
}
export function resolveNeutral(r,p,b,c,map,{damage,shell,power}){
 const g=p.game,u=g[b.row]?.[b.slot];
 const buff=(v,modifiers)=>(v.blessings??=[]).push({id:c.id,ownStart:true,...modifiers});
 const enemy=r.players[b.target]?.game;
 switch(c.id){
  case 'М-065': {const v=enemy[b.row][b.slot];if(!shell(r,v,map))v.burn=Math.max(1,v.burn||0);break;}
  case 'М-066':boostedHeal(g,u,2);break;
  case 'М-067':buff(u,{ward:1});break;
  case 'М-068':if(b.mode==='swap'){const n=g.deck.length;[g.deck[n-1],g.deck[n-2]]=[g.deck[n-2],g.deck[n-1]];}break;
  case 'М-069':
  case 'М-073':[g[b.row][b.slot],g[b.row][b.targetSlot]]=[g[b.row][b.targetSlot],u];break;
  case 'М-070':
  case 'М-074':
   for(const slot of c.id==='М-074'?[b.slot,b.targetSlot]:[b.slot]){
    const target=enemy[b.row][slot];
    if(target&&!shell(r,target,map))damage(enemy,b.row,slot,3+power,map,true);
   }
   break;
  case 'М-071':buff(u,{def:2});break;
  case 'М-072':delete u.burn;delete u.poison;delete u.immobilized;break;
  case 'Р-077':buff(u,{def:1});break;
  case 'Р-078':boostedHeal(g,u,2);delete u.poison;break;
  case 'Р-079':for(const resource of ['gold','influence'])g[resource]=Math.min(10,g[resource]+1);break;
  case 'Р-080':buff(u,{loyalty:true,loyal:true});break;
  case 'Р-081':damage(enemy,b.row,b.slot,2,map);break;
  case 'Р-082':for(const k of b.mode.split(','))boostedHeal(g,read(g,k),2);break;
  case 'Р-083':for(const k of b.mode.split(','))buff(read(g,k),{ward:1});break;
  case 'Р-084':buff(u,{def:2,ward:2});break;
 }
}
