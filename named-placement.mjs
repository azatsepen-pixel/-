import {boostedHeal} from './objects.mjs';
import {protectedPair} from './identity.mjs';
import {summon,tokens} from './tokens.mjs';
import {ability,rank} from './abilities.mjs';
import {sealed,takeFromDeck} from './legacy.mjs';

const numeric=['Алчность','Бездействие','Братство','Возвращение','Возмездие','Воодушевление',
  'Гордыня','Горение','Единство','Контратака','Магическая связь','Магический источник','Милосердие','Натиск',
  'Оберег','Отлив','Пожирание','Предвидение','Приговор','Прилив','Пробитие','Проповедь','Разрастание',
  'Разрушение','Регенерация','Стая','Строй','Устрашение','Подавление','Усиление чар','Фехтование','Шипы','Яд','Ярость'];
export const thrallItems=new Set(['М-045','М-046','М-052','М-059','М-062']);
export function namedPlacementChoices(r,p,map,source=p.game.namedPlacement){
  if(!source)return [];
  const g=p.game;
  if(source.id==='М-076'||source.id==='Р-065'){
    const choices=source.id==='М-076'?g.front.flatMap((u,slot)=>u?[]:[{kind:'namedPlacement',targetSlot:slot,label:'Призвать иллюзию · '+(slot+1)}]):
      ['front','back'].flatMap(targetRow=>g[targetRow].flatMap((u,targetSlot)=>u&&u.hp>0&&!sealed(u)&&u.hp<u.maxHp&&(targetRow!==source.row||targetSlot!==source.slot)?[{kind:'namedPlacement',targetRow,targetSlot,label:'Исцелить · '+map.get(u.id).name}]:[]));
    return choices.length?[...choices,{kind:'namedPlacement',mode:'skip',label:'Пропустить'}]:[];
  }
  if(source.effect==='greatSummon'){
    if(g.mana<2)return [];
    const creatures=source.id==='Р-045'?[5,8]:[7,6];
    const valid=['front','back'].flatMap(row=>g[row].flatMap((u,slot)=>u?[]:
      creatures.map(n=>({kind:'namedPlacement',mode:[n,row,slot].join(':'),
        label:'Великий призыв · '+tokens[n-1].name+' → '+row+' '+(slot+1)}))));
    return valid.length?[...valid,{kind:'namedPlacement',mode:'skip',label:'Пропустить Великий призыв'}]:[];
  }
  if(source.effect==='intimidation'||source.effect==='suppression'){
    const title=source.effect==='intimidation'?'Устрашение':'Подавление';
    return r.players.flatMap((enemy,target)=>enemy===p||enemy.game.hp<=0||protectedPair(r,r.players.indexOf(p),target)?[]:
      ['front','back'].flatMap(row=>enemy.game[row].flatMap((u,slot)=>!u||sealed(u)||/Невосприимчивость/.test(ability(u,map))?[]:
        [{kind:'namedPlacement',target,targetRow:row,targetSlot:slot,label:title+' · '+map.get(u.id).name}])));
  }
  if(source.id==='М-060'||source.id==='М-061'){
    const eligible=g.deck.filter(id=>source.id==='М-060'?thrallItems.has(id):map.get(id)?.spell_school);
    const size=Math.min(eligible.length,source.id==='М-060'?1:2);
    if(!size)return [];
    const distinct=[...new Set(eligible)];
    const selections=size===1?distinct.map(id=>[id]):distinct.flatMap((id,i)=>[
      ...(eligible.filter(value=>value===id).length>=2?[[id,id]]:[]),...distinct.slice(i+1).map(second=>[id,second]),
    ]);
    return selections.map(ids=>({kind:'namedPlacement',mode:ids.join(','),label:'Найти · '+ids.map(id=>map.get(id).name).join(' + ')}));
  }
  if(source.id!=='Ю-049')return [];
  const choices=new Map();
  for(const [target,enemy] of r.players.entries()){
    if(enemy===p||enemy.game.hp<=0||protectedPair(r,r.players.indexOf(p),target))continue;
    for(const u of [...enemy.game.front,...enemy.game.back]){
      if(!u||sealed(u))continue;
      const a=ability(u,map);
      for(const key of numeric){
        const n=Math.min(2,rank(a,key));
        if(n)choices.set(key+' '+n,{kind:'namedPlacement',mode:key+' '+n,label:'Копировать · '+key+' '+(n===1?'I':'II')});
      }
    }
  }
  return [...choices.values()];
}
export function beginNamedPlacement(r,p,c,row,slot,map){
  const source={id:c.id,row,slot};
  if(['Р-045','Р-046'].includes(c.id))source.effect='greatSummon';
  else if(rank(c.ability,'Устрашение'))source.effect='intimidation';
  else if(rank(c.ability,'Подавление'))source.effect='suppression';
  else if(!['Ю-049','М-060','М-061','М-076','Р-065'].includes(c.id))return;
  if(namedPlacementChoices(r,p,map,source).length)p.game.namedPlacement=source;
}
export function finishNamedPlacement(r,p,b,map){
  const g=p.game,source=g.namedPlacement;
  delete g.namedPlacement;
  if(source.id==='М-076'||source.id==='Р-065'){
    if(b.mode==='skip')return;
    if(source.id==='М-076')summon(g,map,11,r.round,'front',b.targetSlot);
    else boostedHeal(g,g[b.targetRow][b.targetSlot],1);
    return;
  }
  if(source.effect==='greatSummon'){
    if(b.mode==='skip')return;
    const [n,row,slot]=b.mode.split(':');
    if(!summon(g,map,+n,r.round,row,+slot))throw Error('Нет свободной ячейки');
    g.mana-=2;return;
  }
  if(source.effect==='intimidation'||source.effect==='suppression'){
    const v=r.players[b.target].game[b.targetRow][b.targetSlot];
    const origin=g[source.row][source.slot];
    if(source.effect==='intimidation')(v.blessings??=[]).push({atk:-rank(ability(origin,map),'Устрашение'),expires:r.round+1});
    else (v.blessings??=[]).push({def:-rank(ability(origin,map),'Подавление'),targetEndTurn:true});
    return;
  }
  if(source.id==='Ю-049'){
    g[source.row][source.slot].copiedAbility=b.mode;
    const effect=b.mode.startsWith('Устрашение ')?'intimidation':b.mode.startsWith('Подавление ')?'suppression':undefined;
    if(effect){source.effect=effect;if(namedPlacementChoices(r,p,map,source).length)g.namedPlacement=source;}
  } else takeFromDeck(g,b.mode.split(','));
}

