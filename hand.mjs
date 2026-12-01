export function takeHandCard(game, index) {
  const [id] = game.hand.splice(index, 1);
  const slots = game.grimoireHandSlots;
  const returned = slots?.includes(index) ?? false;
  if (slots) {
    game.grimoireHandSlots = slots.filter(slot => slot !== index)
      .map(slot => slot > index ? slot - 1 : slot);
  }
  return { id, returned };
}

export function discardHandCard(game, index) {
  const {id, returned} = takeHandCard(game, index);
  (returned ? (game.grimoireSpent ??= []) : game.discard).push(id);
}
