// Explicit known races; unknown identities are not counted as distinct races.
const groups={human:[1,2,4,5,6,7,8,9,19,21,24,25,26,27,28,29,37,38],elf:[3,39,63],fish:[10,11,30,31,41],dryad:[12,13,32],goblin:[17],orc:[18,22],dwarf:[20],red_dwarf:[23],ent:[42]};
const races=new Map(Object.entries(groups).flatMap(([race,ids])=>ids.map(n=>['Ю-'+String(n).padStart(3,'0'),race])));
export const raceOf=id=>races.get(id);
export const conclave=new Set(['М-049','М-050','М-051','М-057']);
export const elderBlood=new Set(['Ю-063','М-057']);
const cryptHistory=new WeakMap();
export function updateCryptBonuses(room){
 for(const {game} of room.players){
  const crypt=game.buildings?.find(building=>building?.id==='С-060');
  for(const unit of [...game.front,...game.back].filter(Boolean)){
   const active=elderBlood.has(unit.id)&&crypt;
   if(active&&unit.crypt!==crypt){
    const previous=unit.crypt;
    const history=cryptHistory.get(crypt)||new WeakSet();
    if(!previous)unit.maxHp+=3;
    if(!history.has(unit)){unit.hp=Math.min(unit.maxHp,unit.hp+3);history.add(unit);cryptHistory.set(crypt,history);}
    Object.defineProperty(unit,'crypt',{value:crypt,writable:true,configurable:true});
   }else if(!active&&unit.crypt){
    unit.maxHp-=3;
    unit.hp=Math.max(1,unit.hp-3);
    delete unit.crypt;
   }
  }
 }
}
export const monsters=new Set(['Ю-014','Ю-015','Ю-016','Ю-033','Ю-034','Ю-043','Ю-044','Ю-045','Ю-056','Ю-059','Ю-060']);
export const isSeaUnit=id=>/^Ю-(010|011|030|031|041)$/.test(id);
export const isBrokilonUnit=id=>/^Ю-(012|013|032|042)$/.test(id);
export const isMonster=id=>monsters.has(id)||/^T-(1[4-9]|20|21|22)$/.test(id);
export const morgulFaces={
 conqueror:['Завоеватель','kills',3],judge:['Судья','verdicts',3],sage:['Мудрец','cards',5],
 ruler:['Властитель','conversions',2],unyielding:['Несокрушимый','hpLost',10],punisher:['Каратель','servantsLost',3]
};
export const morgulServant=id=>/^(Р-(00[1-4]|02[1-6]|03[7-9]|04[0-2])|Ю-035|Ю-046)$/.test(id);
export const sins=new Set(['Ю-049','Ю-050','Ю-051','Ю-052','Ю-053','Ю-061','М-058']);
export const nilfgaard=new Set(['Ю-004','Ю-005','Ю-024','Ю-025','Ю-038','Ю-055','М-003']);
export const aliteli=new Set(['Р-007','Р-008','Р-027','Р-028','Р-043','Р-044','Р-045','Р-046','Р-061']);
export function sinCount(game){
 const army=[...game.front,...game.back].filter(unit=>unit&&unit.hp>0);
 if(!army.some(unit=>unit.id==='Ю-061'&&unit.judgeBy===undefined))return 0;
 return new Set(army.filter(unit=>sins.has(unit.id)).map(unit=>unit.id)).size;
}
export function hasLoyalty(game,unit,card){
 return unit.resurrected===true&&[...game.front,...game.back].some(ally=>ally?.id==='Ю-062'&&ally.hp>0)||/Верность/.test(card.ability)||(unit.blessings||[]).some(mark=>mark.loyalty)||
  (sins.has(unit.id)&&sinCount(game)>=6)||
  (game.ruler==='П-002'&&raceCount(game)>=7)||
  (game.descent&&/^Р-(00[1-4]|02[1-6]|03[7-9]|04[0-2])$/.test(unit.id));
}
export function raceCount(game){
 return new Set([...game.front,...game.back].filter(unit=>unit&&unit.hp>0)
  .map(unit=>raceOf(unit.id)).filter(Boolean)).size;
}
export const protectedPair=(r,a,b)=>a!==b&&(r.pacts||[]).some(z=>z.expires>r.round&&((z.a===a&&z.b===b)||(z.a===b&&z.b===a)));
