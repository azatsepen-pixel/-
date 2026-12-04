import {rollD6} from './dice.mjs';
import {neutralAction,neutralChoices,resolveNeutral} from './neutral-cards.mjs';
import {absorbHostileSpell,spellShell} from './passive-reactions.mjs';
import {thrallLevel} from './passive-groups.mjs';
import {namedPlacementChoices,finishNamedPlacement} from './named-placement.mjs';
import {diplomacyChoices,proposePact} from './diplomacy.mjs';
import {descentChoices,activateDescent} from './descent.mjs';
import {damageDragon} from './greater-events.mjs';
import {additionalRulerChoices,useAdditionalRuler,endRulerTurn} from './ruler-extras.mjs';
import {removeHandCard,discardPlayedSpell,discardOwnedUnit,markUnitOwnership} from './card-state.mjs';
import { sealed, legacySpellChoices, playLegacySpell, legacyChoices, useLegacy, payManaCards, prepareLegacyTurn, endLegacyTurn, clearTemporary, hasTemporaryPenalty, cursedSilence, searchSpells, takeFromDeck, hypnosisChoices, riftChoices, applyPositionMoves } from './legacy.mjs';
import { activeFace, recordFace, faithPrice, morgulChoices, useMorgul } from './morgul.mjs';
import { placementChoices, placeObject, objectChoices, useObject, objectStart, destroyObject, purchaseCost, gearCost, artifactCost, objectSpellDiscount, objectWard, barrier, loyalty, hasObject, vote, boostedHeal, destructionBonus, rebels, manaSphere, resourceLimit, isAliteliServant, micentiusKill } from './objects.mjs';
import {protectedPair} from './identity.mjs';
import {summon} from './tokens.mjs';
import {ability,sweep,rank,hurt,wardValue} from './abilities.mjs';
const units=g=>['front','back'].flatMap(row=>g[row].map((u,slot)=>({u,row,slot}))).filter(x=>x.u&&!sealed(x.u));
const gain=(g,k,n)=>g[k]=Math.min(resourceLimit(g,k),g[k]+n);
export const backOnly=c=>c.id==='Ю-049'||/задний ряд/i.test(c.ability);
const gear={'М-055':['accessory',0,0,0],'М-063':['accessory',0,0,0],'М-052':['head',2,2,0],'М-054':['head',0,1,0],'М-059':['armor',3,3,4],'М-062':['weapon',6,0,0],'М-064':['accessory',0,0,0],'М-045':['gloves',3,0],'М-046':['boots',0,0],'М-047':['weapon',2,0],'М-048':['accessory',0,0],'М-017':['accessory',0,0],'М-020':['weapon',0,0],'М-018':['weapon',1,0],'М-019':['accessory',0,1],'М-034':['accessory',0,0],'М-035':['accessory',0,0],'М-036':['weapon',1,0]};
const corps=id=>{const n=Number(id.slice(2));return id.startsWith('Р-')?(n>=21&&n<=26?n-20:n>=37&&n<=42?n-36:n>=1&&n<=4?n:0):0};
const morgul=g=>units(g).filter(x=>corps(x.u.id));
const prayers={'Р-009':3,'Р-010':2};
const blessings={'Р-005':{def:2},'Р-011':{ward:2},'Р-014':{def:1,stubborn:true},'Р-015':{haste:true}};
export function extraChoices(r,p,c,map){const g=p.game;if(!c||!g)return [];if(neutralAction(c)){const magic=!!c.spell_school;return g.played<3&&(magic?!g.magicSilence&&g.mana>=spellCost(g,c):g.faith>=faithPrice(g,c))?neutralChoices(r,p,c,map):[];}const a=[];const cost=c.id.startsWith('Р-')?faithPrice(g,c):Number(c.stats.split('/')[0]);const add=(label,kind,x={})=>a.push({label,kind,...x});if(c.id==='Р-020'&&g.faith>=1)add('Получить 2 веры','offering');if(c.id==='М-015'&&g.mana>=1)add('Получить 2 маны','crystal');if(g.played>=3)return a;if(['Р-029','Р-036','Р-054'].includes(c.id)&&g.faith>=cost&&!(g.relics||[]).some(z=>z.id===c.id))add(c.name,'relic');
if(g.faith>=cost){
if(c.id==='Р-050'){add('Судья: без целей','highFaith',{mode:''});const v=r.players.flatMap((x,target)=>x===p||x.game.hp<=0||protectedPair(r,r.players.indexOf(p),target)?[]:units(x.game).map(y=>({...y,target})));for(let i=0;i<v.length;i++)for(let j=i;j<v.length;j++)for(let k=j;k<v.length;k++){const chosen=[...new Set([i,j,k])].map(n=>v[n]);add('Судья: '+chosen.map(x=>map.get(x.u.id).name).join(', '),'highFaith',{mode:chosen.map(x=>[x.target,x.row,x.slot].join(':')).join(',')});}}
if(['Р-049','Р-058','Р-060'].includes(c.id))add(c.name,'highFaith');
if(c.id==='Р-064'&&p.ruler==='П-008'&&r.round>=(g.descentUntil??0)&&g.faith>=cost)add(c.name,'descentPlay');
if(c.id==='Р-063'&&p.ruler==='П-009'&&!g.aliteliPatronage&&g.faith>=cost)add(c.name,'alPatronage');
if(c.id==='Р-052'&&new Set(morgul(g).map(x=>corps(x.u.id))).size>=2)add(c.name,'highFaith');
if(c.id==='Р-059')for(const [target,x] of r.players.entries())if(x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target))add(c.name+' → '+x.name,'highFaith',{target});
if(c.id==='Р-057')for(const [target,x] of r.players.entries())if(x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target))for(const v of units(x.game))if(!loyalty(x.game,v.u,v.row)&&!v.u.token&&!v.u.borrowed&&v.u.id!=='Ю-064'&&!v.u.equipment?.includes('М-052')&&!(v.u.blessings||[]).some(b=>b.loyalty)&&v.u.id.startsWith('Ю-')&&Number(map.get(v.u.id).stats.split('/')[0])<=5&&!/Верность|Невосприимчивость/.test(map.get(v.u.id).ability)&&!(v.u.blessings||[]).some(b=>b.loyalty))for(let slot=0;slot<g[v.row].length;slot++)if(!g[v.row][slot])add(c.name+' → '+map.get(v.u.id).name+' '+(slot+1),'highFaith',{target,targetRow:v.row,targetSlot:v.slot,row:v.row,slot});

if(c.id==='Р-053'){const v=units(g).filter(x=>x.u.hp<x.u.maxHp);for(let i=0;i<v.length;i++)for(let j=i;j<v.length;j++)for(let k=j;k<v.length;k++){const selected=[...new Set([i,j,k])].map(n=>v[n]);add('Исцелить: '+selected.map(x=>map.get(x.u.id).name).join(', '),'highFaith',{mode:selected.map(x=>x.row+':'+x.slot).join(',')});}}
if(c.id==='Р-056')for(const {u,row,slot} of units(g))if(['Р-016','Р-017','Р-034','Р-035','Р-047','Р-048','Р-062'].includes(u.id))add('Дар: '+map.get(u.id).name,'highFaith',{row,slot});
if(c.id==='Р-055'){const v=units(g).filter(x=>/^T-[1-8]$/.test(x.u.id));for(let i=0;i<v.length;i++)for(let j=i+1;j<v.length;j++)if((+v[i].u.id.slice(2)-1)%4!==( +v[j].u.id.slice(2)-1)%4)for(const row of ['front','back'])for(let slot=0;slot<g[row].length;slot++)if(!g[row][slot]||[v[i].u,v[j].u].includes(g[row][slot]))add('Слияние: '+map.get(v[i].u.id).name+' + '+map.get(v[j].u.id).name+' → '+row+' '+(slot+1),'highFaith',{row,slot,mode:[v[i],v[j]].map(x=>x.row+':'+x.slot).join(',')});}
if(c.id==='Р-051'){const top=g.deck.slice(0,Math.max(0,g.deck.length-2)).slice(-5).reverse();for(const order of permutations(top.map((_,i)=>i)))add('Мудрец: '+order.map(i=>map.get(top[i]).name).join(' → '),'highFaith',{mode:order.join(',')});}
}
if(c.id==='М-033'&&g.mana>=artifactCost(g,c))add('Получить 5 маны','refined');if(c.id==='М-016'&&g.mana>=artifactCost(g,c))add('Бросить кубик','shard');
if(c.spell_school&&!g.magicSilence&&g.mana>=spellCost(g,c)){a.push(...legacySpellChoices(r,p,c,map));if(['М-010','М-011'].includes(c.id)){const owner=r.players.indexOf(p);for(const treaty of r.pacts??[]){if(treaty.id!=='Д-004'||treaty.expires<=r.round||![treaty.a,treaty.b].includes(owner))continue;const target=treaty.a===owner?treaty.b:treaty.a;for(const {u,row,slot} of units(r.players[target].game))add('Предложить магическую помощь · '+map.get(u.id).name,'allySpell',{target,row,slot});}}if(r.dragon&&['М-007','М-009','М-029'].includes(c.id))add('Цель · Древний дракон','dragonSpell');if(c.id==='М-042')for(const [target,x] of r.players.entries())if(x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target))for(const row of ['front','back'])if(x.game[row].some(Boolean))add('Огненный шторм: '+x.name+' '+row,'storm',{target,row});if(c.id==='М-030')for(const choice of iceBindingChoices(r,p,map))add(choice.label,'magic',{mode:choice.mode});if(c.id==='М-014'&&[...g.front,...g.back].some(v=>!v))add('Призвать иллюзию','illusion');if(['М-007','М-008','М-009','М-029','М-031'].includes(c.id))for(const [target,x] of r.players.entries())if(x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target)){for(const {u,row,slot} of units(x.game))if(c.id!=='М-008'||!/Неудержимость|Невосприимчивость/.test(fullAbility(u,map)))add('Цель: '+map.get(u.id).name,'magic',{target,row,slot});if(c.id==='М-009')for(const [slot,z] of x.game.buildings.entries())if(z&&map.get(z.id)?.type!=='wonder')add('Сооружение: '+map.get(z.id).name,'magicBuilding',{target,slot});}if(['М-010','М-011','М-031'].includes(c.id))for(const {u,row,slot} of units(g))add('Цель: '+map.get(u.id).name,'magic',{row,slot});if(c.id==='М-032')a.push(...riftChoices(g,map));if(c.id==='М-012')for(const {u,row,slot} of units(g))for(const targetRow of ['front','back'])for(let targetSlot=0;targetSlot<g[targetRow].length;targetSlot++)if(!u.immobilized&&!u.prison&&!g[targetRow][targetSlot]&&(targetRow==='back')===backOnly(map.get(u.id)))add(map.get(u.id).name+' → '+targetRow+' '+(targetSlot+1),'move',{row,slot,targetRow,targetSlot});if(c.id==='М-013'){const top=g.deck.slice(-3).reverse();for(const order of permutations(top.map((_,i)=>i)))add(order.map(i=>map.get(top[i]).name).join(' → '),'foresight',{mode:order.join(',')});}}
if(gear[c.id]&&g.mana>=gearCost(g,c))for(const {u,row,slot} of units(g))if(!u.token&&(!['М-054','М-055','М-063','М-064'].includes(c.id)||u.id.startsWith('М-'))&&(!['М-017','М-020','М-034','М-035','М-036','М-048'].includes(c.id)||u.id.startsWith('М-'))&&!(u.equipment||[]).some(id=>gear[id]?.[0]===gear[c.id][0])){if(c.id==='М-064'){for(const ids of searchSpells(g,map,3))add('Гримуар · '+map.get(u.id).name+' · '+(ids.map(id=>map.get(id).name).join(', ')||'без поиска'),'gear',{row,slot,mode:ids.join(',')});}else add('Экипировать: '+map.get(u.id).name,'gear',{row,slot});}if(prayers[c.id]&&g.faith>=cost)for(const {u,row,slot} of units(g))add('Исцелить: '+map.get(u.id).name,'prayer',{row,slot});if(blessings[c.id]&&g.faith>=cost)for(const {u,row,slot} of units(g))add('Благословить: '+map.get(u.id).name,'blessing',{row,slot});if(['Р-006','Р-018'].includes(c.id)&&g.faith>=cost)for(const [target,x] of r.players.entries())if(x!==p&&x.game.hp>0)for(const {u,row,slot} of units(x.game))add('Разрушение: '+map.get(u.id).name,'destruction',{target,row,slot});return [...a,...placementChoices(r,p,c,map)]}
export function rulerChoices(r,p,map){const g=p.game,a=[];if(!g)return a;if(g.namedPlacement&&!g.hypnosisPlacement)return namedPlacementChoices(r,p,map);if(g.descentPending)return descentChoices(r,p,map);if(g.hypnosisPlacement)return hypnosisChoices(r,p,map);a.push(...objectChoices(g,map),...redaniaChoices(g),...morgulChoices(r,p,map),...alinaChoices(r,p,map),...legacyChoices(r,p,map),...additionalRulerChoices(r,p,map),...otherNamedChoices(g,map),...avengingChoices(r,p,map),...diplomacyChoices(r,p,map));const cost=purchaseCost(g);if(!g.bought&&g.territories<5&&g.gold>=cost.gold&&g.influence>=cost.influence)a.push({kind:'buy',label:`Открыть территорию: ${cost.gold} золота и ${cost.influence} влияния`});if(!g.rulerUsed&&p.ruler==='П-001'&&g.votes>=6)for(const [mode,label] of [['hp','Исцелить правителя на 10'],['units','Исцелить армию на 5'],['resources','Получить по 4 золота, веры и влияния']])a.push({kind:'council',mode,label});if(!g.rulerUsed&&p.ruler==='П-009'&&g.hp<5)a.push({kind:'wrath',label:'Алители: 5 прямого урона всем юнитам и сооружениям'});for(const {u,row,slot} of units(g)){if(u.id==='Ю-054'&&!u.prison&&u.seal?.mode!=='silence'&&!u.reformed&&!u.suppressed&&u.judgeBy===undefined&&!u.frozen&&( !u.used||u.acted))for(const v of units(g))if(v.u!==u&&!v.u.immobilized&&!v.u.prison)for(const destRow of ['front','back'])for(let dest=0;dest<g[destRow].length;dest++)if(!g[destRow][dest]&&(!backOnly(map.get(v.u.id))||destRow==='back'))a.push({kind:'reform',row,slot,targetRow:v.row,targetSlot:v.slot,mode:destRow+':'+dest,label:'Перестроение: '+map.get(v.u.id).name+' → '+destRow+' '+(dest+1)});if(u.used||u.frozen||thrallLevel(u)>=5||cursedSilence(u)||u.suppressed||u.prison||u.seal?.mode==='silence'||u.judgeBy!==undefined||g.magicSilence&&u.id.startsWith('М-'))continue;if(u.id==='Р-062'&&!u.frozen){for(const [target,x] of r.players.entries())if(x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target)){for(const v of units(x.game))a.push({kind:'micDamage',row,slot,target,targetRow:v.row,targetSlot:v.slot,label:'Мицентриус: '+map.get(v.u.id).name});for(const [i,z] of x.game.buildings.entries())if(z&&map.get(z.id)?.type!=='wonder')a.push({kind:'micDamage',row,slot,target,targetRow:'building',targetSlot:i,label:'Мицентриус: '+map.get(z.id).name});}if(g.faith>=2)for(const v of units(g))if(['Р-016','Р-017','Р-018','Р-035'].includes(v.u.id)&&!v.u.micBlessed)a.push({kind:'micBless',row,slot,targetRow:v.row,targetSlot:v.slot,label:'Мицентриус: благословить '+map.get(v.u.id).name});}if(u.id==='Р-061'&&!g.isildurUsed){a.push({kind:'isildur',row,slot,mode:'ruler',label:'Исильдур: исцелить правителя'});for(const v of units(g))a.push({kind:'isildur',row,slot,targetRow:v.row,targetSlot:v.slot,label:'Исильдур: '+map.get(v.u.id).name});}if(u.id==='М-037'&&g.mana>=2)for(const v of units(g))a.push({kind:'tideHeal',row,slot,targetRow:v.row,targetSlot:v.slot,label:'Власть над приливами: '+map.get(v.u.id).name});for(const [id,n,cost] of [['М-026',10,2],['М-034',11,1],['М-036',12,2],['М-079',1,2],['М-082',12,2]])if((u.id===id||(u.equipment||[]).includes(id))&&g.mana>=cost&&(id!=='М-034'||u.mirrorRound!==r.round)&&(n===12||id==='М-079'?g.front:[...g.front,...g.back]).some(v=>!v))a.push({kind:'summonAbility',row,slot,mode:id,label:map.get(id).name+' — призыв'});const basePreach=u.morgulJudged?0:rank(ability(u,map),'Проповедь');const preach=basePreach+Number(basePreach>0&&activeFace(g,'lord'))+(u.blessings||[]).reduce((n,b)=>n+(b.preach||0),0);if(preach)for(const [target,x] of r.players.entries())if(x!==p&&x.game.hp>0&&!protectedPair(r,r.players.indexOf(p),target))for(const v of units(x.game))if(!loyalty(x.game,v.u,v.row)&&!v.u.token&&!v.u.borrowed&&!v.u.equipment?.includes('М-052')&&!(v.u.blessings||[]).some(b=>b.loyalty)&&v.u.id.startsWith('Ю-')&&Number(map.get(v.u.id).stats.split('/')[0])<=preach&&!/Верность|Невосприимчивость/.test(map.get(v.u.id).ability))for(let dest=0;dest<g[v.row].length;dest++)if(!g[v.row][dest]){const choice={kind:'preach',row,slot,target,targetRow:v.row,targetSlot:v.slot,mode:String(dest),label:map.get(u.id).name+' → '+map.get(v.u.id).name+' (ячейка '+(dest+1)+')'};a.push(choice);if(u.id==='Р-040'&&!g.permanentPreachUsed)a.push({...choice,kind:'permanentPreach',label:'Власть над разумом: '+choice.label});}if(/Очищение/.test(ability(u,map)))for(const v of units(g))if(hasTemporaryPenalty(v.u))a.push({kind:'unitCleanse',row,slot,targetRow:v.row,targetSlot:v.slot,label:'Очищение · '+map.get(v.u.id).name});const n=rank(ability(u,map),'Милосердие');if(n)for(const v of units(g))if(v.u!==u||/Очищение/.test(map.get(u.id).ability))addMercy(a,row,slot,v,map);const d=Math.max(u.grantedDestruction||0,rank(ability(u,map),'Разрушение'));if(d&&g.faith>=1&&!u.destructionUsed)for(const [target,x] of r.players.entries()){
  if(x===p||x.game.hp<=0||protectedPair(r,r.players.indexOf(p),target)&&!/Вероломство/.test(ability(u,map)))continue;
  const add=(targetRow,targetSlot,c)=>a.push({kind:'unitDestruction',row,slot,target,targetRow,targetSlot,
    label:map.get(u.id).name+' → Разрушение: '+c.name});
  for(const v of units(x.game))add(v.row,v.slot,map.get(v.u.id));
  for(const [index,z] of x.game.buildings.entries())if(z&&map.get(z.id).type==='building')add('building',index,map.get(z.id));
 }}return a}
function addMercy(a,row,slot,v,map){a.push({kind:'mercy',row,slot,targetRow:v.row,targetSlot:v.slot,label:'Милосердие: '+map.get(v.u.id).name})}
export function validateExtra(r,p,b,map){
 const c=map.get(p.game.hand[b.index]);
 const choices=b.index===undefined?rulerChoices(r,p,map):extraChoices(r,p,c,map);
 if(!choices.some(x=>['kind','row','slot','mode','target','targetRow','targetSlot'].every(k=>x[k]===b[k])))throw Error('Недопустимое действие');
 return c;
}
export function extra(r,p,b,map){const g=p.game,c=validateExtra(r,p,b,map);
 if(b.kind==='neutral'){
  const magic=!!c.spell_school;
  const cost=magic?spellCost(g,c):faithPrice(g,c);
  const tagged=removeHandCard(g,b.index);
  if(magic){
   g.mana-=cost;payManaCards(g,cost);discardPlayedSpell(g,c.id,tagged);
   absorbHostileSpell(r,p,map);sphereCharge(g,cost);g.spellPlayed=true;
  }else{
   g.faith-=cost;g.discard.push(c.id);
   if(p.ruler==='П-001')vote(g);
  }
  resolveNeutral(r,p,b,c,map,{damage:direct,shell:spellShell,power:magic?spellPower(g,map):0});
  if(magic)magicLink(g,map);
  g.played++;r.log.push(p.name+': '+c.name);return;
 }
 if(b.kind==='legacyHypnosis'){r.players[b.target].game[b.targetRow][b.targetSlot].hypnosis=true;delete g.hypnosisPlacement;return;}if(b.kind.startsWith('legacy')&&b.kind!=='legacySpell'){useLegacy(r,p,b,map,destroyObject);return;}if(b.kind.startsWith('alina')){useAlina(r,p,b,map);return;}if(b.kind.startsWith('face')){useMorgul(r,p,b,map);return;}if(b.kind==='avengingMercy'){const source=g[b.row][b.slot];const target=r.players[b.target].game;direct(target,b.targetRow,b.targetSlot,rank(fullAbility(source,map),'Милосердие'),map);source.used=true;source.acted=true;return;}if(b.kind==='voiceDraw'){delete g.eirwenOffer;if(g.deck.length)(g.hand.length<10?g.hand:g.discard).push(g.deck.pop());return;}if(b.kind==='diplomacy'){proposePact(r,p,b);return;}if(b.kind==='extraRuler'){useAdditionalRuler(r,p,b,map);return;}if(b.kind==='redania'){useRedania(r,g,b,map);return;}if(b.kind==='object'){useObject(r,g,b,map);return;}const u=g[b.row]?.[b.slot];if(b.index===undefined&&u?.hypnosis){delete u.hypnosis;u.used=true;u.acted=true;return;}if(b.kind==='micDamage'||b.kind==='micBless'){if(b.kind==='micBless'){const v=g[b.targetRow][b.targetSlot];g.faith-=2;v.atk+=2;v.hp+=2;v.maxHp+=2;v.micBlessed=true;}else{const e=r.players[b.target].game;if(b.targetRow==='building'){const z=e.buildings[b.targetSlot];z.hp-=5;if(z.hp<=0)destroyObject(e,b.targetSlot,r);}else direct(e,b.targetRow,b.targetSlot,5,map);}u.used=true;u.acted=true;return;}if(b.kind==='reform'){const [dr,ds]=b.mode.split(':');g[dr][+ds]=g[b.targetRow][b.targetSlot];g[b.targetRow][b.targetSlot]=null;u.reformed=true;return;}if(b.kind==='isildur'){if(b.mode==='ruler')g.hp=30;else {const v=g[b.targetRow][b.targetSlot];v.hp=v.maxHp;}g.isildurUsed=true;u.used=true;u.acted=true;return;}if(b.kind==='namedPlacement'){finishNamedPlacement(r,p,b,map);return;}if(b.kind==='descentFace'){activateDescent(r,p,b,map);return;}if(b.kind==='descentPlay'){g.faith-=faithPrice(g,c);removeHandCard(g,b.index);g.discard.push(c.id);g.played++;g.descentUntil=r.round+3;g.descentPending=true;g.descentUses=3;g.descentFaces=[];return;}if(b.kind==='alPatronage'){g.faith-=faithPrice(g,c);removeHandCard(g,b.index);g.aliteliPatronage=true;g.played++;return;}if(b.kind==='highFaith'){g.faith-=faithPrice(g,c);removeHandCard(g,b.index);g.discard.push(c.id);g.played++;if(p.ruler==='П-001')vote(g);const selected=()=>b.mode.split(',').map(x=>{const [row,slot]=x.split(':');return {row,slot:+slot,u:g[row][+slot]}});const buff=(v,fields)=>(v.blessings??=[]).push({...fields,expires:r.round+2});
if(c.id==='Р-050'){for(const x of b.mode.split(',').filter(Boolean)){const [target,row,slot]=x.split(':');r.players[+target].game[row][+slot].judgeBy=r.players.indexOf(p);}for(const {u:v} of morgul(g))if(corps(v.id)===2)buff(v,{verdict:3});}
if(c.id==='Р-049')for(const {u:v} of morgul(g))buff(v,{atk:2,...(corps(v.id)===1?{onslaught:2}:{})});
if(c.id==='Р-052'){const v=morgul(g);for(const {u:w} of v){buff(w,{atk:1,def:1});boostedHeal(g,w,3)}gain(g,'faith',Math.min(4,new Set(v.map(x=>corps(x.u.id))).size));}
if(c.id==='Р-058'){for(const {u:v} of morgul(g))buff(v,{def:2,loyalty:true,...(corps(v.id)===5?{ward:2}:{})});g.hp=Math.min(30,g.hp+5);}
if(c.id==='Р-059'){const e=r.players[b.target].game;for(const v of units(e))direct(e,v.row,v.slot,3,map);for(const {u:v} of morgul(g))if(corps(v.id)===6)buff(v,{revenge:3});}
if(c.id==='Р-057'){const e=r.players[b.target].game;g[b.row][b.slot]=e[b.targetRow][b.targetSlot];e[b.targetRow][b.targetSlot]=null;for(const {u:v} of morgul(g))if(corps(v.id)===4)buff(v,{preach:1});}
if(c.id==='Р-060'){g.hp=30;clearTemporary(g);for(const {u:v} of units(g)){v.hp=v.maxHp;clearTemporary(v);}}
if(['Р-049','Р-050','Р-057','Р-058','Р-059'].includes(c.id))recordScripture(g,c.id);
if(c.id==='Р-053')for(const x of selected())x.u.hp=x.u.maxHp;if(c.id==='Р-056'){u.atk+=3;u.hp+=3;u.maxHp+=3;u.grantedDestruction=3;}if(c.id==='Р-055'){for(const x of selected())g[x.row][x.slot]=null;summon(g,map,9,r.round,b.row,b.slot);}if(c.id==='Р-051'){for(let i=0;i<2;i++){if(g.deck.length)(g.hand.length<10?g.hand:g.discard).push(g.deck.pop());else g.hp-=2;}gain(g,'mana',2);const top=g.deck.splice(Math.max(0,g.deck.length-5)).reverse();g.deck.push(...b.mode.split(',').filter(Boolean).map(i=>top[+i]).reverse());recordScripture(g,c.id);}return;}if(b.kind==='tideHeal'){g.mana-=2;boostedHeal(g,g[b.targetRow][b.targetSlot],4);u.used=true;u.acted=true;return}if(b.kind==='summonAbility'&&u?.id==='М-041'&&/^(front|back):/.test(b.mode)){g.mana-=3;u.used=true;u.acted=true;for(const value of b.mode.split(',')){const [row,slot]=value.split(':');summon(g,map,10,r.round,row,+slot);}return;}if(b.kind==='summonAbility'){const [n,cost]=({'М-026':[10,2],'М-034':[11,1],'М-036':[12,2],'М-079':[1,2],'М-082':[12,2]})[b.mode];if(!summon(g,map,n,r.round,b.mode==='М-079'?'front':undefined))throw Error('Нет места');g.mana-=cost;if(b.mode==='М-034')u.mirrorRound=r.round;u.used=true;u.acted=true;return}if(['preach','permanentPreach'].includes(b.kind)){const enemy=r.players[b.target].game,v=enemy[b.targetRow][b.targetSlot];enemy[b.targetRow][b.targetSlot]=null;g[b.targetRow][+b.mode]=v;markUnitOwnership(v,b.target);if(b.kind==='preach')v.borrowed={owner:b.target};else g.permanentPreachUsed=true;recordFace(g,'conversions');u.used=true;u.acted=true;return}if(b.kind==='unitCleanse'){clearTemporary(g[b.targetRow][b.targetSlot]);u.used=true;u.acted=true;return;}if(b.kind==='mercy'){const v=g[b.targetRow][b.targetSlot];if(/Очищение/.test(map.get(u.id).ability))clearTemporary(v);boostedHeal(g,v,rank(ability(u,map),'Милосердие')+(p.ruler==='П-009'&&g.hp>=5?1:0)+relicBonus(g,'Р-029'));u.used=true;u.acted=true;return}if(b.kind==='unitDestruction'){g.faith--;u.destructionUsed=true;const enemy=r.players[b.target].game;
  const amount=Math.max(u.grantedDestruction||0,rank(ability(u,map),'Разрушение'))+destructionBonus(g,u)+relicBonus(g,'Р-036');
  if(b.targetRow==='building'){
   const object=enemy.buildings[b.targetSlot];object.hp-=amount;
   if(object.hp<=0)destroyObject(enemy,b.targetSlot,r);
  }else{
   const victim=enemy[b.targetRow][b.targetSlot];direct(enemy,b.targetRow,b.targetSlot,amount,map);
   if(victim.hp<=0&&!enemy[b.targetRow].includes(victim))micentiusKill(g,u,r.round);
  }
  return}if(b.kind==='buy'){const cost=purchaseCost(g);g.gold-=cost.gold;g.influence-=cost.influence;g.territories++;g.bought=true;return}if(b.kind==='council'){g.votes-=6;g.rulerUsed=true;if(b.mode==='hp')g.hp=Math.min(30,g.hp+10);if(b.mode==='units')for(const {u} of units(g))boostedHeal(g,u,5);if(b.mode==='resources')for(const k of ['gold','faith','influence'])gain(g,k,4);return}if(b.kind==='wrath'){g.rulerUsed=true;for(const x of r.players){for(const {u} of units(x.game))u.hp-=5;for(const z of x.game.buildings.filter(z=>z&&map.get(z.id)?.type!=='wonder'))z.hp-=5;}for(const x of r.players){sweep(x.game,map);cleanBuildings(x.game);}return}const cost=c.spell_school?spellCost(g,c):c.id.startsWith('Р-')?faithPrice(g,c):artifactCost(g,c);const returned=removeHandCard(g,b.index);if(['riftMove','allySpell','dragonSpell','legacySpell','storm','magic','magicBuilding','move','foresight','crystal','shard','illusion','refined'].includes(b.kind)){g.mana-=cost;payManaCards(g,cost);discardPlayedSpell(g,c.id,returned);if(c.spell_school){absorbHostileSpell(r,p,map);sphereCharge(g,cost);g.spellPlayed=true;if(c.waterSpell)g.waterSpellPlayed=true;}const focused=['М-007','М-008','М-009','М-031','М-044'].includes(c.id)&&b.target!==undefined&&['front','back'].includes(b.row);
if(focused&&spellShell(r,r.players[b.target].game[b.row][b.slot],map)){}else if(b.kind==='allySpell'){const partner=r.players[b.target].game,v=partner[b.row][b.slot];if(c.id==='М-010')(v.blessings??=[]).push({id:c.id,def:2,ownStart:true});else boostedHeal(partner,v,3);}else if(b.kind==='dragonSpell'){damageDragon(r,p,(c.id==='М-007'?3:4)+spellPower(g,map));}else if(b.kind==='legacySpell'){playLegacySpell(r,p,b,c,map,gear);}else if(b.kind==='storm'){const enemy=r.players[b.target].game;for(let i=0;i<enemy[b.row].length;i++)if(enemy[b.row][i])direct(enemy,b.row,i,4+spellPower(g,map),map,true);}else if(b.kind==='illusion')summon(g,map,11,r.round);else if(b.kind==='refined')gain(g,'mana',5);else if(b.kind==='crystal')gain(g,'mana',2);else if(b.kind==='shard'){const d=rollD6(r,c.name);if(d===1)g.mana=Math.max(0,g.mana-1);else gain(g,'mana',d<=3?2:d<=5?4:5);}else if(b.kind==='riftMove'){applyPositionMoves(g,b.mode);}else if(b.kind==='move'){g[b.targetRow][b.targetSlot]=u;g[b.row][b.slot]=null;}else if(b.kind==='foresight'){const top=g.deck.splice(-Math.min(3,g.deck.length)).reverse();g.deck.push(...b.mode.split(',').filter(Boolean).map(i=>top[+i]).reverse());}else if(b.kind==='magicBuilding'){const enemy=r.players[b.target].game;enemy.buildings[b.slot].hp-=4+spellPower(g,map);cleanBuildings(enemy);}else if(c.id==='М-010'){(u.blessings??=[]).push({id:c.id,def:2,ownStart:true});}else if(c.id==='М-011')boostedHeal(g,u,3);else if(c.id==='М-029'){const enemy=r.players[b.target].game;for(const i of [b.slot-1,b.slot+1])if(enemy[b.row][i])direct(enemy,b.row,i,2+spellPower(g,map),map,true);if(!spellShell(r,enemy[b.row][b.slot],map))direct(enemy,b.row,b.slot,4+spellPower(g,map),map,true);}else if(c.id==='М-030'){for(const key of b.mode.split(',')){
  const [player,row,slot]=key.split(':');
  const v=r.players[+player].game[row][+slot];
  if(spellShell(r,v,map))continue;
  if(!/Неудержимость/.test(fullAbility(v,map)))v.frozen=true;
  v.immobilized=true;
}}else if(c.id==='М-031'){if(b.target===undefined){delete u.burn;delete u.frozen;delete u.immobilized;}else{const v=r.players[b.target].game[b.row][b.slot];v.blessings=(v.blessings||[]).filter(z=>!z.id?.startsWith('М-'));}}else if(c.id==='М-008'){const v=r.players[b.target].game[b.row][b.slot];if(!/Неудержимость/.test(fullAbility(v,map)))v.frozen=true;}else direct(r.players[b.target].game,b.row,b.slot,(c.id==='М-007'?3:4)+spellPower(g,map),map,true);magicLink(g,map);if(b.kind!=='crystal')g.played++;r.log.push(p.name+': '+c.name);return;}if(b.kind==='gear'){const mana=gearCost(g,c);g.mana-=mana;payManaCards(g,mana);g.gearPlayed=true;if(/Наследие Тралла|Берсерка/.test(c.name+" "+c.ability))g.thrallPlayed=true;const [,atk,def,hp=0]=gear[c.id];u.atk+=atk;u.def+=def;u.maxHp+=hp;u.hp+=hp;(u.equipment??=[]).push(c.id);if(Number.isInteger(g.seat))(u.equipmentOwners??={})[c.id]=g.seat;if(c.id==='М-046'&&u.summonedRound===r.round&&!u.acted)u.used=false;if(c.id==='М-064')takeFromDeck(g,b.mode.split(',').filter(Boolean))}else if(b.kind==='build'){placeObject(r,p,c,b)}else{g.faith-=cost;g.discard.push(c.id);if(b.kind==='relic'){g.discard.pop();(g.relics??=[]).push({id:c.id,expires:r.round+(['Р-029','Р-054'].includes(c.id)?3:2)});}else if(b.kind==='offering')gain(g,'faith',2);else if(b.kind==='blessing'){(u.blessings??=[]).push({...blessings[c.id],id:c.id,expires:r.round+2});if(c.id==='Р-015'&&u.summonedRound===r.round&&!u.acted)u.used=false;}else if(b.kind==='destruction'){direct(r.players[b.target].game,b.row,b.slot,c.id==='Р-006'?2:3,map);}else{boostedHeal(g,u,prayers[c.id]+relicBonus(g,'Р-029'));if(c.id==='Р-010')clearTemporary(u)}if(p.ruler==='П-001')vote(g)}if(b.kind==='gear')magicLink(g,map);if(b.kind!=='offering')g.played++;r.log.push(p.name+': '+c.name)}
function cleanBuildings(g){g.buildings.forEach((z,i)=>{if(z&&z.hp<=0)destroyObject(g,i)})}
export function prepareStart(r,p,map) {
  prepareLegacyTurn(p.game);
  const g=p.game;for(const x of r.players)for(const {u} of units(x.game)){if(u.judgeBy===r.players.indexOf(p))delete u.judgeBy;if(u.descentJudgeBy===r.players.indexOf(p))delete u.descentJudgeBy;}g.relicUsed={};g.emperorKillUsed=false;g.turnNumber=(g.turnNumber??0)+1;
  for(const {u,row,slot} of units(g))if(u.borrowed){const owner=r.players[u.borrowed.owner].game;markUnitOwnership(u,u.borrowed.owner);delete u.borrowed;g[row][slot]=null;const dest=owner[row].findIndex(v=>!v);if(dest>=0)owner[row][dest]=u;else discardOwnedUnit(owner,u);}
  if(p.ruler==='П-001')gain(g,'faith',1);
  if(g.redaniaSide==='royal')gain(g,'gold',1);
  objectStart(r,p,map);
}
export function extraStartChoices(p,map){
  const g=p.game;
  const result=units(g).filter(({u})=>u.id==='Р-061'&&u.judgeBy===undefined)
    .map(({row,slot})=>({kind:'startNamed',mode:'isildur',row,slot,label:map.get('Р-061').name+' · исцеление соседей'}));
  if(p.ruler==='П-009')result.push({kind:'startNamed',mode:'aliteli',label:'Алители · эффект начала хода'});
  return result;
}
export function resolveExtraStart(r,p,b,map) {
  const g=p.game;
  if(b.mode==='isildur'){
    if(g[b.row][b.slot]?.id!=='Р-061')return;
    for(const i of [b.slot-1,b.slot+1]){
      const unit=g[b.row][i];
      if(unit)boostedHeal(g,unit,unit.maxHp-unit.hp);
    }
  }else if(g.hp>=5){
    const heal=g.aliteliPatronage?2:1;g.hp=Math.min(30,g.hp+heal);
    for(const {u} of units(g))boostedHeal(g,u,heal,{fromPatronage:true});
  }else{
    for(const [i,x] of r.players.entries())if(!protectedPair(r,r.players.indexOf(p),i)&&(x===p?!g.aliteliPatronage:true))for(const {u} of units(x.game)){const ward=Math.max(rank(fullAbility(u,map),'Оберег'),objectWard(x.game,u,map));hurt(u,Math.max(0,3-ward));}
    for(const x of r.players)sweep(x.game,map);
  }
}
export function extraStart(r,p,map){
  prepareStart(r,p,map);
  for(const b of extraStartChoices(p,map))resolveExtraStart(r,p,b,map);
}
export function extraEnd(g,map){delete g.eirwenOffer;endRulerTurn(g);endLegacyTurn(g);for(const {u} of units(g)){delete u.immobilized;}sweep(g,map);for(const {u} of units(g))u.blessings=(u.blessings||[]).filter(b=>!b.haste&&!b.targetEndTurn)}
function direct(g,row,slot,n,map,magical=false){const u=g[row][slot];const ward=wardValue(g,u,map);hurt(u,Math.max(0,n-ward-(magical?barrier(g,row)+(g.reactionReduction??0):0)));sweep(g,map)}
export function expire(r){for(const p of r.players){const g=p.game;if(g.avengingUntil===r.round){for(const {u} of units(g))if(isAliteliServant(u.id))boostedHeal(g,u,3);delete g.avengingUntil;}}for(const p of r.players){const g=p.game;g.relics=(g.relics||[]).filter(z=>{if(r.round<z.expires)return true;g.discard.push(z.id);return false});}for(const p of r.players)for(const {u} of units(p.game))u.blessings=(u.blessings||[]).filter(b=>{const live=b.ownStart||b.endThisTurn||b.emperorUntil!==undefined||b.expires===undefined||r.round<b.expires;if(!live&&b.hpBonus){u.maxHp-=b.hpBonus;u.hp=Math.max(1,u.hp-b.hpBonus);}return live;})}

function permutations(a){return a.length?a.flatMap((x,i)=>permutations(a.filter((_,j)=>i!==j)).map(v=>[x,...v])):[[]]}
function fullAbility(u,map){if(u.judgeBy!==undefined||u.morgulJudged||u.descentJudgeBy!==undefined)return '';return [ability(u,map),...(u.equipment||[]).map(id=>map.get(id).ability)].join(' ')}
export function spellCost(g,c){if(manaSphere(g)&&(g.sphereCharges??0)>=5)return 0;return Math.max(1,Number(c.stats)-objectSpellDiscount(g,c)-2*Number(units(g).some(({u})=>u.equipment?.includes('М-064')))-2*Number(!g.spellPlayed&&units(g).some(({u})=>u.id==='М-057'))-(g.spellPlayed?0:units(g).some(({u})=>(u.equipment||[]).includes('М-017')||u.id==='М-040')?1:0))}
function spellPower(g,map){if(g.magicSilence)return 0;return Math.max(Number(hasObject(g,'С-054')&&units(g).some(({u})=>u.id.startsWith('М-'))),...units(g).flatMap(({u})=>[u.id,...(u.equipment||[])].map(id=>id==='М-054'?(['Ю-063','М-057'].includes(u.id)?2:1):rank(id===u.id?ability(u,map):map.get(id).ability,'Усиление чар'))))}
export function magicLink(g,map){if(g.magicPlayed)return;g.magicPlayed=true;for(const {u} of units(g))boostedHeal(g,u,Math.max(...[u.id,...(u.equipment||[])].map(id=>rank(id===u.id?ability(u,map):map.get(id).ability,'Магическая связь'))))}

function relicBonus(g,id){if(!(g.relics||[]).some(z=>z.id===id)||(g.relicUsed||{})[id])return 0;(g.relicUsed??={})[id]=true;return 1;}

function redaniaChoices(g) {
  if (g.rulerUsed) return [];
  if (g.redaniaSide==='rebel') return [{kind:'redania',mode:'rally',label:'Рулен II · поднять восстание'}];
  if (g.redaniaSide!=='royal') return [];
  const empty=g.front.flatMap((unit,i)=>unit?[]:[i]);
  return empty.flatMap((slot,i)=>[[slot],...empty.slice(i+1).map(other=>[slot,other])])
    .map(slots=>({kind:'redania',mode:slots.join(','),label:'Рейнард III · призвать гвардейцев: '+slots.map(i=>i+1).join(', ')}));
}
function useRedania(r,g,b,map) {
  g.rulerUsed=true;
  if (b.mode==='rally') {
    g.rebelRally=true;
    for (const {u} of units(g)) if (rebels.has(u.id)&&!u.acted&&u.summonedRound===r.round) u.used=false;
    return;
  }
  const [,atk,hp,def]=map.get('Ю-026').stats.split('/').map(Number);
  for (const slot of b.mode.split(',').map(Number)) {
    g.front[slot]={id:'Ю-026',atk,baseAtk:atk,hp,maxHp:hp,def,used:true,acted:false,summonedRound:r.round};
  }
}


function iceBindingChoices(r,p,map){
  const owner=r.players.indexOf(p);
  const available=r.players.flatMap((enemy,index)=>{
    if(enemy===p||enemy.game.hp<=0||protectedPair(r,owner,index))return [];
    return units(enemy.game).filter(({u})=>!/Невосприимчивость/.test(fullAbility(u,map)))
      .map(({u,row,slot})=>({key:index+':'+row+':'+slot,name:enemy.name+' · '+map.get(u.id).name}));
  });
  return available.flatMap((first,i)=>[first,...available.slice(i+1).map(second=>({
    key:first.key+','+second.key,name:first.name+' / '+second.name,
  }))]).map(({key,name})=>({mode:key,label:'Ледяные оковы · '+name}));
}


function vacantSlots(g){
  return ['front','back'].flatMap(row=>g[row].flatMap((u,slot)=>u?[]:[row+':'+slot]));
}
function atMostTwo(slots){
  return [[],...slots.map(slot=>[slot]),...slots.flatMap((slot,i)=>slots.slice(i+1).map(second=>[slot,second]))];
}
function slotLabel(slots){
  return slots.map(key=>{const [row,slot]=key.split(':');return (row==='front'?'передний':'задний')+' '+(+slot+1);}).join(', ');
}
export function alinaPlacementChoices(g){
  return atMostTwo(vacantSlots(g)).map(slots=>({kind:'alinaIllusions',mode:slots.join(','),
    label:slots.length?'Совершенная иллюзия · '+slotLabel(slots):'Совершенная иллюзия · пропустить'}));
}
export function alinaForesightChoices(g,map){
  const ids=g.deck.slice(-g.alinaForesight).reverse();
  return permutations(ids.map((_,i)=>i)).map(order=>({kind:'alinaForesight',mode:order.join(','),
    label:'Предвидение · '+order.map(i=>map.get(ids[i]).name).join(' → ')}));
}
function alinaChoices(r,p,map){
  const g=p.game;
  if(g.alinaPlacement)return alinaPlacementChoices(g);
  return units(g).flatMap(({u,row,slot})=>{
    if(u.id!=='М-058'||thrallLevel(u)>=5||cursedSilence(u)||u.used||u.frozen||u.prison||u.seal?.mode==='silence'||g.magicSilence||u.suppressed||u.judgeBy!==undefined)return [];
    const result=[];
    if(g.mana>=3)for(const slots of atMostTwo(vacantSlots(g).filter(key=>key.startsWith('front:'))).slice(1)){
      result.push({kind:'alinaConstruct',row,slot,mode:slots.join(','),label:'Созидание II · '+slotLabel(slots)});
    }
    if(g.mana<2)return result;
    for(const [target,enemy] of r.players.entries()){
      if(enemy===p||enemy.game.hp<=0||protectedPair(r,r.players.indexOf(p),target))continue;
      for(const {u:other,row:targetRow,slot:targetSlot} of units(enemy.game)){
        const c=map.get(other.id);
        if(other.token||other.borrowed||other.id==='Ю-064'||other.equipment?.includes('М-052')||Number(c.stats.split('/')[0])>5||loyalty(enemy.game,other,targetRow)||
          /Верность|Невосприимчивость/.test(fullAbility(other,map))||other.blessings?.some(b=>b.loyalty))continue;
        for(const [dest,occupied] of g[targetRow].entries())if(!occupied){
          result.push({kind:'alinaCharm',row,slot,target,targetRow,targetSlot,mode:String(dest),
            label:'Чары любви · '+enemy.name+' · '+c.name+' → '+(dest+1)});
        }
      }
    }
    return result;
  });
}
export function useAlina(r,p,b,map){
  const g=p.game;
  const actor=g[b.row]?.[b.slot];
  if(actor?.hypnosis){delete actor.hypnosis;actor.used=true;actor.acted=true;return;}
  if(b.kind==='alinaForesight'){
    const ids=g.deck.splice(-Math.min(g.alinaForesight,g.deck.length)).reverse();
    g.deck.push(...b.mode.split(',').filter(Boolean).map(i=>ids[+i]).reverse());
    return;
  }
  if(b.kind==='alinaCharm'){
    g.mana-=2;
    const enemy=r.players[b.target].game;
    const target=enemy[b.targetRow][b.targetSlot];
    enemy[b.targetRow][b.targetSlot]=null;
    g[b.targetRow][+b.mode]=target;
    markUnitOwnership(target,b.target);
    target.borrowed={owner:b.target};
  }else{
    const illusion=b.kind==='alinaIllusions';
    if(illusion)delete g.alinaPlacement;
    else g.mana-=3;
    for(const key of b.mode.split(',').filter(Boolean)){
      const [row,slot]=key.split(':');
      summon(g,map,illusion?11:12,r.round,row,+slot);
    }
    if(illusion)return;
  }
  const u=g[b.row][b.slot];
  u.used=true;
  u.acted=true;
}




function otherNamedChoices(g,map){
  const result=[];
  if(g.eirwenOffer)result.push({kind:'voiceDraw',label:'Голос Эйрвена · взять карту'});
  if(g.mana<3||g.magicSilence)return result;
  const slots=vacantSlots(g);
  for(const {u,row,slot} of units(g)){
    if(u.id!=='М-041'||u.used||u.frozen||u.prison||u.judgeBy!==undefined||u.suppressed||u.seal?.mode==='silence')continue;
    for(const selected of atMostTwo(slots).slice(1))result.push({kind:'summonAbility',row,slot,mode:selected.join(','),
      label:'Некромантия II · '+slotLabel(selected)});
  }
  return result;
}
export function consumeCounteredSpell(p,b,c){
  const g=p.game,cost=spellCost(g,c);
  g.mana-=cost;payManaCards(g,cost);
  const returned=removeHandCard(g,b.index);
  discardPlayedSpell(g,c.id,returned);
  g.played++;g.spellPlayed=true;sphereCharge(g,cost);
  if(c.waterSpell)g.waterSpellPlayed=true;
}

function sphereCharge(g,cost){
  if(!manaSphere(g))return;
  g.sphereCharges=cost>0?(g.sphereCharges??0)+1:0;
}

function avengingChoices(r,p,map){
  const g=p.game;
  if(r.round>=(g.avengingUntil??0))return [];
  return units(g).flatMap(({u,row,slot})=>{
    if(u.id==='Р-061'||u.used||u.frozen||u.prison||u.suppressed||u.seal?.mode==='silence'||
      !isAliteliServant(u.id)||!rank(fullAbility(u,map),'Милосердие'))return [];
    return r.players.flatMap((x,target)=>x===p||x.game.hp<=0||protectedPair(r,r.players.indexOf(p),target)?[]:
      units(x.game).filter(({u:v})=>!/Невосприимчивость/.test(fullAbility(v,map))).map(({u:v,row:targetRow,slot:targetSlot})=>({
        kind:'avengingMercy',row,slot,target,targetRow,targetSlot,label:'Карающее Милосердие · '+map.get(v.id).name,
      })));
  });
}


const sixScriptures=['Р-049','Р-050','Р-051','Р-057','Р-058','Р-059'];
function recordScripture(g,id){
  const marks=g.scriptures??=[];
  if(!marks.includes(id))marks.push(id);
  if(!g.scriptureReward&&sixScriptures.every(mark=>marks.includes(mark))){
    g.scriptureReward=true;
    g.hp=Math.min(30,g.hp+10);
    gain(g,'faith',6);
  }
}

