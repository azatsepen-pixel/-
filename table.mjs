import {absorbHostileSpell,hitRuler,sacrificeChoices,resolveSacrifice} from './passive-reactions.mjs';
import {syncThrall,sinTier,thrallLevel} from './passive-groups.mjs';
import {isSin} from './ruler-extras.mjs';
import {royalRedania} from './objects.mjs';
import {beginNamedPlacement} from './named-placement.mjs';
import {tradeRound,pactBonus,cleanPacts} from './diplomacy.mjs';
import {descentChoices,activateDescent} from './descent.mjs';
import {eventDecisionChoices,resolveEventDecision,damageDragon,dragonRoundEnd} from './greater-events.mjs';
import {emperorKill} from './ruler-extras.mjs';
import {clearTemporary} from './legacy.mjs';
import {removeHandCard,settleForeignDiscards} from './card-state.mjs';
import { sealed, payManaCards, hypnosisChoices } from './legacy.mjs';
import { activeFace, recordFace, faithPrice } from './morgul.mjs';
import { chambers, defender, destroyObject, hasObject, preventDefeat, unitPlaced, unitPrice, vote, syncElderHealth, verdictBonus, objectChoices, resolveStartObject, boostedHeal, resourceLimit, micentiusKill } from './objects.mjs';
import { protectedPair } from './identity.mjs';
import {summon} from './tokens.mjs';
import {extra,extraChoices,validateExtra,consumeCounteredSpell,prepareStart,extraStartChoices,resolveExtraStart,extraEnd,expire,backOnly,rulerChoices,magicLink,alinaForesightChoices,useAlina} from './extra.mjs';
import {eventChoices,playEvent} from './events.mjs';
import {ability,rank,stats,readyUnits,wardValue,unitStartChoices,unitEndChoices,resolveUnitEffect,survivalOptions,resolveSurvival,sweep,onHit,onKill,hurt} from './abilities.mjs';
const resources=['gold','faith','mana','influence'];
const fail=m=>{throw Error(m)};
export function initTable(r,map){for(const p of r.players){Object.assign(p.game,{hp:30,front:Array(4).fill(null),back:Array(4).fill(null),discard:[],territories:p.ruler==='П-002'?2:1,played:0,buildings:Array(5).fill(null),votes:0,ruler:p.ruler,redaniaSide:p.ruler==='П-003'?(p.redaniaSide??'royal'):undefined});}for(const [seat,p] of r.players.entries()){p.game.round=1;p.game.seat=seat;}r.log=[];r.turn=0;r.round=1;r.phase='income';}
export function tableAction(r,p,b,map){
  if(r.phase==='sacrifice')resolveSacrifice(r,p,b,map);else if(r.phase==='survival')resolveSurvivalChoice(r,p,b,map);else processTableAction(r,p,b,map);
  if(r.phase!=='survival'&&hasSurvivalChoice(r)){r.survivalResume=r.phase;r.phase='survival';}
  for(const {game} of r.players)syncThrall(game);
  settleForeignDiscards(r);
  cleanPacts(r);
  for(const {game} of r.players){
    if(resourceLimit(game,'mana')===10){game.mana=Math.min(10,game.mana);delete game.sphereCharges;}
  }
}
function processTableAction(r,p,b,map){
  if(b.action==='spell')b={...b,action:'extra',kind:'magic'};
  if(r.phase==='eventDecision'){resolveEventDecision(r,p,b,map,playEvent,extra);return;}
  if(r.phase==='reaction'){resolveReaction(r,p,b,map);return;}
  if(r.phase==='battle'&&r.players[r.turn]===p&&b.action==='extra'&&b.kind==='allySpell'){validateExtra(r,p,b,map);r.eventDecision={kind:'castConsent',target:b.target,action:{...b}};r.phase='eventDecision';return;}
  if(maybeMagicReaction(r,p,b,map))return;
  applyResolvedAction(r,p,b,map);
}
function applyResolvedAction(r,p,b,map){
  const card=['play','extra'].includes(b.action)?p.game.hand?.[b.index]:undefined;
  const groups=r.players.map(x=>[...x.game.front,...x.game.back].filter(Boolean));
  const health=r.players.map(x=>x.game.hp);
  applyTableAction(r,p,b,map);
  if(card&&['М','Р'].includes(card[0])){
    recordFace(p.game,'cards');
    if(card[0]==='Р')p.game.firstFaithCard=true;
  }
  for(const [i,x] of r.players.entries()){
    recordFace(x.game,'healthLost',health[i]-x.game.hp);
    if(x!==p){const kills=groups[i].filter(u=>u.hp<=0&&!x.game.front.includes(u)&&!x.game.back.includes(u)).length;if(kills){recordFace(p.game,'kills',kills);emperorKill(p.game);}}
  }
  if(r.phase==='battle'&&r.players.filter(x=>x.game.hp>0).length<=1)r.phase='finished';
  for(const x of r.players)for(const u of [...x.game.front,...x.game.back])if(u?.blessings)u.blessings=u.blessings.filter(b=>!b.pactKey||r.pacts?.some(z=>z.allianceKey===b.pactKey&&z.expires>r.round));
  syncElderHealth(r);
}
function applyTableAction(r,p,b,map){let g=p.game;if(r.players[r.turn]!==p)fail('Не ваш ход');if(b.action==='income'){if(r.phase!=='income'||!resources.includes(b.resource))fail('Выберите ресурс');for(const k of resources)g[k]=Math.min(resourceLimit(g,k),g[k]+1+(k===b.resource?2:0));g.played=0;g.bought=false;delete g.healingUsed;delete g.eirwenUsed;delete g.firstFaithCard;if(g.morgul)g.morgul.switched=false;prepareStart(r,p,map);readyUnits(g,map);g.turnEffects=[...unitStartChoices(g,map),...extraStartChoices(p,map)];if(g.descentUses>0&&r.round<g.descentUntil)g.turnEffects.push({kind:'startDescent',label:'Выбрать лик Нисхождения'});if(g.deck.length>1)for(const row of ['front','back'])for(const [slot,u] of g[row].entries()){
   if(!u||u.judgeBy!==undefined||u.morgulJudged)continue;
   for(const id of [u.id,...(u.equipment??[])]){
     const level=rank(id===u.id?ability(u,map):map.get(id).ability,'Предвидение');
     if(level)g.turnEffects.push({kind:'startAlina',row,slot,mode:String(level),label:'Предвидение · '+map.get(id).name});
   }
 }r.phase='startEffects';continueTurn(r,p,map);return;}
 if(r.phase==='startEffects'||r.phase==='endEffects'){
   const choices=r.phase==='endEffects'?g.turnEffects:startChoices(r,p,map);
   const selected=choices.find(x=>['kind','row','slot','mode','targetRow','targetSlot'].every(key=>x[key]===b[key]));
   if(b.action!=='extra'||!selected)fail('Выберите эффект хода');
   resolveTurnChoice(r,p,selected,map);
   continueTurn(r,p,map);
   return;
 }
 if(r.phase!=='battle')fail('Сначала выберите доход');
 if(g.namedPlacement&&!g.hypnosisPlacement&&(b.action!=='extra'||b.kind!=='namedPlacement'))fail('Завершите действие размещения');
 if(g.descentPending&&(b.action!=='extra'||b.kind!=='descentFace'))fail('Выберите лик Нисхождения');
 if(g.hypnosisPlacement&&(b.action!=='extra'||b.kind!=='legacyHypnosis'))fail('Выберите цель Гипноза');
 if(g.alinaPlacement&&(b.action!=='extra'||b.kind!=='alinaIllusions'))fail('Завершите Совершенную иллюзию');
 if(b.action==='extra'){extra(r,p,b,map);return;}if(b.action==='event'){playEvent(r,p,b,map);return;}if(b.action==='ruler'){const o=rulerOption(r,p);if(!o.enabled)fail(o.reason);g.rulerUsed=true;g.hp=Math.min(30,g.hp+6);for(const u of [...g.front,...g.back].filter(Boolean)){boostedHeal(g,u,6);clearTemporary(u);}r.log.push(p.name+': Алители — исцеление и очищение');return;}if(b.action==='attack'){attack(r,p,b,map);return;}if(b.action==='end'){for(const row of ['front','back'])for(const [slot,u] of g[row].entries())if(u&&!u.used&&thrallLevel(u)>=4&&options(r,p,map).attacks[row+':'+slot]?.length)fail('Носитель Наследия Тралла должен атаковать');g.turnEffects=unitEndChoices(g,map);r.phase='endEffects';continueTurn(r,p,map);return;}if(b.action==='play'){let i=b.index,j=b.slot,row=b.row;if(!Number.isInteger(i)||!Number.isInteger(j)||j<0||!['front','back'].includes(row)||j>=g[row].length||!g.hand[i]||g[row][j]||g.played>=3)fail('Недопустимое размещение');let c=map.get(g.hand[i]);let m=c.stats.match(/^(\d+)\/(\d+)\/(\d+)\/(\d+)$/);if(!['Ю','Р','М'].includes(c.id[0])||!m)fail('Пока доступны только обычные юниты с числовой стоимостью');if(row==='back'&&!backOnly(c))fail('Для теста задний ряд доступен только при явном указании');if(row==='front'&&backOnly(c))fail('Для теста эта карта размещается в заднем ряду');let cost=c.id.startsWith('Р-')?faithPrice(g,c):unitPrice(g,c,r.round,i), resource=({Ю:"gold",Р:"faith",М:"mana"})[c.id[0]];if(g[resource]<cost)fail('Недостаточно ресурса: '+resource);g[resource]-=cost;if(resource==='mana')payManaCards(g,cost);if(c.id[0]==="Р"&&p.ruler==="П-001")vote(g);removeHandCard(g,i);g[row][j]={id:c.id,atk:+m[2],hp:+m[3],maxHp:+m[3],baseAtk:+m[2],summonedRound:r.round,def:+m[4],acted:false,used:!/Стремительность/.test(c.ability)};unitPlaced(g,c,g[row][j]);if(c.id==='Р-066'&&[...g.front,...g.back].some(u=>u&&u!==g[row][j]&&u.id.startsWith('Р-')&&!sealed(u)))g.faith=Math.min(10,g.faith+1);beginNamedPlacement(r,p,c,row,j,map);if(['М-025','М-049','М-058'].includes(c.id))g.alinaPlacement=true;if(c.id==='Ю-056'&&hypnosisChoices(r,p,map).length)g.hypnosisPlacement=true;if(c.id==='Ю-057')for(const v of [...g.front,...g.back])if(v&&v!==g[row][j])(v.blessings??=[]).push({atk:2,def:1,expires:r.round+2});if(resource==='gold'&&g.mobilization?.left&&r.round<=g.mobilization.expires){if(g.mobilization.first){g[row][j].used=false;g.mobilization.first=false;}g.mobilization.left--;}if(/^Р-03[0-3]$/.test(c.id))summon(g,map,Number(c.id.slice(2))-29,r.round);if(c.id==='Ю-043')summon(g,map,21,r.round);if(c.id==='М-004')summon(g,map,11,r.round);if(c.id==='М-006'&&g.mana>=1&&summon(g,map,10,r.round))g.mana--;if(c.id.startsWith("М-"))magicLink(g,map);g.played++;return;}fail('Неизвестное действие');}
function startChoices(r,p,map) {
  const g=p.game;
  if(g.alinaForesight)return alinaForesightChoices(g,map);
  if(g.descentPending)return descentChoices(r,p,map);
  const pending=objectChoices(g,map).filter(x=>g.buildings[x.slot]?.pendingHeal||g.buildings[x.slot]?.pendingArtifact);
  if(pending.length)return pending;
  const objectEffects=(g.startObjects??[]).map(slot=>({kind:'startObject',slot,label:'Применить: '+map.get(g.buildings[slot].id).name}));
  return [...(g.turnEffects??[]).filter(effect=>effect.mode!=='regenerate'&&(!effect.row||g[effect.row][effect.slot])),...objectEffects];
}
function resolveTurnChoice(r,p,b,map) {
  const g=p.game;
  if(b.kind==='descentFace'){activateDescent(r,p,b,map);return;}
  if(b.kind==='alinaForesight'){useAlina(r,p,b,map);delete g.alinaForesight;return;}
  if(b.kind==='object'){extra(r,p,b,map);return;}
  if(b.kind==='startObject'&&g.buildings[b.slot]?.id==='З-032'&&g.deck.length>1)g.alinaForesight=2;
  if(b.kind==='startObject'){resolveStartObject(r,g,b.slot,map);sweep(g,map);return;}
  g.turnEffects.splice(g.turnEffects.indexOf(b),1);
  if(b.kind==='startDescent')g.descentPending=true;
  else if(b.kind==='startAlina'&&g.deck.length>1)g.alinaForesight=Number(b.mode);
  else if(b.kind==='turnUnit')resolveUnitEffect(g,b,map);
  else if(b.kind==='startNamed')resolveExtraStart(r,p,b,map);
  g.turnEffects=g.turnEffects.filter(effect=>!effect.row||g[effect.row][effect.slot]);
}
function continueTurn(r,p,map) {
  const g=p.game;
  const choices=()=>r.phase==='endEffects'?g.turnEffects:startChoices(r,p,map);
  if(hasSurvivalChoice(r))return;
  if(r.phase==='startEffects'){
    const regeneration=g.turnEffects.filter(effect=>effect.kind==='turnUnit'&&effect.mode==='regenerate');
    for(const effect of regeneration){
      if(g[effect.row][effect.slot]?.hp>0)resolveTurnChoice(r,p,effect,map);
      else g.turnEffects=g.turnEffects.filter(candidate=>candidate!==effect);
    }
  }
  let available=choices();
  while(available.length===1&&!['object','alinaForesight','descentFace'].includes(available[0].kind)){
    resolveTurnChoice(r,p,available[0],map);
    if(hasSurvivalChoice(r))return;
    available=choices();
  }
  if(available.length)return;
  if(r.phase==='endEffects'){
    for(const u of [...g.front,...g.back])if(u){delete u.frozen;delete u.disease;u.blessings=(u.blessings||[]).filter(b=>!b.endThisTurn);}
    extraEnd(g,map);
    delete g.rebelRally;delete g.betrayalTarget;
    advance(r,map);
    return;
  }
  preventDefeat(g,r);
  if(g.hp<=0){advance(r,map);return;}
  if(g.deck.length){const id=g.deck.pop();(g.hand.length<10?g.hand:g.discard).push(id);}
  else g.hp-=2;
  preventDefeat(g,r);
  for(const u of [...g.front,...g.back])if(u)u.greed=false;
  r.phase='battle';
  if(g.hp<=0)advance(r,map);
}
function advance(r,map){let alive=r.players.filter(p=>p.game.hp>0);if(alive.length<=1){r.phase='finished';return;}do{r.turn++;if(r.turn===r.players.length){r.log=[];r.turn=0;r.round++;dragonRoundEnd(r,map);cleanPacts(r);tradeRound(r);for(const p of r.players)p.game.round=r.round;expire(r)}}while(r.players[r.turn].game.hp<=0);r.phase='income';}

function recordAttack(r,p,b,unit,target){
 const animation={sequence:(r.attackSequence??0)+1,
  source:r.players.indexOf(p)+':'+b.row+':'+b.slot,
  destination:b.target+':'+b.targetRow+':'+b.targetSlot,
  sourceId:unit.id,targetId:target?.id};
 r.attackSequence=animation.sequence;
 (r.attackAnimations??=[]).push(animation);
 if(r.attackAnimations.length>24)r.attackAnimations.shift();
}
function attack(r,p,b,map){
 if(b.targetRow==='dragon'){const {g,u,a,ranged}=attackCheck(r,p,b,map);u.used=true;u.acted=true;if(u.hypnosis){delete u.hypnosis;return;}u.attacked=true;recordAttack(r,p,b,u);const pierce=rank(a,'Пробитие')+(ranged?0:rank(a,'Фехтование'));damageDragon(r,p,Math.max(1,stats(g,u,b.row,b.slot,r.round,map).atk-Math.max(0,r.dragon.def-pierce)));return;}
 const {g,t,u,a,ranged,enemy,v,def,building}=attackCheck(r,p,b,map);
 const verdict=v&&/Вероломство|Неподконтрольность/.test(map.get(v.id).ability)?verdictBonus(g,Math.max(rank(a,'Приговор'),...(u.blessings||[]).map(b=>b.verdict||0))):0;
 const pierce=(u.id==='Ю-057'?3:0) +Math.max(rank(a,'Пробитие'),...(u.blessings??[]).map(b=>b.pierce??0))+(ranged?0:rank(a,'Фехтование'));const damage=Math.max(1,stats(g,u,b.row,b.slot,r.round,map).atk+pactBonus(r,r.players.indexOf(p),b.target)+verdict+(v&&royalRedania.has(v.id)?rank(a,'Мятеж'):0)+(v&&g.betrayalTarget===b.target?2:0)-Math.max(0,def-pierce));u.used=true;u.acted=true;if(u.hypnosis){delete u.hypnosis;return;}u.attacked=true;recordAttack(r,p,b,u,v||building||{id:t.ruler});if(verdict)recordFace(g,'verdicts');
 if(building){building.hp-=damage;if(!ranged&&!/Полёт/.test(a))hurt(u,Math.max(0,rank(map.get(building.id).ability,'Шипы')-wardValue(g,u,map)));if(building.hp<=0)destroyObject(enemy,b.targetSlot,r);sweep(g,map);}else if(v){hurt(v,damage);onHit(u,v,map,enemy);
  if(u.id==='Ю-061'&&(u.rage??0)>=3&&!r.players.some(x=>x.game.hp>0&&[...x.game.front,...x.game.back].some(w=>w?.id==='Ю-049'&&w.hp>0))){for(const i of [b.targetSlot-1,b.targetSlot+1]){const neighbor=enemy[b.targetRow][i];if(neighbor&&!sealed(neighbor))hurt(neighbor,Math.max(0,2-wardValue(enemy,neighbor,map)));}}const va=ability(v,map)+" "+(v.equipment||[]).map(id=>map.get(id).ability).join(" ");const counter=rank(va,'Контратака')+(ranged?0:rank(va,'Шипы'));u.hp-=Math.max(0,counter-wardValue(g,u,map));if(v.hp<=0){
    const revenge=Math.max(rank(va,'Возмездие'),...(v.blessings||[]).map(blessing=>blessing.revenge||0));
    const damage=revenge?Math.max(0,revenge+2*Number(activeFace(enemy,'punisher'))-wardValue(g,u,map)):0;
    const saves=survivalOptions(enemy,v,map);
    if(!saves.length)resolveAttackKill(g,u,damage,map);
    else if(saves.includes('decline'))v.deferredAttack={seat:r.players.indexOf(p),row:b.row,slot:b.slot,id:u.id,damage};
  }
  sweep(enemy,map);sweep(g,map);
  if(v.hp<=0&&!enemy[b.targetRow].includes(v))afterAttackKill(g,u,b.row,b.slot,r.round);
 }
 else hitRuler(r,p,b.target,damage,map);
 r.log.push(`${p.name}: ${map.get(u.id).name} → ${v?map.get(v.id).name:t.name}, урон ${damage}`);r.log=r.log.slice(-50);
 if(r.players.filter(x=>x.game.hp>0).length<=1)r.phase='finished';
}

export function attackCheck(r,p,b,map){
 if(r.phase!=="battle"||r.players[r.turn]!==p||p.game.hp<=0)fail("Не ваш ход");
 const g=p.game,t=r.players[b.target];
 if(b.targetRow==='dragon'&&b.target===-1&&b.targetSlot===0&&r.dragon){
  const u=['front','back'].includes(b.row)&&Number.isInteger(b.slot)?g[b.row][b.slot]:null;
  if(!u||sealed(u)||u.used||u.frozen||['Р-061','Р-062'].includes(u.id))fail('Юнит не готов');
  const a=u.judgeBy===undefined?map.get(u.id).ability:'';if(u.prison&&!/Неудержимость/.test(a))fail('Кристаллическая темница');return {g,u,a,ranged:/Дальний бой/.test(a)};
 }
 if(!t||t===p||t.game.hp<=0||!['front','back'].includes(b.row)||!Number.isInteger(b.slot))fail('Недопустимая цель');
 const u=g[b.row][b.slot];if(!u||u.used||u.frozen||sealed(u))fail('Юнит не готов');
 const a=ability(u,map)+" "+(u.equipment||[]).map(id=>map.get(id).ability).join(" "), ranged=/Дальний бой/.test(a), enemy=t.game;
 if(protectedPair(r,r.players.indexOf(p),b.target)&&!/Вероломство/.test(a)&&!(isSin(u.id)&&sinTier(g)>=7)&&!(b.targetRow!=='ruler'&&b.targetRow!=='building'&&(/Неподконтрольность/.test(a)||thrallLevel(u)>=5)))fail('Действует пакт');
 if(u.prison&&!/Неудержимость/.test(a))fail('Кристаллическая темница');
 const front=enemy.front.some(v=>v&&!sealed(v));const rows=ranged||/Проникновение|Полёт/.test(a)||!front?['front','back']:['front'];
 const guards=!ranged&&!/Полёт/.test(a)&&rows.some(row=>enemy[row].some(v=>v&&(v.judgeBy===undefined&&!v.morgulJudged&&/Страж/.test(map.get(v.id).ability))));
 let v,def,building;
 if(b.targetRow==='building'){if(!Number.isInteger(b.targetSlot)||b.targetSlot<0||b.targetSlot>=enemy.territories)fail('Нет территории');building=enemy.buildings?.[b.targetSlot];if(!building)fail('Нет сооружения');if(!defender(building,map)&&enemy.buildings.some(z=>z&&defender(z,map)))fail('Сначала Защитник');if(u.id==='Р-061'||(map.get(building.id)?.type!=='wonder'&&u.id==='Р-062'))fail('Юнит не атакует');def=building.def;}else if(['Р-061','Р-062'].includes(u.id))fail('Юнит не атакует');else if(b.targetRow==='ruler'){if(front||chambers(enemy,map))fail('Правитель защищён');def=rulerDefense(t,map);}
 else {if(b.targetRow==='front'&&!ranged&&!/Полёт/.test(a)&&enemy.buildings?.some(z=>z&&defender(z,map)))fail('Сначала Защитник');if(!rows.includes(b.targetRow)||!Number.isInteger(b.targetSlot))fail('Недопустимый ряд');v=enemy[b.targetRow][b.targetSlot];if(!v||sealed(v))fail('Нет цели');if(guards&&!(v.judgeBy===undefined&&!v.morgulJudged&&/Страж/.test(map.get(v.id).ability)))fail('Сначала Страж');def=stats(enemy,v,b.targetRow,b.targetSlot,r.round,map).def;}
 return {g,t,u,a,ranged,enemy,v,def,building};
}

function reactionChoices(r,p){
  const next=r.pendingReaction?.responders[0];
  if(r.players[next?.player]!==p)return [];
  return [
    ...(next.cancel?[{kind:'magicReaction',mode:'cancel',label:'Аэларион · отменить заклинание за 4 маны'}]:[]),
    ...(next.reduce?[{kind:'magicReaction',mode:'reduce',label:'Вальгард · подавить магию за 2 маны'}]:[]),
    {kind:'magicReaction',mode:'pass',label:'Пропустить реакцию'},
  ];
}
function maybeMagicReaction(r,p,b,map){
  if(r.phase!=='battle'||r.players[r.turn]!==p||b.action!=='extra'||b.index===undefined)return false;
  const c=map.get(p.game.hand[b.index]);
  if(!c?.spell_school||p.game.alinaPlacement||p.game.hypnosisPlacement||p.game.namedPlacement)return false;
  const directSpell=(['М-007','М-009','М-029','М-042'].includes(c.id)&&['magic','storm'].includes(b.kind))||(['М-070','М-074'].includes(c.id)&&b.kind==='neutral');
  const responders=[];
  for(let offset=1;offset<r.players.length;offset++){
    const player=(r.turn+offset)%r.players.length;
    const enemy=r.players[player].game;
    if(enemy.hp<=0||enemy.magicSilence||protectedPair(r,r.turn,player))continue;
    const canReact=id=>[...enemy.front,...enemy.back].some(u=>u?.id===id&&!u.frozen&&!u.prison&&!u.suppressed&&
      u.judgeBy===undefined&&u.seal?.mode!=='silence');
    const reduce=directSpell&&b.target===player&&enemy.mana>=2&&enemy.reactionRound!==r.round&&canReact('М-050');
    const cancel=enemy.mana>=4&&enemy.aelarionRound!==r.round&&canReact('М-061');
    if(reduce||cancel)responders.push({player,reduce,cancel});
  }
  if(!responders.length)return false;
  validateExtra(r,p,b,map);
  r.pendingReaction={target:responders[0].player,responders,cast:{...b}};
  r.phase='reaction';
  return true;
}
function resolveReaction(r,p,b,map){
  if(b.action!=='extra'||!reactionChoices(r,p).some(x=>x.kind===b.kind&&x.mode===b.mode))fail('Недопустимая реакция');
  const pending=r.pendingReaction,cast=pending.cast,g=p.game;
  const caster=r.players[r.turn];
  if(b.mode==='reduce'){g.mana-=2;g.reactionRound=r.round;g.reactionReduction=2;}
  if(b.mode==='cancel'){
    g.mana-=4;g.aelarionRound=r.round;
    consumeCounteredSpell(caster,cast,map.get(caster.game.hand[cast.index]));magicLink(caster.game,map);
    absorbHostileSpell(r,caster,map);
    recordFace(caster.game,'cards');
  }
  pending.responders.shift();
  if(b.mode!=='cancel'&&pending.responders.length){pending.target=pending.responders[0].player;return;}
  delete r.pendingReaction;
  r.phase='battle';
  try{if(b.mode!=='cancel')applyResolvedAction(r,caster,cast,map);}
  finally{for(const x of r.players)delete x.game.reactionReduction;}
}
export function options(r,p,map){const out={attacks:{},plays:{},events:{},extra:{},special:[],ruler:rulerOption(r,p)};if(r.phase==='sacrifice'){out.special=sacrificeChoices(r,p,map);return out;}if(r.phase==='survival'){out.special=survivalChoices(p,map);return out;}if(r.phase==='eventDecision'){out.special=eventDecisionChoices(r,p,map);return out;}if(r.phase==='reaction'){out.special=reactionChoices(r,p);return out;}if(r.players[r.turn]!==p)return out;if(r.phase==='startEffects'||r.phase==='endEffects'){out.special=r.phase==='endEffects'?p.game.turnEffects:startChoices(r,p,map);return out;}if(r.phase!=='battle')return out;const g=p.game;out.special=rulerChoices(r,p,map);if(g.hypnosisPlacement||g.descentPending||g.namedPlacement)return out;if(g.alinaPlacement){out.special=out.special.filter(b=>b.kind==='alinaIllusions');return out;}for(const row of ['front','back'])for(let slot=0;slot<g[row].length;slot++){if(!g[row][slot])continue;const targets=[];for(let target=0;target<r.players.length;target++)for(const targetRow of ['front','back','ruler','building'])for(let targetSlot=0;targetSlot<(targetRow==='ruler'?1:targetRow==='building'?(r.players[target].game?.territories ?? 0):(r.players[target].game?.[targetRow]?.length??0));targetSlot++){try{attackCheck(r,p,{row,slot,target,targetRow,targetSlot},map);targets.push(`${target}:${targetRow}:${targetSlot}`)}catch{}}if(r.dragon)try{attackCheck(r,p,{row,slot,target:-1,targetRow:'dragon',targetSlot:0},map);targets.push('-1:dragon:0');}catch{}out.attacks[`${row}:${slot}`]=targets;}for(let i=0;i<g.hand.length;i++){const c=map.get(g.hand[i]),m=c.stats.match(/^(\d+)\/(\d+)\/(\d+)\/(\d+)$/),targets=[];if(g.played<3)for(const row of ['front','back'])for(let j=0;j<g[row].length;j++){if(['Ю','Р','М'].includes(c.id[0])&&m&&g[({Ю:'gold',Р:'faith',М:'mana'})[c.id[0]]]>=(c.id.startsWith('Р-')?faithPrice(g,c):unitPrice(g,c,r.round,i))&&!g[row][j]&&(row==='back')===backOnly(c))targets.push(`${r.players.indexOf(p)}:${row}:${j}`);}out.plays[i]=targets;out.events[i]=eventChoices(r,p,c,map);out.extra[i]=extraChoices(r,p,c,map);}return out;}

function rulerOption(r,p){if(p.ruler!=="П-009")return {enabled:false,reason:"Активная способность этого правителя ещё не реализована"};if(p.game?.rulerUsed)return {enabled:false,reason:"Заряд уже использован"};if(r.phase!=="battle"||r.players[r.turn]!==p)return {enabled:false,reason:"Доступно в свою основную фазу"};if(p.game.hp<5)return {enabled:false,reason:"Вторая ипостась пока не реализована"};return {enabled:true,reason:"Исцеление на 6 ОЗ и очищение яда и горения; раз за партию"};}


const hasSurvivalChoice=r=>r.players.some(p=>[...p.game.front,...p.game.back].some(u=>u?.survivalPending));
function survivalChoices(p,map){
 const g=p.game;
 return ['front','back'].flatMap(row=>g[row].flatMap((u,slot)=>u?.survivalPending?remainingSurvivalOptions(g,u,map).map(mode=>({
   kind:'survival',row,slot,mode,label:map.get(u.id).name+' · '+survivalLabel(g,mode,map),
 })):[]));
}
function remainingSurvivalOptions(g,u,map){
 const modes=survivalOptions(g,u,map);
 return modes.length?modes:['decline'];
}
function survivalLabel(g,mode,map){
  if(mode==='staff')return 'Посох Тринадцати';
  if(mode==='decline')return 'Не использовать Спасение';
  if(mode.startsWith('rescue:')){const [,row,slot]=mode.split(':');return 'Спасение · '+map.get(g[row][+slot].id).name;}
  return 'Возвращение';
}
function resolveAttackKill(g,source,damage,map){
 source.hp-=damage;
 if(source.hp>0)onKill(g,source,map);
}
function afterAttackKill(g,source,row,slot,round){
 micentiusKill(g,source,round);
 if(g[row][slot]===source&&source.equipment?.includes('М-047')&&!g.eirwenUsed){
  g.eirwenOffer=true;g.eirwenUsed=true;
 }
}
function resolveSurvivalChoice(r,p,b,map){
 if(b.action!=='extra'||!survivalChoices(p,map).some(c=>['kind','row','slot','mode'].every(k=>c[k]===b[k])))fail('Недопустимый выбор спасения');
 const g=p.game;
 const victim=g[b.row][b.slot],credit=victim.deferredAttack;
 delete victim.deferredAttack;
 resolveSurvival(g,victim,b.mode,map);
 sweep(g,map);
 if(b.mode==='decline'&&credit&&g[b.row][b.slot]!==victim){
  const winner=r.players[credit.seat].game,source=winner[credit.row][credit.slot];
  if(source?.id===credit.id){
   resolveAttackKill(winner,source,credit.damage??0,map);
   sweep(winner,map);
   afterAttackKill(winner,source,credit.row,credit.slot,r.round);
  }
  emperorKill(winner);recordFace(winner,'kills');
 }
 if(hasSurvivalChoice(r))return;
 r.phase=r.survivalResume;
 delete r.survivalResume;
 if(['startEffects','endEffects'].includes(r.phase))continueTurn(r,r.players[r.turn],map);
}


export function rulerDefense(player,map){
 const g=player.game;
 const base=player.ruler==='П-003'?(g.redaniaSide==='rebel'?2:3):Number(map.get(player.ruler).stats.match(/(\d+) ЗЩТ/)[1]);
 return base+Number(hasObject(g,'З-051'))+2*Number(activeFace(g,'unyielding'));
}
