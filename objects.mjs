import {discardOwnedUnit} from './card-state.mjs';
import {sinTier,thrallLevel} from './passive-groups.mjs';
import {ability,rank} from './abilities.mjs';
import { sealed } from './legacy.mjs';
import { activeFace, isMorgulServant, recordFace } from './morgul.mjs';
import { randomInt } from 'node:crypto';
import { shuffle } from './setup.mjs';
import { summon } from './tokens.mjs';
import { raceOf } from './identity.mjs';

const aliases = new Map([['Ч-007', 'С-056'], ['Ч-009', 'С-059']]);
export const canonicalId = id => aliases.get(id) ?? id;
export const permanent = c => c?.type === 'building' || c?.type === 'wonder';
export const objects = g => (g.buildings ?? []).filter(Boolean);
export const hasObject = (g, id) => objects(g).some(z => z.id === id);
export const defender = (z, map) => map.get(z.id)?.type === 'building' && /Защитник/.test(map.get(z.id).ability);
export const chambers = (g, map) => objects(g).some(z => map.get(z.id)?.type === 'building' && /Покои правителя/.test(map.get(z.id).ability));
const defenders = (g, map) => objects(g).filter(z => defender(z, map)).length;
const units = g => ['front', 'back'].flatMap(row => (g[row]??[]).filter(u=>u&&!sealed(u)));
export const races = g => new Set(units(g).map(u => raceOf(u.id)).filter(Boolean)).size;
export const manaSphere=g=>units(g).find(u=>u.equipment?.includes('М-063'));
export const resourceLimit=(g,k)=>k==='mana'&&manaSphere(g)?20:10;
const gain = (g, k, n) => g[k] = Math.min(resourceLimit(g,k), (g[k] ?? 0) + n);
const heal = (u, n) => u.hp = Math.min(u.maxHp, u.hp + n);
const inHand = (g, id) => { if (id) (g.hand.length < 10 ? g.hand : g.discard).push(id); };
export const groveProtects = (g, u) => hasObject(g, 'С-056') && ['dryad', 'ent'].includes(raceOf(u.id));
const nilfgaard = new Set(['Ю-004','Ю-005','Ю-024','Ю-025','Ю-038','Ю-055','Ю-058','М-003']);
const namedArchers = new Set(['Ю-003','Ю-012']);
const namedCavalry = new Set(['Ю-038']);
export const royalRedania = new Set(['Ю-006','Ю-026']);
export const rebels = new Set(['Ю-027','Ю-039','Ю-054']);
const creatures = new Set(['Ю-014','Ю-015','Ю-016','Ю-033','Ю-034','Ю-043','Ю-044','Ю-045','Ю-056','Ю-059','Ю-060','T-14','T-15','T-16','T-17','T-18','T-19','T-20','T-21','T-22']);
const sins = new Set(['Ю-049','Ю-050','Ю-051','Ю-052','Ю-053','Ю-061','М-058']);
const conclave = c => /(?:^|[, .])Конклав(?:[., ]|$)/.test(c?.ability ?? '');
const elder = id => ['Ю-063','М-057'].includes(id);
const magicalUnit = c => c?.id.startsWith('М-') && c.stats.split('/').length === 4;
export const objectWard = (g, u, map) => Math.max(
  hasObject(g, 'З-027') && raceOf(u.id) === 'dryad' ? 1 : 0,
  hasObject(g, 'З-040') && raceOf(u.id) === 'ent' ? 2 : 0,
  hasObject(g, 'С-033') && magicalUnit(map.get(u.id)) ? 1 : 0,
  hasObject(g, 'З-053') && map.get(u.id)?.rarity >= 4 ? 2 : 0,
);
export const barrier = (g, row) => hasObject(g, 'З-050') && ['ruler','back'].includes(row) ? 2 : 0;
export const loyalty = (g, u, row) => (u.blessings??[]).some(b=>b.loyalty) || (thrallLevel(u)>=3) || (sins.has(u.id)&&sinTier(g)>=6) || (g.ruler==='П-002'&&races(g)>=7) || (g.redaniaSide==='royal' && royalRedania.has(u.id)) || (g.round<(g.descentUntil??0)&&isMorgulServant(u.id)) || u.revivedByMalkarion&&units(g).some(v=>v.id==='Ю-062') || groveProtects(g, u) || (row === 'front' && hasObject(g, 'С-053'));

export function objectStats(g, u, row, round, map, bonuses) {
  const has = id => hasObject(g, id);
  const race = raceOf(u.id);
  const manyRaces = races(g) >= 3;
  const front = row === 'front';
  const orcs = ['orc','goblin','hobgoblin'].includes(race);
  let atk=0,def=0;
  const add=(source,attack=0,defense=0)=>{
    atk+=attack;def+=defense;
    if(attack||defense)bonuses?.push({source,atk:attack,def:defense});
  };
  const title=id=>map.get(id)?.name||id;
  if(race==='elf'&&(has('С-011')||has('С-029')))add(title(has('С-011')?'С-011':'С-029'),1);
  if(namedArchers.has(u.id)&&has('З-003'))add(title('З-003'),1);
  if(royalRedania.has(u.id)&&has('С-016'))add(title('С-016'),0,1);
  const ruler=map.get(g.ruler)?.name;
  if(g.ruler==='П-001'&&['Ю-035','Ю-036','Р-072'].includes(u.id))add(ruler,0,1);
  if(sins.has(u.id)){const tier=sinTier(g);add('Семь Грехов',Number(tier>=2),Number(tier>=3));}
  if(rebels.has(u.id))add('Восстание',Math.max(0,...units(g).filter(v=>v!==u&&rebels.has(v.id)).map(v=>rank(ability(v,map),'Восстание'))));
  if(g.ruler==='П-002'){const n=races(g);add(ruler,Number(n>=2)+Number(n>=4),Number(n>=3)+Number(n>=6));}
  if(g.ruler==='П-004'&&nilfgaard.has(u.id))add(ruler,Math.min(3,Math.floor(g.territories/2)));
  if(g.ruler==='П-005'&&race==='fish'){
    const both=round<(g.oceanUntil??0);
    add(ruler,Number(both||round%2===1),Number(both||round%2===0));
  }
  if(g.ruler==='П-007'){
    add(ruler,Number(creatures.has(u.id)),Number(/Неподконтрольность/.test(map.get(u.id)?.ability??'')));
  }
  if (g.redaniaSide==='royal' && royalRedania.has(u.id)) add('Рейнард III',0,1);
  if (g.redaniaSide==='rebel' && rebels.has(u.id)) add('Рулен II',g.rebelRally?4:1);
  atk += Number(orcs && (has('С-013') || has('С-031')));
  def += Number(orcs && has('С-031'));
  atk += Number(nilfgaard.has(u.id) && (has('С-017') || has('С-055')));
  def += Number(front && nilfgaard.has(u.id) && has('З-024'));
  def += Number(magicalUnit(map.get(u.id)) && has('С-033'));
  if (race === 'fish' && has('С-034')) {
    atk += round % 2;
    def += 1 - round % 2;
  }
  atk += Number(manyRaces && (has('С-043') || (front && has('З-034'))));
  def += Number(manyRaces && has('С-043'));
  if(front){const id=['С-045','С-053','З-051'].find(has);if(id)add(title(id),0,id==='З-051'?1:2);}
  if(has('З-053')&&map.get(u.id)?.rarity>=4)add(title('З-053'),1,1);
  if (has('С-048') && ['T-10','T-14','T-16'].includes(u.id)) atk++;
  if (creatures.has(u.id) && has('С-035')) atk++;
  if(g.scriptureReward&&isMorgulServant(u.id))add('Шесть писаний',2,2);
  if (isMorgulServant(u.id)) { atk+=has('З-054')?2:Number(has('С-036')); def+=Number(has('С-036')||has('З-054')); }
  if(g.round<(g.descentUntil??0)&&isMorgulServant(u.id)){atk++;def++;}
  if(isMorgulServant(u.id)){if(activeFace(g,'conqueror'))add('Моргул · Завоеватель',2);if(activeFace(g,'unyielding'))add('Моргул · Несокрушимый',0,2);}
  if(sins.has(u.id)&&has('З-044'))add(title('З-044'),0,1);
  if (objects(g).some(z=>z.id==='З-045' && (z.side==='royal'?royalRedania:rebels).has(u.id))) {atk++;def++;}
  if(u.revivedByMalkarion&&units(g).some(v=>v.id==='Ю-062'))atk++;
  if(magicalUnit(map.get(u.id))&&units(g).some(v=>v!==u&&v.id==='М-061'))atk+=2;
  if((u.equipment?.length??0)>0&&units(g).some(v=>v.id==='М-060'))add(title('М-060'),1,1);
  if(isAliteliServant(u.id)){if(u.id!=='Р-061'&&units(g).some(v=>v.id==='Р-061'))add(title('Р-061'),0,1);if(g.ruler==='П-009'&&g.hp<5)add(ruler,g.aliteliPatronage?3:2);if(round<(g.avengingUntil??0))atk+=3;}
  if (elder(u.id)) {
    if(units(g).some(v=>v!==u&&v.id==='М-057')){atk+=2;def++;}
    atk += has('С-060') || has('З-056') ? 2 : 0;
    def += has('З-056') ? 2 : Number(has('С-060'));
  }
  return {atk, def};
}

export const purchaseCost = g => ({gold: Math.max(1, g.territories + 1 - Number(hasObject(g,'З-006')) - Number(g.ruler==='П-004')), influence: Math.max(1,g.territories+1-Number(g.ruler==='П-004'))});
export const eventCost = (g, c) => Math.max(1, Number(c.stats) - Number(!g.eventPlayed && hasObject(g,'С-044')));
export function artifactCost(g,c) {
  const price=Number(c.stats.split('/')[0]);
  if((g.maharitUntil??0)>g.round&&['М-016','М-033','М-048'].includes(c.id))return Math.max(1,price-2);
  return price;
}

export function gearCost(g, c) {
  const price=artifactCost(g,c);
  const thrall = !g.thrallPlayed && /Наследие Тралла|Берсерка/.test(c.name+' '+c.ability) && hasObject(g,'З-049');
  if (g.gearPlayed) return Math.max(1,price-2*Number(thrall));
  return Math.max(1, price - Number(hasObject(g,'С-030') || hasObject(g,'Ч-003')) -
    Number(hasObject(g,'С-054')) - 2 * Number(hasObject(g,'С-059')) - 2 * Number(units(g).some(u=>u.id==='М-060')) - Number(units(g).some(u=>u.id==='М-021')) - 2*Number(thrall));
}
export const objectSpellDiscount = (g,c) => {
  const general=g.spellPlayed?0:Math.max(hasObject(g,'З-052')?2:0,hasObject(g,'С-060')?1:0);
  const water=c.waterSpell&&!g.waterSpellPlayed&&hasObject(g,'З-039')?2:0;
  return general+water;
};

export function unitPrice(g, c, round, index) {
  const gold = c.id.startsWith('Ю-');
  let price = Number(c.stats.split('/')[0]);
  if (gold && g.mobilization?.left && round <= g.mobilization.expires) price -= 2;
  if (gold && !g.goldUnitPlayed) {
    price -= Number(hasObject(g,'С-055') || (hasObject(g,'З-022') && races(g)>=3) ||
      (!g.ordinaryGoldPlayed && hasObject(g,'З-009') && c.rarity === 0));
  }
  if (gold && g.goldUnitPlayed && !g.ordinaryGoldPlayed && hasObject(g,'З-009') && c.rarity===0) price--;
  if (!g.flyingPlayed && hasObject(g,'Ч-002') && /Полёт/.test(c.ability)) price--;
  if (conclave(c) && hasObject(g,'С-033')) price--;
  if (conclave(c) && round<(g.conclaveUntil??0))price-=2;
  if (sins.has(c.id) && hasObject(g,'З-044')) price--;
  if (sins.has(c.id)&&sinTier(g)>=5&&!g.firstSinPlayed)price--;
  if(g.ruzdonDiscount?.slots.includes(index))price-=2;
  if (!g.cavalryPlayed && gold && namedCavalry.has(c.id) && hasObject(g,'З-016')) price--;
  if (!g.rebelPlayed && gold && rebels.has(c.id) && hasObject(g,'З-036')) price--;
  if (!g.creaturePlayed && gold && creatures.has(c.id) && (hasObject(g,'З-028')||g.ruler==='П-007')) price--;
  return Math.max(1, price);
}
export function unitPlaced(g, c, u) {
  if(sins.has(c.id))g.firstSinPlayed=true;
  const race = raceOf(c.id);
  if ((race === 'fish' && !g.fishPlayed && hasObject(g,'З-026')) ||
      (royalRedania.has(c.id) && !g.royalPlayed && hasObject(g,'З-035'))) {
    u.hp++;
    u.maxHp++;
  }
  if (g.rebelRally && rebels.has(c.id)) u.used=false;
  if (nilfgaard.has(c.id) && !g.nilfgaardPlayed && hasObject(g,'З-046')) u.used = false;
  if (nilfgaard.has(c.id)) g.nilfgaardPlayed = true;
  if (royalRedania.has(c.id)) g.royalPlayed = true;
  if (race === 'fish') g.fishPlayed = true;
  if (/Полёт/.test(c.ability)) g.flyingPlayed = true;
  if (namedCavalry.has(c.id)) g.cavalryPlayed=true;
  if (rebels.has(c.id)) g.rebelPlayed=true;
  if (creatures.has(c.id) && c.id.startsWith('Ю-')) g.creaturePlayed=true;
  if (c.id.startsWith('Ю-')) {g.goldUnitPlayed=true;if(c.rarity===0)g.ordinaryGoldPlayed=true;}
}
export function vote(g) {
  g.votes = Math.min(6, g.votes + 1 + Number(!g.religionPlayed && hasObject(g,'З-047')));
  g.religionPlayed = true;
}

function placementCost(g, c) {
  return Math.max(1, Number(c.stats.split('/')[0]) -
    Number(c.type === 'building' && !g.buildingPlayed && hasObject(g,'З-007')));
}
export function placementChoices(r, p, c, map) {
  const g = p.game;
  if (!permanent(c) || g.played >= 3 || g.influence < placementCost(g,c) ||
      hasObject(g,c.id) || (c.type === 'wonder' && r.players.some(player => hasObject(player.game, c.id))) ||
      (defender(c,map) && defenders(g,map) >= 2)) return [];
  const modes = c.id === 'З-045' ? ['royal','rebel'] : c.id === 'З-058' ? ['front','back'] : [];
  if (c.id==='С-060') { const ids=[...new Set(g.deck.filter(elder))]; modes.push(...(ids.length?ids:[''])); }
  if (c.id === 'З-052') {
    const ids = [...new Set(g.deck.filter(id => map.get(id)?.spell_school))];
    modes.push('', ...ids);
    for (const [i, id] of ids.entries()) for (const other of ids.slice(i+1)) {
      if (map.get(id).spell_school !== map.get(other).spell_school) modes.push(id+','+other);
    }
  }
  return Array.from({length:g.territories}, (_,slot) => slot).flatMap(slot => {
    if (g.buildings[slot]) return [];
    return (modes.length ? modes : [undefined]).map(mode => ({
      kind:'build', slot, mode,
      label:(c.type === 'wonder' ? 'Разместить чудо' : 'Построить')+' на территории '+(slot+1)+
        (mode === undefined ? '' : ' · '+(mode === 'royal' ? 'королевская сторона' : mode === 'rebel' ? 'повстанцы' : mode === 'front' ? 'передний ряд' : mode === 'back' ? 'задний ряд' :
          mode.split(',').filter(Boolean).map(id=>map.get(id).name).join(', ') || 'без поиска')),
    }));
  });
}
export function placeObject(r,p,c,b) {
  const g = p.game;
  g.influence -= placementCost(g,c);
  const [,maxHp,def] = c.stats.split('/').map(Number);
  g.buildings[b.slot] = {id:c.id,hp:maxHp,maxHp,def,side:b.mode,serial:r.nextObjectSerial=(r.nextObjectSerial??0)+1};
  if(c.id==='З-058')g[b.mode].push(null);
  if (c.type === 'building') g.buildingPlayed = true;
  if (c.id === 'З-017') inHand(g,g.deck.pop());
  if (c.id === 'З-025' && p.ruler === 'П-001') g.votes = Math.min(6,g.votes+1);
  if (c.id === 'З-030') for (const u of units(g)) boostedHeal(g,u,2);
  if (c.id==='С-060') {
    if(b.mode) inHand(g,g.deck.splice(g.deck.indexOf(b.mode),1)[0]);
    shuffle(g.deck);
  }
  if (c.id === 'З-052') {
    for (const id of b.mode.split(',').filter(Boolean)) {
      g.deck.splice(g.deck.indexOf(id),1);
      inHand(g,id);
    }
    shuffle(g.deck);
  }
}

function collapseBastion(g,row){
  const unit=g[row].pop();
  if(!unit)return;
  if(!unit.token)discardOwnedUnit(g,unit);
  unitDestroyed(g,unit);
}
export function destroyObject(g, slot, r) {
  const z = g.buildings[slot];
  if (!z) return;
  if (z.id === 'З-012') gain(g,'gold',3);
  if(z.id==='З-058')collapseBastion(g,z.side);
  g.discard.push(z.id);
  g.buildings[slot] = null;
}
export function capture(g, enemy, r, map) {
  const start = g.territories;
  g.territories += enemy.territories;
  for (let slot=0; slot<enemy.territories; slot++) {
    const z = enemy.buildings[slot];
    if(z?.id==='З-058'){
      collapseBastion(enemy,z.side);
      g[z.side].push(null);
    }
    g.buildings[start+slot] = z ?? null;
    enemy.buildings[slot] = null;
    if (z && (objects(g).filter(other => other.id === z.id).length > 1 ||
        (defender(z,map) && defenders(g,map) > 2))) destroyObject(g,start+slot,r);
  }
  enemy.territories = 0;
}

const income = {
  'С-012':{gold:1}, 'С-014':{faith:1}, 'С-015':{mana:1}, 'С-018':{faith:1},
  'С-020':{influence:1}, 'С-029':{mana:1}, 'С-030':{gold:1}, 'С-032':{mana:1},
  'С-034':{mana:1}, 'С-036':{faith:1}, 'С-043':{influence:1}, 'С-044':{gold:2},
  'С-045':{gold:1}, 'С-046':{faith:1}, 'С-047':{faith:1}, 'С-053':{faith:2},
  'С-054':{mana:2}, 'С-055':{gold:2}, 'С-059':{mana:2},
  'З-005':{gold:1}, 'З-013':{faith:1}, 'З-014':{mana:1}, 'З-015':{influence:1},
  'З-021':{gold:1,mana:1}, 'З-038':{gold:1,faith:1}, 'Ч-003':{mana:1}, 'Ч-008':{mana:1},
};
const reset = ['eventPlayed','gearPlayed','buildingPlayed','firstSinPlayed','goldUnitPlayed','ordinaryGoldPlayed','fishPlayed',
  'flyingPlayed','royalPlayed','nilfgaardPlayed','religionPlayed','rebelPlayed','creaturePlayed','thrallPlayed','cavalryPlayed','waterSpellPlayed'];
export function objectStart(r,p,map) {
  const g = p.game, odd = r.round % 2;
  for (const key of reset) delete g[key];
  const totals = {gold:0,faith:0,mana:0,influence:0};
  for (const z of objects(g)) {
    delete z.used;
    const gives = income[z.id] ?? (z.id === 'З-008' ? {[odd ? 'gold' : 'mana']:1} :
      z.id === 'Ч-004' && odd ? {mana:1} : z.id === 'З-037' && g.territories >= 3 ? {gold:2} : {});
    for (const [key,value] of Object.entries(gives)) totals[key] += value;
  }
  for (const [key,value] of Object.entries(totals)) gain(g,key,Math.min(4,value));
  g.startObjects=(g.buildings??[]).flatMap((z,slot)=>z && startObjectIds.has(z.id) &&
    (z.id!=='Ч-004'||!odd) && (z.id!=='С-032'||(z.starts??0)<2) ? [slot] : []);
}
const startObjectIds = new Set(['С-014','С-019','С-032','С-035','С-046','С-056','С-059',
  'З-004','З-010','З-032','З-055','З-057','Ч-001','Ч-004']);
export function resolveStartObject(r,g,slot,map) {
    const z=g.buildings[slot];
    g.startObjects.splice(g.startObjects.indexOf(slot),1);
    const odd=r.round%2;
    const everyone=units(g);
    if (['С-014','С-046'].includes(z.id)) g.hp = Math.min(30,g.hp+1);
    if (z.id === 'С-046' || z.id === 'З-055') for (const u of everyone) boostedHeal(g,u,z.id === 'З-055' ? 2 : 1);
    if (z.id === 'С-019' || z.id === 'С-056') {
      for (const u of everyone.filter(u=>['dryad','ent'].includes(raceOf(u.id)))) {
        boostedHeal(g,u,z.id === 'С-056' ? 2 : 1);
        if (z.id === 'С-056' && (z.starts ?? 0) < 3) { u.maxHp++; u.hp++; }
      }
    }
    if (z.id === 'С-032' && (z.starts ?? 0) < 2) inHand(g,g.deck.pop());
    if (['Ч-001','З-004'].includes(z.id)) {
      const wounded = everyone.filter(u=>u.hp<u.maxHp);
      if (wounded.length) boostedHeal(g,wounded[randomInt(wounded.length)],2);
    }
    if (z.id === 'З-010') z.pendingHeal = everyone.some(u=>u.hp>0);
    if (z.id === 'С-035') for (const u of everyone.filter(u=>creatures.has(u.id))) boostedHeal(g,u,1);
    if (z.id === 'Ч-004' && !odd) for (const u of everyone.filter(u=>raceOf(u.id)==='fish')) boostedHeal(g,u,1);
    if (z.id === 'З-057') heal(z,2);
    if (z.id === 'С-059') {
      const roll = randomInt(1,7);
      r.log.push('Аномалия Махакама · D6: '+roll);
      if (roll===1) for (const u of everyone) u.hp-=2;
      if (roll===2) g.mana=Math.max(0,g.mana-3);
      if (roll===3) summon(g,map,15,r.round);
      if (roll===4) gain(g,'gold',3);
      if (roll===5) gain(g,'mana',4);
      if (roll===6) {
        const eligible = g.deck.flatMap((id,i)=>/артефакт/i.test(map.get(id)?.stats ?? '') || ['М-016','М-033','М-048'].includes(id) ? [i] : []);
        if (eligible.length === 1) inHand(g,g.deck.splice(eligible[0],1)[0]);
        if (eligible.length > 1) z.pendingArtifact = true;
      }
    }
    z.starts = (z.starts ?? 0)+1;
}

export function objectChoices(g,map) {
  return (g.buildings ?? []).flatMap((z,slot) => {
    if (!z || z.used) return [];
    const action = (mode,label,fields={}) => ({kind:'object',slot,mode,label,...fields});
    if (z.pendingHeal) return ['front','back'].flatMap(row=>g[row].flatMap((u,targetSlot)=>u ?
      [action('heal','Исцелить: '+map.get(u.id).name,{targetRow:row,targetSlot})] : []));
    if (z.pendingArtifact) return [...new Set(g.deck.filter(id=>/артефакт/i.test(map.get(id)?.stats ?? '') ||
      ['М-016','М-033','М-048'].includes(id)))].map(id=>action(id,'Взять: '+map.get(id).name));
    if (z.id==='З-011' && g.gold>=2) return [action('trade','Обменять 2 золота на 1 влияние')];
    if (z.id==='З-031' && g.mana>=2) return [action('trade','Обменять 2 маны на 2 золота')];
    if (z.id==='З-056' && g.mana>=4) return ['front','back'].flatMap(row=>g[row].flatMap((u,targetSlot)=>
      u && elder(u.id) && u.used && u.attacked ? [action('refresh','Обновить действие: '+map.get(u.id).name,{targetRow:row,targetSlot})] : []));
    if (z.id==='З-018' && g.gold>=1) return g.buildings.flatMap((other,targetSlot)=>other &&
      other!==z && map.get(other.id).type==='building' && other.hp<other.maxHp ?
      [action('repair','Восстановить: '+map.get(other.id).name,{targetSlot})] : []);
    if ((['С-048','З-041'].includes(z.id) && g.mana>=3) || (z.id==='Ч-008' && g.mana>=4)) {
      return ['front','back'].flatMap(row=>g[row].flatMap((u,targetSlot)=>u ? [] :
        (z.id==='Ч-008' ? [1,2,3,4] : [10]).map(n=>action(String(n),
          'Призвать: '+map.get('T-'+n).name+' · '+row+' '+(targetSlot+1),{targetRow:row,targetSlot}))));
    }
    return [];
  });
}
export function useObject(r,g,b,map) {
  const z = g.buildings[b.slot];
  if (b.mode==='heal') {
    boostedHeal(g,g[b.targetRow][b.targetSlot],1);
    delete z.pendingHeal;
  } else if (z.pendingArtifact) {
    inHand(g,g.deck.splice(g.deck.indexOf(b.mode),1)[0]);
    delete z.pendingArtifact;
    shuffle(g.deck);
  } else if (b.mode==='trade') {
    if (z.id==='З-011') { g.gold-=2; gain(g,'influence',1); }
    else { g.mana-=2; gain(g,'gold',2); }
  } else if (b.mode==='refresh') {
    g.mana-=4;
    g[b.targetRow][b.targetSlot].used=false;
  } else if (b.mode==='repair') {
    g.gold--;
    heal(g.buildings[b.targetSlot],2);
  } else {
    g.mana-=z.id==='Ч-008'?4:3;
    summon(g,map,Number(b.mode),r.round,b.targetRow,b.targetSlot);
  }
  z.used=true;
}
export function preventDefeat(g,r) {
  if (g.hp > 0) return;
  if(g.aliteliPatronage&&!g.aliteliPatronageUsed){g.aliteliPatronageUsed=true;g.hp=1;return;}
  const slot = g.buildings?.findIndex(z=>z?.id==='З-055') ?? -1;
  if (slot < 0 || g.sanctuaryUsed) return;
  g.sanctuaryUsed = true;
  g.hp = 1;
  destroyObject(g,slot,r);
}

export function unitDestroyed(g,u) {
  if(isMorgulServant(u.id))recordFace(g,'servantsLost');
  if (g.redaniaSide==='rebel' && rebels.has(u.id) && g.redaniaDeathRound!==g.round) {
    gain(g,'influence',2);
    g.redaniaDeathRound=g.round;
  }
  if (hasObject(g,'З-023') && rebels.has(u.id) && g.rebelDeathRound!==g.round) {
    gain(g,'gold',1);
    g.rebelDeathRound=g.round;
  }
  if (hasObject(g,'Ч-006') && creatures.has(u.id) && g.creatureDeathRound!==g.round) {
    gain(g,'gold',2);
    g.creatureDeathRound=g.round;
  }
}

export function syncElderHealth(r) {
  for (const p of r.players) {
    const crypt=objects(p.game).find(z=>z.id==='С-060');
    for (const u of units(p.game).filter(u=>elder(u.id))) {
      if (u.cryptActive && u.cryptActive!==crypt?.serial) {
        u.maxHp-=2;
        u.hp=Math.max(1,u.hp-2);
        delete u.cryptActive;
      }
      if (crypt?.serial && !u.cryptActive) {
        u.cryptActive=crypt.serial;
        u.maxHp+=2;
        if (!(u.cryptSeen??=[]).includes(crypt.serial)) {
          u.cryptSeen.push(crypt.serial);
          u.hp+=2;
        }
      }
    }
  }
}
export function boostedHeal(g,u,n,{fromPatronage=false}={}) {
  if(n>0&&g.aliteliPatronage&&g.hp>=5&&!fromPatronage)n++;
  if (n>0 && u.hp<u.maxHp && hasObject(g,'З-048') && !g.healingUsed) {
    g.healingUsed=true;
    n+=2;
  }
  heal(u,n);
}
export const verdictBonus = (g,n) => n ? n+Number(hasObject(g,'З-029'))+2*Number(activeFace(g,'judge')) : 0;
export const destructionBonus = (g,u) => Number(hasObject(g,'С-047') &&
  ['Р-016','Р-017','Р-018','Р-035','Р-062'].includes(u.id));

export function reduceRulerDamage(g,amount,r,{direct=false,magical=false}={}) {
  if (direct && amount>0 && hasObject(g,'Ч-005') && g.glacierRound!==r.round) {
    g.glacierRound=r.round;
    amount-=2;
  }
  if (direct && hasObject(g,'З-057')) amount-=2;
  if (direct && magical) amount-=barrier(g,'ruler');
  return Math.max(0,amount);
}
export function damageRuler(g,amount,r,traits){
  g.hp=Math.max(0,g.hp-reduceRulerDamage(g,amount,r,traits));
  preventDefeat(g,r);
}



export const isAliteliServant=id=>['Ю-036','Ю-047','Р-009','Р-010','Р-012','Р-013','Р-014','Р-015','Р-030','Р-031','Р-032','Р-033','Р-044','Р-045','Р-046','Р-053','Р-061','Р-073'].includes(id);




export function micentiusKill(g,u,round){
  if(g.micentiusKillRound!==round&&['Р-016','Р-017','Р-018','Р-035'].includes(u.id)&&units(g).some(v=>v.id==='Р-062')){
    g.micentiusKillRound=round;
    gain(g,'faith',2);
  }
}
