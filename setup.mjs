import {randomInt} from 'node:crypto';
export function shuffle(a){for(let i=a.length-1;i>0;i--){let j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}return a}
export const validPlayerCount = count => Number.isInteger(count) && count >= 2 && count <= 5;
export function prepare(decks){if(!validPlayerCount(decks.length)||decks.some(d=>d.length!==40))throw Error('Требуется 2–5 колод по 40 карт');return decks.map((d,i)=>{let deck=shuffle([...d]),bonus=decks.length===2&&i===1;return {deck,hand:deck.splice(0,bonus?7:6),gold:bonus?4:2,faith:2,mana:2,influence:2,attempts:3,ready:false}})}
export function replace(p,i){if(p.ready||p.attempts<=0||!Number.isInteger(i)||i<0||i>=p.hand.length)throw Error('Недопустимая замена');p.deck.push(p.hand[i]);shuffle(p.deck);p.hand[i]=p.deck.pop();if(--p.attempts===0)p.ready=true}
export function confirm(p){p.ready=true;p.attempts=0}
export function canStart(players){return players.every(p=>p.ready)}
