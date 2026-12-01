import {morgulServant,isBrokilonUnit,isMonster,isSeaUnit,aliteli,nilfgaard,raceCount,sinCount,sins} from './identity.mjs';

export const rank=(a,key)=>{const m=a.match(new RegExp('(?:^|[^А-Яа-яЁё])'+key+' (IV|III|II|I|[0-9]+)(?![I0-9])'));return m?({I:1,II:2,III:3,IV:4}[m[1]]||Number(m[1])):0};
const units=g=>[...g.front,...g.back].filter(Boolean);
export const ability=(u,map)=>u.judgeBy!==undefined||u.descentJudgeBy!==undefined||u.morgulJudged?'':[map.get(u.id).ability,u.copiedAbility].filter(Boolean).join(', ');
export function stats(g,u,row,slot,round,map){const a=ability(u,map), allies=units(g).filter(v=>v!==u);let atk=u.atk+(u.blessings||[]).reduce((n,b)=>n+(b.atk||0),0),def=u.def+(u.blessings||[]).reduce((n,b)=>n+(b.def||0),0);const skellige=new Set(['Ю-008','Ю-009','Ю-028','Ю-029','Ю-040']);if(allies.some(v=>skellige.has(v.id)))atk+=rank(a,'Братство');const races={'Ю-001':'человек','Ю-002':'человек','Ю-003':'эльф','Ю-004':'человек','Ю-005':'человек','Ю-006':'человек','Ю-007':'человек','Ю-008':'человек','Ю-009':'человек','Ю-010':'рыболюд','Ю-011':'рыболюд','Ю-012':'дриада','Ю-013':'дриада','Ю-021':'человек','Ю-017':'гоблин','Ю-018':'орк','Ю-020':'дворф','Ю-022':'орк','Ю-023':'краснолюд','Ю-032':'дриада','Ю-042':'энт'};if(races[u.id]&&allies.some(v=>races[v.id]&&races[v.id]!==races[u.id]))atk+=rank(a,'Единство');const sea=g.ruler==='П-005'&&isSeaUnit(u.id);
const tide=rank(a,'Прилив'),ebb=rank(a,'Отлив');
if(round%2||(sea&&round<=g.dualTide))atk+=tide+Number(sea&&tide>0)+Number(sea);
if(round%2===0||(sea&&round<=g.dualTide))def+=ebb+Number(sea&&ebb>0)+Number(sea);
if(g.ruler==='П-007'&&isMonster(u.id))atk++;
if(g.ruler==='П-007'&&/Неподконтрольность/.test(a))def++;if(u.hp<=Math.floor(u.maxHp/2))atk+=rank(a,'Ярость');if(allies.every(v=>v.baseAtk<=u.baseAtk))atk+=rank(a,'Гордыня');atk+=Math.min(3,rank(a,'Стая')*allies.filter(v=>rank(ability(v,map),'Стая')).length);atk+=Math.max(0,...g[row].filter(v=>v&&v!==u).map(v=>rank(ability(v,map),'Воодушевление')));if([g[row][slot-1],g[row][slot+1]].some(v=>v&&rank(ability(v,map),'Строй')))def+=rank(a,'Строй');const buildings=(g.buildings||[]).filter(Boolean).map(z=>z.id);if(buildings.includes('С-011')&&races[u.id]==='эльф')atk++;if(buildings.includes('С-013')&&['орк','гоблин','хобгоблин'].includes(races[u.id]))atk++;if(buildings.includes('С-016')&&['Ю-006','Ю-026'].includes(u.id))def++;if(buildings.includes('С-017')&&['Ю-004','Ю-005','Ю-024','Ю-025','Ю-038','М-003'].includes(u.id))atk++;if(u.id==='Ю-061'&&u.judgeBy===undefined)atk+=u.rage||0;if(u.id==='Ю-059'){if(round%2)atk+=3;else def+=3;}if((buildings.includes('С-045')||buildings.includes('С-053'))&&row==='front')def+=2;
if(buildings.includes('С-055')&&nilfgaard.has(u.id))atk+=2;
if(u.hp<=Math.floor(u.maxHp/2)&&(u.equipment||[]).includes('М-062'))atk+=Math.max(0,4-rank(a,'Ярость'));if(u.resurrected&&allies.some(v=>v.id==='Ю-062'&&v.hp>0))atk++;
if(morgulServant(u.id)){if(g.morgulFace==='conqueror')atk+=2;if(g.morgulFace==='unyielding')def+=2;}
if(g.descent&&/^Р-(00[1-4]|02[1-6]|03[7-9]|04[0-2])$/.test(u.id)){atk++;def++;}
if(g.descentFace==='conqueror')atk+=3;
if(g.descentFace==='unyielding')def+=3;
if(u.crypt){atk+=3;def++;}
if(g.punishingUntil>=round&&aliteli.has(u.id))atk+=3;
if(g.ruler==='П-009'&&g.hp>0&&g.hp<5&&aliteli.has(u.id))atk+=g.lastMercy?3:2;
if(sins.has(u.id)){
 const count=sinCount(g);
 if(count>=2)atk++;
 if(count>=3)def++;
}
if(g.ruler==='П-002'){
 const count=raceCount(g);
 atk+=Number(count>=2)+Number(count>=4);
 def+=Number(count>=3)+Number(count>=6);
}
if(g.side==='royal'&&u.id==='Ю-026')def++;
if(g.side==='rebels'&&u.id==='Ю-027')atk++;
if(g.ruler==='П-004'&&nilfgaard.has(u.id))atk+=Math.min(3,Math.floor(g.territories/2));
const command=Math.max(0,...allies.filter(v=>nilfgaard.has(u.id)&&nilfgaard.has(v.id))
 .map(v=>rank(ability(v,map),'Командование')));
return {atk:Math.max(0,atk+command-(u.disease?1:0)),def};}
export const hasSphere=game=>units(game).some(unit=>(unit.equipment||[]).includes('М-063'));
export const manaCap=game=>hasSphere(game)?20:10;
export function spendMagic(game,cost,spell=false){
 if(spell&&hasSphere(game)){
  if(game.sphereCharges===5&&cost===0)game.sphereCharges=0;
  else if(cost>0)game.sphereCharges=Math.min(5,(game.sphereCharges||0)+1);
 }

 game.mana-=cost;
 game.magicCardPlayed=true;
 for(const unit of units(game)){
  if(!unit.seals)continue;
  const mana=(unit.sealRemainder||0)+cost;
  unit.seals=Math.max(0,unit.seals-Math.floor(mana/2));
  unit.sealRemainder=mana%2;
 }
}
export function heal(u,n){u.hp=Math.min(u.maxHp,u.hp+n)}
export function startEffects(g,map){g.magicPlayed=false;g.magicCardPlayed=false;g.spellPlayed=false;g.mana=Math.min(manaCap(g),g.mana+Math.min(4,units(g).reduce((n,u)=>n+rank(ability(u,map),'Магический источник')+(u.equipment||[]).includes('М-035')*2+(u.equipment||[]).includes('М-048')*2+(u.equipment||[]).includes('М-055')*2+(u.equipment||[]).includes('М-063')*3,0)));for(const u of units(g)){u.acted=false;u.used=false;u.reformed=false;u.blessings=(u.blessings||[]).filter(b=>!b.ownStart);u.destructionUsed=false;const a=ability(u,map);if(u.burn){hurt(u,u.burn);u.burn=0;}if(u.hp<=0)continue;const brokilon=g.ruler==='П-006'&&isBrokilonUnit(u.id);
const growth=rank(a,'Разрастание');
const n=growth+Number(brokilon&&growth>0);if(n&&(u.growth||0)<3){u.growth=(u.growth||0)+1;u.maxHp+=n;u.hp+=n;}const regen=rank(a,'Регенерация');heal(u,Math.max(regen+Number(brokilon&&regen>0),Number(sins.has(u.id)&&sinCount(g)>=4),
 Number(g.ruler==='П-002'&&raceCount(g)>=5)));}sweep(g,map);}
export function endEffects(g,map){for(const u of units(g)){delete u.disease;if(!u.acted)heal(u,rank(ability(u,map),'Бездействие'));if(u.poison){hurt(u,u.poison);u.poison=0;}}sweep(g,map);}
export function sweep(g,map){for(const row of ['front','back'])for(let i=0;i<4;i++){const u=g[row][i];if(!u||u.hp>0)continue;const n=rank(ability(u,map),'Возвращение');if(n&&!u.returned){u.returned=true;u.hp=Math.min(u.maxHp,n);continue;}if(g.side==='rebels'&&u.id==='Ю-027'&&!g.rebelLoss){
 g.rebelLoss=true;g.influence=Math.min(10,g.influence+2);
}if(aliteli.has(u.id)&&g.relics?.some(relic=>relic.id==='Р-054')&&!g.staffExhausted){
 g.staffExhausted=true;u.hp=1;continue;
}if(u.id==='Ю-062'&&!u.phylacteryUsed&&u.judgeBy===undefined){
 g.phylactery={unit:u,row,slot:i};
 u.phylacteryUsed=true;
 g[row][i]=null;
 continue;
}
if((u.equipment||[]).includes('М-063')&&!units(g).some(v=>v!==u&&v.hp>0&&(v.equipment||[]).includes('М-063'))){
 g.mana=Math.min(10,g.mana);delete g.sphereCharges;
}
if(!u.token){
 if(u.resurrected)(g.resurrectionSpent??=[]).push(u.id);
 else g.discard.push(u.id);
 g.discard.push(...(u.equipment||[]));
}g[row][i]=null;}}
export function onHit(u,v,map){const a=ability(u,map);if(!/Невосприимчивость/.test(ability(v,map))){v.poison=Math.max(v.poison||0,rank(a,'Яд'));v.burn=Math.max(v.burn||0,Math.max(rank(a,'Горение'),u.id==='Ю-058'?3:0));}}
export function onKill(g,u,map){const a=ability(u,map);if(!u.onslaught){u.atk+=Math.max(rank(a,'Натиск'),...(u.blessings||[]).map(b=>b.onslaught||0));u.onslaught=true;}heal(u,rank(a,'Пожирание'));if(u.id==='Ю-050'&&(u.gluttony||0)<3){u.gluttony=(u.gluttony||0)+1;u.maxHp+=2;u.hp+=2;}if(!u.greed){g.gold=Math.min(10,g.gold+rank(a,'Алчность'));u.greed=true;}}

export function hurt(u,n){if(n>0&&!(u.seals>0)){u.hp-=n;if(u.id==='Ю-061'&&u.judgeBy===undefined)u.rage=Math.min(5,(u.rage||0)+1);}}
