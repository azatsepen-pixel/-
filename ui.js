import {canInclude} from './factions.mjs';
import {activeDeckId,deckIssue,limits,listDecks,saveDecks,selectDeck,starterDeck} from './decks.mjs';

const cards=await fetch('cards.json').then(response=>response.json());
const byId=new Map(cards.map(card=>[card.id,card]));
const rulers=cards.filter(card=>card.id.startsWith('П-'));
const $=id=>document.getElementById(id);
const make=(tag,text,cls)=>{const element=document.createElement(tag);if(text)element.textContent=text;if(cls)element.className=cls;return element;};
const image=card=>{const img=make('img');img.src=encodeURIComponent(card.id)+'.webp';img.alt=card.name;img.loading='lazy';return img;};
const children=(target,items)=>$(target).replaceChildren(...items);
const option=(value,text)=>new Option(text,value);
let saved=listDecks(byId), deck=[],ruler='',editing='',dirty=false;
const count=id=>deck.filter(value=>value===id).length;
function price(card){
 const group=card.id[0];
 return group==='П'?'Правитель · вне колоды':group==='Д'?card.stats:
  card.stats.split('/')[0]+' '+({Ю:'золото',Р:'вера',М:'мана',С:'влияние'})[group];
}
function inspect(card){
 const info=make('div');
 const title=make('h2',card.name);title.id='card-title';
 const stats=card.stats.split('/');
 info.append(title,make('p',card.id+' · '+price(card),'card-price'));
 if(stats.length===4)info.append(make('p','АТК '+stats[1]+' · ОЗ '+stats[2]+' · ЗЩТ '+stats[3]));
 if(stats.length===3)info.append(make('p','ОЗ '+stats[1]+' · ЗЩТ '+stats[2]));
 info.append(make('p',card.ability));
 for(const key of ['spell_school','faces','clarification_general_1_1','clarifications_1_1','rules_note']){
  const value=card[key];
  if(typeof value==='string')info.append(make('p',value,'muted'));
 }
 children('large',[image(card),info]);$('detail').showModal();
}
function canAdd(card){
 return canInclude(card,ruler)&&deck.length<40&&count(card.id)<limits[card.rarity]&&
  (card.rarity<4||deck.filter(id=>byId.get(id)?.rarity===card.rarity).length<(card.rarity===4?4:2));
}
function populateDecks(){
 children('saved',[option('','Выбрать сохранённую…'),...saved.map(item=>option(item.id,item.name))]);
 $('saved').value=editing;
}
function load(id){
 const entry=saved.find(item=>item.id===id);
 editing=entry?.id||'';deck=entry?[...entry.deck]:[];ruler=entry?.ruler||'';
 $('deck-name').value=entry?.name||'';$('ruler').value=ruler;dirty=false;
 populateDecks();render();
}
function render(){
 const needle=$('search').value.trim().toLowerCase(), type=$('type').value;
 const available=$('availability').value;
 const matching=cards.filter(card=>(!type||card.id.startsWith(type))&&
  (!available||card.id.startsWith('П-')||canInclude(card,ruler))&&
  [card.name,card.id,card.ability].join(' ').toLowerCase().includes(needle));
 $('results').textContent=matching.length+' из '+cards.length+' карт';
 children('cards',matching.map(card=>{
  const tile=make('article','','tile');
  const view=make('button','','card-art');
  view.setAttribute('aria-label','Сведения о карте '+card.name);
  view.append(image(card));view.onclick=()=>inspect(card);
  const isRuler=card.id.startsWith('П-');
  const add=make('button',isRuler?'Выбрать правителя':card.id.startsWith('Д-')?'Вне колоды':'Добавить · '+count(card.id));
  add.disabled=isRuler?card.id===ruler:!canAdd(card);
  if(card.rarity!=null&&!canInclude(card,ruler))add.title='Карта недоступна выбранному правителю';
  add.onclick=()=>{if(isRuler){ruler=card.id;$('ruler').value=ruler;}else if(canAdd(card))deck.push(card.id);dirty=true;render();};
  tile.append(view,make('h3',card.name),make('span',price(card),'card-price'),add);
  return tile;
 }));
 const issue=deckIssue(deck,ruler,byId);
 $('count').textContent=deck.length+' / 40';$('progress').value=deck.length;
 $('status').textContent=issue||'Колода готова к сохранению';
 $('duplicate').disabled=!editing;$('remove').disabled=!editing;$('starter').disabled=!ruler;
 $('save').disabled=!!issue||!$('deck-name').value.trim();
 children('deck',[...new Set(deck)].map(id=>{
  const card=byId.get(id);
  const line=make('div','','line');
  const label=make('span',(card?.name||id)+' ×'+count(id)+(canInclude(card,ruler)?'':' · недоступна'));
  if(card){label.onclick=()=>inspect(card);label.style.cursor='pointer';}
  const remove=make('button','−');remove.setAttribute('aria-label','Убрать '+(card?.name||id));
  remove.onclick=()=>{deck.splice(deck.indexOf(id),1);dirty=true;render();};
  line.append(label,remove);return line;
 }));
}
function mayLeave(){return !dirty||confirm('Открыть другую колоду без сохранения текущих изменений?');}
children('ruler',[option('','Выберите правителя'),...rulers.map(card=>option(card.id,card.name))]);
$('saved').onchange=()=>{if(mayLeave()){load($('saved').value);if(editing)selectDeck(editing);}else $('saved').value=editing;};
$('new').onclick=()=>{if(mayLeave()){load('');$('deck-name').focus();}};
$('duplicate').onclick=()=>{editing='';$('deck-name').value=($('deck-name').value+' — копия').slice(0,45);dirty=true;populateDecks();render();};
$('remove').onclick=()=>{
 const entry=saved.find(item=>item.id===editing);
 if(!entry||!confirm('Удалить колоду «'+entry.name+'»?'))return;
 saved=saved.filter(item=>item.id!==entry.id);saveDecks(saved);
 if(activeDeckId()===entry.id)selectDeck(saved[0]?.id||'');
 load(saved[0]?.id||'');
};
$('ruler').onchange=()=>{ruler=$('ruler').value;dirty=true;render();};
$('starter').onclick=()=>{
 if(deck.length&&!confirm('Заменить текущий набор карт готовой колодой?'))return;
 deck=starterDeck(cards,ruler);
 if(!$('deck-name').value.trim())$('deck-name').value=byId.get(ruler).name;
 dirty=true;render();
};
$('save').onclick=()=>{
 const name=$('deck-name').value.trim();if(!name||deckIssue(deck,ruler,byId))return;
 const id=editing||globalThis.crypto?.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2);
 const item={id,name,ruler,deck:[...deck]};
 saved=saved.some(value=>value.id===id)?saved.map(value=>value.id===id?item:value):[...saved,item];
 saveDecks(saved);selectDeck(id);load(id);
 $('status').textContent='Сохранено · '+name;
};
$('deck-name').oninput=()=>{dirty=true;$('save').disabled=!$('deck-name').value.trim()||!!deckIssue(deck,ruler,byId);};
$('search').oninput=render;$('type').onchange=render;$('availability').onchange=render;
const query=new URLSearchParams(location.search);
load(query.has('new')?'':query.get('deck')||activeDeckId()||saved[0]?.id||'');
