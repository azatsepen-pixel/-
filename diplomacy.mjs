import { randomUUID } from 'node:crypto';

const types = {
  peace: { name: 'Пакт о ненападении', cost: 1, rounds: 2 },
  trade: { name: 'Торговое соглашение', cost: 2, rounds: 3, exchange: ['gold', 'influence'] },
  alliance: { name: 'Военный союз', cost: 3, rounds: 3 },
  magic: { name: 'Магическое соглашение', cost: 2, rounds: 2, exchange: ['mana', 'faith'] }
};

const living = room => room.players.flatMap((player, index) => player.game?.hp > 0 ? [index] : []);
const pairKey = (a, b) => a < b ? `${a}:${b}` : `${b}:${a}`;
const hasPact = (room, a, b) => (room.pacts || []).some(pact =>
  pact.expires > room.round && pairKey(pact.a, pact.b) === pairKey(a, b));

export function endPact(room, index) {
  const [pact] = room.pacts.splice(index, 1);
  for(const player of room.players)for(const unit of [...(player.game.front||[]),...(player.game.back||[])].filter(Boolean))
    unit.blessings=(unit.blessings||[]).filter(mark=>mark.pact!==pact);
  (room.pactCooldown ??= {})[pairKey(pact.a, pact.b)] = room.round + (room.round >= pact.expires ? 1 : 2);
  return pact;
}

export function reconcilePacts(room, newRound = false) {
  if (!room.pacts?.length) return;
  const active = living(room);
  for (let i = room.pacts.length - 1; i >= 0; i--) {
    const pact = room.pacts[i];
    if (room.round >= pact.expires || active.length < 3 ||
        !active.includes(pact.a) || !active.includes(pact.b) ||
        (pact.enemy !== undefined && !active.includes(pact.enemy))) {
      endPact(room, i);
      continue;
    }
    const exchange = types[pact.type]?.exchange;
    if (!newRound || !exchange || room.round <= pact.signed) continue;
    const [give, receive] = exchange;
    const a = room.players[pact.a].game;
    const b = room.players[pact.b].game;
    if (a[give] > 0 && b[receive] > 0 && a[receive] < 10 && b[give] < 10) {
      a[give]--; b[give]++; b[receive]--; a[receive]++;
    }
  }
}

export function diplomacyOptions(room, player) {
  if (room.phase !== 'battle') return [];
  const active = living(room);
  const a = room.players.indexOf(player);
  if (active.length < 3 || !active.includes(a)) return [];
  const choices = (room.pactOffers || []).filter(offer => offer.b === a && offer.a === room.turn)
    .flatMap(offer => [
      { kind: 'accept', id: offer.id, label: 'Принять: ' + offer.label },
      { kind: 'decline', id: offer.id, label: 'Отклонить: ' + offer.label }
    ]);
  if (room.turn !== a) return choices;
  for (const b of active) {
    if (b === a || hasPact(room, a, b) ||
        room.round < (room.pactCooldown?.[pairKey(a, b)] || 0) ||
        room.pactOffers?.some(offer => offer.a === a && offer.b === b)) continue;
    for (const [type, {name, cost, exchange}] of Object.entries(types)) {
      if (room.players[a].game.influence < cost || room.players[b].game.influence < cost) continue;
      const target = room.players[b].name;
      const label = `${name} с ${target} (${cost} влияния с каждого)`;
      if (type === 'alliance') {
        for (const enemy of active) {
          if (enemy === a || enemy === b || hasPact(room, a, enemy) ||
              hasPact(room, b, enemy)) continue;
          choices.push({kind: 'offer', type, b, enemy, label: label + ' против ' + room.players[enemy].name});
        }
      } else if (exchange) {
        const resource = type === 'trade' ? 'золото' : 'ману';
        choices.push({kind: 'offer', type, b, label: label + ' · вы отдаёте ' + resource});
        choices.push({kind: 'offer', type, b, reverse: true, label: label + ' · партнёр отдаёт ' + resource});
      } else {
        choices.push({kind: 'offer', type, b, label});
      }
    }
  }
  return choices;
}

export function diplomacyAction(room, player, body) {
  const choice = diplomacyOptions(room, player).find(option =>
    ['kind', 'id', 'type', 'b', 'enemy', 'reverse'].every(key => option[key] === body[key]));
  if (!choice) throw Error('Действие с договором недоступно');
  const offers = room.pactOffers ??= [];
  if (choice.kind === 'offer') {
    offers.push({...choice, a: room.turn, id: randomUUID()});
    return;
  }
  const index = offers.findIndex(offer => offer.id === choice.id);
  if (choice.kind === 'decline') {
    offers.splice(index, 1);
    return;
  }
  const { a, b, type, enemy, reverse } = offers[index];
  const { cost, rounds, name } = types[type];
  const active = living(room);
  if (!active.includes(a) || !active.includes(b) || hasPact(room, a, b) ||
      room.players[a].game.influence < cost ||
      room.players[b].game.influence < cost ||
      (enemy !== undefined && (!active.includes(enemy) || hasPact(room, a, enemy) ||
        hasPact(room, b, enemy)))) throw Error('Условия договора изменились');
  room.players[a].game.influence -= cost;
  room.players[b].game.influence -= cost;
  (room.pacts ??= []).push({
    a: reverse ? b : a, b: reverse ? a : b, type, enemy,
    signed: room.round, expires: room.round + rounds + 1
  });
  offers.splice(index, 1);
  room.log.push(`${name}: ${room.players[a].name} и ${room.players[b].name}`);
}

export function allianceBonus(room, attacker, defender) {
  return (room.pacts || []).some(pact => pact.type === 'alliance' &&
    pact.expires > room.round && pact.enemy === defender &&
    (pact.a === attacker || pact.b === attacker)) ? 1 : 0;
}
