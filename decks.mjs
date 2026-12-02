import {canInclude} from './factions.mjs';

export const limits=[4,3,2,1,1,1];
const storageKey='kk-decks-v1';
const activeKey='kk-active-deck';
export function deckIssue(deck,ruler,byId){
 if(!ruler||!ruler.startsWith('П-')||!byId.has(ruler))return 'Выберите правителя';
 if(deck.length!==40)return 'В колоде должно быть ровно 40 карт';
 const counts=new Map(), rare=[0,0,0,0,0,0];
 for(const id of deck){
  const card=byId.get(id);
  if(!canInclude(card,ruler))return 'Недоступная карта · '+(card?.name||id);
  const count=(counts.get(id)||0)+1;
  counts.set(id,count);rare[card.rarity]++;
  if(count>limits[card.rarity])return 'Превышен лимит копий · '+card.name;
 }
 if(rare[4]>4||rare[5]>2)return 'Превышен лимит редкости';
 return '';
}
export function listDecks(byId){
 try{
  const saved=JSON.parse(localStorage.getItem(storageKey)||'[]');
  const entries=Array.isArray(saved)?saved.filter(item=>item&&typeof item.id==='string'&&typeof item.name==='string'&&Array.isArray(item.deck)):[];
  const legacy=JSON.parse(localStorage.getItem('kk-draft')||'null');
  if(!entries.length&&Array.isArray(legacy?.deck)&&!deckIssue(legacy.deck,legacy.ruler,byId))
   entries.push({...legacy,id:'legacy',name:'Моя первая колода'});
  return entries;
 }catch{return [];}
}
export const activeDeckId=()=>localStorage.getItem(activeKey)||'';
export const selectDeck=id=>localStorage.setItem(activeKey,id);
export function saveDecks(decks){localStorage.setItem(storageKey,JSON.stringify(decks));}
export function starterDeck(cards,ruler){
 const unit=card=>/^\d+\/\d+\/\d+\/\d+$/.test(card.stats);
 const legal=cards.filter(card=>canInclude(card,ruler)).sort((a,b)=>a.rarity-b.rarity||
  Number(a.stats.split('/')[0])-Number(b.stats.split('/')[0]));
 const deck=[],counts=new Map(),rare=[0,0,0,0,0,0];
 function fill(pool,target){
  for(let depth=0;depth<4;depth++)for(const card of pool){
   if(deck.length>=target)return;
   const count=counts.get(card.id)||0;
   if(count!==depth||count>=limits[card.rarity]||(card.rarity===4&&rare[4]>=4)||(card.rarity===5&&rare[5]>=2))continue;
   deck.push(card.id);counts.set(card.id,count+1);rare[card.rarity]++;
  }
 }
 fill(legal.filter(unit),26);fill(legal.filter(card=>!unit(card)),40);fill(legal,40);
 return deck;
}
