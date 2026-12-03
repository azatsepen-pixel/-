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

export const starterPlans={
 'П-001':[['Паладины Совета','Милосердие|Страж|Паладин|Благословение',27],['Вера и реликвии','Молитва|Исцеление|Разрушение|Реликвия',23]],
 'П-002':[['Семь Грехов','Семь Грехов|Предвидение|Золото',25],['Союз рас','Единство|Объединение|Симбиоз',29]],
 'П-003':[['Королевская гвардия','Рейнард|Королевск|Страж|Верность|Редания',27,'royal'],['Восстание Рулена','Рулен|Восстание|Мятеж|Повстан',25,'rebel']],
 'П-004':[['Имперские легионы','Нильфгаард|Командование|Экспансия|Строй',29],['Имперские рубежи','Нильфгаард|Защитник|территори|Покои',24]],
 'П-005':[['Прилив','Прилив|Горение|Дальний бой|Прямой урон',27],['Отлив','Отлив|Страж|Милосердие|Замороз|Исцеление',22]],
 'П-006':[['Дриады Брокилона','Дриад|Симбиоз|Дальний бой|Яд',27],['Вековые энты','Энт|Разрастание|Регенерация|Роща',28]],
 'П-007':[['Стая Аурегона','Стая|Чудище|Пожирание|Стремительность',29],['Дикие земли','Чудище|Неподконтрольность|призыв|Логово',25]],
 'П-008':[['Служители Моргула','Моргул|Приговор|Проповедь|Вероломство',27],['Печати и лики','Моргул|Писание|Нисхождение|Лик|Печать',23]],
 'П-009':[['Милость Алители','Алители|Милосердие|Очищение|Исцеление',26],['Кара Алители','Алители|Разрушение|Кара|Мицентриус',25]]
};
const sins=['Ю-061','Ю-049','Ю-050','Ю-051','Ю-052','Ю-053','М-058'];
export function starterDeck(cards,ruler,variant=0){
 const plans=starterPlans[ruler];
 if(!plans)return [];
 const [,theme,unitTarget]=plans[variant]||plans[0];
 const thematic=new RegExp(theme,'i');
 const unit=card=>/^\d+\/\d+\/\d+\/\d+$/.test(card.stats);
 const score=card=>Number(thematic.test(card.name+' '+card.ability))*8-
   Number(card.stats.split('/')[0]||5)*.55-card.rarity*.45;
 const legal=cards.filter(card=>canInclude(card,ruler)).sort((a,b)=>score(b)-score(a));
 const deck=[],copies=new Map(),rare=Array(6).fill(0);
 const byId=new Map(legal.map(card=>[card.id,card]));
 function add(card){
  if(!card||deck.length>=40)return false;
  const count=copies.get(card.id)||0;
  if(count>=(card.type==='wonder'?1:limits[card.rarity])||card.rarity===4&&rare[4]>=4||card.rarity===5&&rare[5]>=2)return false;
  deck.push(card.id);copies.set(card.id,count+1);rare[card.rarity]++;
  return true;
 }
 if(ruler==='П-002'&&variant===0)for(const id of sins)add(byId.get(id));
 function fill(pool,target){
  for(let round=0;round<4;round++)for(const card of pool){
   if(deck.length>=target)return;
   if((copies.get(card.id)||0)<=round)add(card);
  }
 }
 fill(legal.filter(unit),unitTarget);
 fill(legal.filter(card=>!unit(card)),40);
 fill(legal,40);
 return deck;
}
