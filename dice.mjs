import {randomInt} from 'node:crypto';

export function rollD6(room, source, outcomes = []) {
  const value = randomInt(1,7);
  const previous = room.diceResults ?? [];
  const sequence = (previous.at(-1)?.sequence ?? 0)+1;
  room.diceResults = [...previous.slice(-5),{sequence,source,value,card:outcomes[value-1]}];
  room.log.push(source+' · D6: '+value);
  return value;
}
