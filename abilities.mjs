import {discardOwnedUnit} from './card-state.mjs';
import {thrallLevel,sinTier,expansionReward} from './passive-groups.mjs';
import {isSin,empireUnit} from './ruler-extras.mjs';
import {raceOf} from './identity.mjs';
import {brokelonUnit} from './ruler-extras.mjs';
import {races,manaSphere,resourceLimit,isAliteliServant,objectWard} from './objects.mjs';
import { sealed, curses } from './legacy.mjs';
import { objectStats, groveProtects, unitDestroyed, boostedHeal } from './objects.mjs';
export const rank=(a,key)=>{const m=a.match(new RegExp('(?:^|[^А-Яа-яЁё])'+key+' (IV|III|II|I|V|[0-9]+)(?![IV0-9])'));return m?({I:1,II:2,III:3,IV:4,V:5}[m[1]]||Number(m[1])):0};
const units=g=>[...g.front,...g.back].filter(u=>u&&!sealed(u));
export const ability=(u,map)=>u.judgeBy!==undefined||u.morgulJudged||u.descentJudgeBy!==undefined?'':([u.copiedAbility,map.get(u.id).ability].filter(Boolean).join(' '));
export function stats(g,u,row,slot,round,map,bonuses){const a=ability(u,map), allies=units(g).filter(v=>v!==u);let atk=u.atk-2*Number(u.seal?.mode==='atk')+(u.blessings||[]).reduce((n,b)=>n+(b.atk||0),0),def=u.def-2*Number(u.seal?.mode==='def')+(u.blessings||[]).reduce((n,b)=>n+(b.def||0),0);const add=(source,attack=0,defense=0)=>{atk+=attack;def+=defense;if(attack||defense)bonuses?.push({source,atk:attack,def:defense});};const skellige=new Set(['Ю-008','Ю-009','Ю-028','Ю-029','Ю-040']);if(allies.some(v=>skellige.has(v.id)))add('Братство',rank(a,'Братство'));const race=raceOf(u.id);if(race&&allies.some(v=>raceOf(v.id)&&raceOf(v.id)!==race))add('Единство',rank(a,'Единство'));const tide=rank(a,'Прилив'),ebb=rank(a,'Отлив'),ocean=g.ruler==='П-005'&&raceOf(u.id)==='fish',both=ocean&&round<(g.oceanUntil??0);if(round%2||both){add('Прилив',tide);add('Владыка приливов',Number(ocean&&tide>0));}if(round%2===0||both){add('Отлив',0,ebb);add('Владыка приливов',0,Number(ocean&&ebb>0));};if(u.hp<=Math.floor(u.maxHp/2))add('Ярость',Math.max(rank(a,'Ярость'),(u.equipment??[]).includes('М-062')?4:0));if(allies.every(v=>v.baseAtk<=u.baseAtk))add('Гордыня',rank(a,'Гордыня'));add('Стая',Math.min(3,rank(a,'Стая')*allies.filter(v=>rank(ability(v,map),'Стая')).length));add('Воодушевление',Math.max(0,...g[row].filter(v=>v&&v!==u).map(v=>rank(ability(v,map),'Воодушевление'))));if([g[row][slot-1],g[row][slot+1]].some(v=>v&&rank(ability(v,map),'Строй')))add('Строй',0,rank(a,'Строй'));if(u.id==='Ю-061'&&u.judgeBy===undefined)add('Ярость Алдоса',u.rage||0);if(u.id==='Ю-059'){add('Цикл приливов',round%2?3:0,round%2?0:3);}const level=thrallLevel(u);add('Наследие Тралла',level>=4?5:level>=2?2:0,level>=3?2:0);if(empireUnit(u.id))add('Командование',Math.max(0,...allies.filter(v=>empireUnit(v.id)).map(v=>rank(ability(v,map),'Командование'))));if(allies.some(v=>raceOf(v.id)==='dryad'))add('Симбиоз',rank(a,'Симбиоз'));if(races(g)>=3)add('Объединение',0,Math.max(0,...allies.map(v=>rank(ability(v,map),'Объединение'))));const bonus=objectStats(g,u,row,round,map,bonuses);atk+=bonus.atk;def+=bonus.def;return {atk:Math.max(0,atk-(u.disease?1:0)),def};}
export function heal(u,n){u.hp=Math.min(u.maxHp,u.hp+n)}
export function readyUnits(g,map) {
  g.magicPlayed=false;
  g.spellPlayed=false;
  const mana=units(g).reduce((n,u)=>n+rank(ability(u,map),'Магический источник')+
    (u.equipment||[]).includes('М-035')*2+(u.equipment||[]).includes('М-048')*2,0);
  const artifactMana=units(g).reduce((n,u)=>n+2*Number(!!u.equipment?.includes('М-055'))+2*Number(!!u.equipment?.includes('М-054')&&['Ю-063','М-057'].includes(u.id)),0);
  g.mana=Math.min(resourceLimit(g,'mana'),g.mana+Math.min(4,mana+artifactMana+3*Number(!!manaSphere(g))));
  for(const u of units(g)){
    u.acted=false;
    u.used=false;
    delete u.attacked;delete u.expanded;
    u.reformed=false;
    u.blessings=(u.blessings||[]).filter(b=>!b.ownStart);
    u.destructionUsed=false;
  }
}
const turnRows=['front','back'];
function addUnitEffects(g,map,phase) {
  return turnRows.flatMap(row=>g[row].flatMap((u,slot)=>{
    if(!u||sealed(u))return [];
    const a=ability(u,map);
    const effects=phase==='start' ? [
      u.burn&&['burn','Горение'],
      rank(a,'Разрастание')&&(u.growth||0)<3&&['growth','Разрастание'],
      (rank(a,'Регенерация')||g.ruler==='П-002'&&races(g)>=5||isSin(u.id)&&sinTier(g)>=4)&&['regenerate','Регенерация'],
    ] : [
      !u.acted&&rank(a,'Бездействие')&&['idle','Бездействие'],
      u.poison&&['poison','Яд'],
      (u.equipment||[]).some(id=>curses.has(id))&&['curse','Проклятие'],
    ];
    return effects.filter(Boolean).map(([mode,label])=>({kind:'turnUnit',row,slot,mode,label:label+' · '+map.get(u.id).name}));
  }));
}
export const unitStartChoices=(g,map)=>addUnitEffects(g,map,'start');
export function regeneration(g,u,map,bonuses){
  const base=rank(ability(u,map),'Регенерация');
  const brokilon=Number(base>0&&g.ruler==='П-006'&&brokelonUnit(u.id));
  const diversity=Number(g.ruler==='П-002'&&races(g)>=5);
  const sins=Number(isSin(u.id)&&sinTier(g)>=4);
  if(base)bonuses?.push({source:'Регенерация',effect:'+'+base+' ОЗ в начале хода'});
  if(brokilon||diversity)bonuses?.push({source:map.get(g.ruler).name,effect:'+1 ОЗ в начале хода'});
  if(sins)bonuses?.push({source:'Семь Грехов',effect:'+1 ОЗ в начале хода'});
  if(isSin(u.id)&&sinTier(g)>=6)bonuses?.push({source:'Семь Грехов',effect:'Верность'});
  if(isSin(u.id)&&sinTier(g)>=7)bonuses?.push({source:'Семь Грехов',effect:'Неподконтрольность и Вероломство'});
  return base+brokilon+diversity+sins;
}
export const unitEndChoices=(g,map)=>addUnitEffects(g,map,'end');
export function resolveUnitEffect(g,b,map) {
  const u=g[b.row][b.slot];
  if(!u)return;
  const a=ability(u,map);
  switch(b.mode) {
    case 'burn': hurt(u,u.burn);u.burn=0;break;
    case 'growth': {
      const printed=rank(a,'Разрастание');const n=printed+Number(printed>0&&g.ruler==='П-006'&&brokelonUnit(u.id));
      if(n&&(u.growth||0)<3){u.growth=(u.growth||0)+1;u.maxHp+=n;u.hp+=n;}
      break;
    }
    case 'regenerate': {const healing=regeneration(g,u,map);if(healing)boostedHeal(g,u,healing);break;}
    case 'idle': boostedHeal(g,u,rank(a,'Бездействие'));break;
    case 'poison': if(!groveProtects(g,u))hurt(u,u.poison);u.poison=0;break;
    case 'curse': {
      const curse=(u.equipment??[]).reduce((sum,id)=>sum+(id==='М-035'?1:id==='М-055'||id==='М-059'||id==='М-062'?2:0),0);
      u.hp-=Math.max(0,curse-Number(units(g).some(v=>v.id==='М-060')));
      break;
    }
  }
  sweep(g,map);
}
export function startEffects(g,map) {
  readyUnits(g,map);
  for(const b of unitStartChoices(g,map))resolveUnitEffect(g,b,map);
}
export function endEffects(g,map) {
  for(const u of units(g))delete u.disease;
  for(const b of unitEndChoices(g,map).filter(b=>b.mode!=='curse'))resolveUnitEffect(g,b,map);
}
export function survivalOptions(g,u,map){
  const result=[];
  if(rank(ability(u,map),'Возвращение')&&!u.returned)result.push('return');
  if(isAliteliServant(u.id)&&g.relics?.some(z=>z.id==='Р-054')&&g.thirteenRound!==g.round)result.push('staff');
  if(!u.rescueDeclined)for(const row of ['front','back'])for(const [slot,ally] of g[row].entries()){
    if(ally&&ally!==u&&ally.hp>0&&!ally.rescueUsed&&/Спасение/.test(ability(ally,map))&&
       !ally.prison&&!ally.suppressed&&ally.seal?.mode!=='silence')result.push('rescue:'+row+':'+slot);
  }
  if(result.length&&result.every(mode=>mode.startsWith('rescue:')))result.push('decline');
  return result;
}
export function resolveSurvival(g,u,mode,map){
  delete u.survivalPending;
  if(mode==='decline'){u.rescueDeclined=true;return;}
  if(mode.startsWith('rescue:')){const [,row,slot]=mode.split(':');g[row][+slot].rescueUsed=true;u.hp=1;return;}
  if(mode==='staff'){g.thirteenRound=g.round;u.hp=1;}
  else{u.returned=true;u.hp=Math.min(u.maxHp,rank(ability(u,map),'Возвращение'));}
}
export function sweep(g,map){
  for(const row of ['front','back'])for(let i=0;i<g[row].length;i++){
    const u=g[row][i];
    if(!u||u.hp>0)continue;
    const effects=survivalOptions(g,u,map);
    if(effects.length>1){u.survivalPending=true;continue;}
    if(effects.length){resolveSurvival(g,u,effects[0],map);continue;}
    if(u.id==='Ю-062'&&!u.phylacteryUsed){u.phylacteryUsed=true;(g.phylacteries??=[]).push(u);}
    else if(!u.token)discardOwnedUnit(g,u);
    unitDestroyed(g,u);
    g[row][i]=null;
    if(u.equipment?.includes('М-063')&&!manaSphere(g)){g.mana=Math.min(10,g.mana);g.sphereCharges=0;}
  }
}
export function onHit(u,v,map,g){const a=ability(u,map);if(!/Невосприимчивость/.test(ability(v,map))){if(!g||!groveProtects(g,v))v.poison=Math.max(v.poison||0,rank(a,'Яд'));v.burn=Math.max(v.burn||0,Math.max(rank(a,'Горение'),u.id==='Ю-058'?3:0));}}
export function onKill(g,u,map){const a=ability(u,map);expansionReward(g,u,rank(a,'Экспансия'));if(!u.onslaught){u.atk+=Math.max(rank(a,'Натиск'),...(u.blessings||[]).map(b=>b.onslaught||0));u.onslaught=true;}boostedHeal(g,u,rank(a,'Пожирание'));if(u.id==='Ю-050'&&(u.gluttony||0)<3){u.gluttony=(u.gluttony||0)+1;u.maxHp+=2;u.hp+=2;}if(!u.greed){g.gold=Math.min(10,g.gold+rank(a,'Алчность'));u.greed=true;}}

export function hurt(u,n){if(n>0){u.hp-=n;if(u.id==='Ю-061'&&u.judgeBy===undefined)u.rage=Math.min(5,(u.rage||0)+1);}}



export function wardValue(g,u,map){
  return Math.max(rank(ability(u,map),'Оберег'),objectWard(g,u,map),
    ...(u.equipment??[]).map(id=>rank(map.get(id)?.ability??'','Оберег')),
    ...(u.blessings??[]).map(b=>b.ward??0),
    Number(u.id!=='М-050'&&units(g).some(v=>v.id==='М-050')));
}

