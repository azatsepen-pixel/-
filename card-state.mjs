export function removeHandCard(g,index){
  const tagged=g.returnedSpellHand?.includes(index)??false;
  g.hand.splice(index,1);
  if(g.ruzdonDiscount)g.ruzdonDiscount.slots=g.ruzdonDiscount.slots.filter(i=>i!==index).map(i=>i>index?i-1:i);
  if(g.returnedSpellHand)g.returnedSpellHand=g.returnedSpellHand.filter(i=>i!==index).map(i=>i>index?i-1:i);
  return tagged;
}
export function discardPlayedSpell(g,id,tagged){
  if(tagged)(g.returnedSpellDiscard??=[]).push(g.discard.length);
  g.discard.push(id);
}
export function returnSpell(g,id){
  if(g.hand.length<10){
    (g.returnedSpellHand??=[]).push(g.hand.length);
    g.hand.push(id);
  }else discardPlayedSpell(g,id,true);
}
export function removeDiscardCard(g,index){
  const id=g.discard.splice(index,1)[0];
  for(const key of ['revivedDiscardSlots','returnedSpellDiscard']){
    if(g[key])g[key]=g[key].filter(i=>i!==index).map(i=>i>index?i-1:i);
  }
  return id;
}
export function markUnitOwnership(unit,seat){
  if(!Number.isInteger(seat))return;
  unit.ownerSeat??=seat;
  const owners=unit.equipmentOwners??={};
  for(const id of unit.equipment??[])owners[id]??=seat;
}
function discardOwned(g,id,seat,{revived=false}={}){
  if(Number.isInteger(seat)&&seat!==g.seat){
    (g.foreignDiscards??=[]).push({id,seat,revived});
    return;
  }
  if(revived)(g.revivedDiscardSlots??=[]).push(g.discard.length);
  g.discard.push(id);
}
export function discardOwnedGear(g,unit,id){
  const seat=unit.equipmentOwners?.[id]??unit.borrowed?.owner??unit.ownerSeat??g.seat;
  discardOwned(g,id,seat);
  if(unit.equipmentOwners)delete unit.equipmentOwners[id];
}
export function discardOwnedUnit(g,unit){
  discardOwned(g,unit.id,unit.ownerSeat??unit.borrowed?.owner??g.seat,{revived:!!unit.revivedByMalkarion});
  for(const id of unit.equipment??[])discardOwnedGear(g,unit,id);
}
export function settleForeignDiscards(r){
  for(const {game} of r.players){
    for(const {id,seat,revived} of game.foreignDiscards??[]){
      const owner=r.players[seat]?.game??game;
      if(revived)(owner.revivedDiscardSlots??=[]).push(owner.discard.length);
      owner.discard.push(id);
    }
    delete game.foreignDiscards;
  }
}
