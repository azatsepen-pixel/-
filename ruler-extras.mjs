import {protectedPair} from './identity.mjs';
import {directMagic,takeFromDeck} from './legacy.mjs';
import {sweep} from './abilities.mjs';
import {raceOf} from './identity.mjs';

const rows=['front','back'];
const army=g=>rows.flatMap(row=>g[row].filter(Boolean));
export const isSin=id=>['Ю-049','Ю-050','Ю-051','Ю-052','Ю-053','Ю-061','М-058'].includes(id);
export const empireUnit=id=>['Ю-004','Ю-005','Ю-024','Ю-025','Ю-038','Ю-055','Ю-058','М-003'].includes(id);
export const brokelonUnit=id=>['dryad','ent'].includes(raceOf(id));
const gain=(g,k,n)=>g[k]=Math.min(10,g[k]+n);
function pairs(items){
  return [...items.map(v=>[v]),...items.flatMap((v,i)=>items.slice(i+1).map(w=>[v,w]))];
}
export function additionalRulerChoices(r,p,map){
  const g=p.game;
  if(g.rulerUsed)return [];
  switch(p.ruler){
    case 'П-002':return pairs([...new Set(g.deck.filter(isSin))]).map(ids=>({kind:'extraRuler',mode:ids.join(','),
      label:'Руздон · найти Грехи: '+ids.map(id=>map.get(id).name).join(', ')}));
    case 'П-004':return army(g).some(u=>empireUnit(u.id))?[{kind:'extraRuler',label:'Имперский приказ'}]:[];
    case 'П-005':return [{kind:'extraRuler',label:'Оба цикла приливов'}];
    case 'П-006': {
      const slots=g.front.flatMap((u,slot)=>u?[]:[slot]);
      return [[],...pairs(slots)].map(list=>({kind:'extraRuler',mode:list.join(','),
        label:'Эйлен’Тара · призвать энтов '+(list.length?list.map(i=>i+1).join(', '):'· только усилить союзников')}));
    }
    case 'П-007':return r.players.flatMap((x,target)=>x!==p&&x.game.hp>0&&army(x.game).length&&
      !protectedPair(r,r.players.indexOf(p),target)?[{kind:'extraRuler',target,label:'Аурегон · урон всем юнитам '+x.name}]:[]);
    default:return [];
  }
}
export function useAdditionalRuler(r,p,b,map){
  const g=p.game;
  g.rulerUsed=true;
  if(p.ruler==='П-002'){
    const ids=b.mode.split(',');
    const available=Math.max(0,10-g.hand.length);
    const start=g.hand.length;
    takeFromDeck(g,ids);
    g.ruzdonDiscount={slots:Array.from({length:Math.min(available,ids.length)},(_,i)=>start+i),until:(g.turnNumber??0)+1};
  }else if(p.ruler==='П-004'){
    for(const u of army(g))if(empireUnit(u.id))(u.blessings??=[]).push({atk:3,pierce:2,emperorUntil:(g.turnNumber??0)+1});
  }else if(p.ruler==='П-005'){
    gain(g,'mana',3);g.oceanUntil=r.round+3;
  }else if(p.ruler==='П-006'){
    const [,atk,maxHp,def]=map.get('Ю-042').stats.split('/').map(Number);
    for(const slot of b.mode.split(',').filter(Boolean).map(Number))
      g.front[slot]={id:'Ю-042',atk,baseAtk:atk,maxHp,hp:maxHp,def,used:true,acted:false,summonedRound:r.round};
    for(const u of army(g))if(brokelonUnit(u.id)){u.maxHp+=2;u.hp+=2;}
  }else if(p.ruler==='П-007'){
    const enemy=r.players[b.target].game;
    for(const row of rows)for(const [slot,u] of enemy[row].entries())if(u)directMagic(enemy,row,slot,4,map,false);
    sweep(enemy,map);
  }
}
export function endRulerTurn(g){
  if(g.ruzdonDiscount?.until<=g.turnNumber)delete g.ruzdonDiscount;
  for(const u of army(g))u.blessings=(u.blessings??[]).filter(b=>b.emperorUntil===undefined||b.emperorUntil>g.turnNumber);
}
export function emperorKill(g){
  if(g.ruler!=='П-004'||g.emperorKillUsed)return;
  g.emperorKillUsed=true;gain(g,'gold',2);gain(g,'influence',1);
}
