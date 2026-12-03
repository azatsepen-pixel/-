import {isSin,empireUnit} from './ruler-extras.mjs';
import {thrallItems} from './named-placement.mjs';

export const thrallLevel=u=>(u.equipment??[]).filter(id=>thrallItems.has(id)).length;
export const sinTier=g=>{
 const board=[...(g.front??[]),...(g.back??[])].filter(Boolean);
 return board.some(u=>u.id==='Ю-061')?new Set(board.filter(u=>isSin(u.id)).map(u=>u.id)).size:0;
};
export const expansionReward=(g,u,n)=>{
 if(n&&empireUnit(u.id)&&!u.expanded){
  u.expanded=true;
  g.influence=Math.min(10,g.influence+n);
 }
};
export function syncThrall(g){
 for(const u of [...(g.front??[]),...(g.back??[])].filter(Boolean)){
  const bonus=thrallLevel(u)>=5?3:0,change=bonus-(u.thrallHealth??0);
  if(change){u.maxHp+=change;u.hp=Math.max(1,u.hp+change);u.thrallHealth=bonus;}
 }
}
