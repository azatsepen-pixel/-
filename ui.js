import {raceName} from './identity.mjs';
import {activeDeckId,listDecks,saveDecks,selectDeck} from './decks.mjs';
function price(c){if(!c)return '';const k=c.id[0];if(k==='П')return 'Правитель · вне колоды';if(k==='Д')return c.stats;return 'Цена: '+c.stats.split('/')[0]+' '+({Ю:'золото',Р:'вера',М:'мана',С:'влияние',З:'влияние',Ч:'влияние'}[k]);}
const cards=await fetch('cards.json').then(r=>r.json());const byId=new Map(cards.map(c=>[c.id,c]));const $=id=>document.getElementById(id);let deck=[],ruler='';try{({deck=[],ruler=''}=JSON.parse(localStorage.getItem('kk-draft')||'{}'))}catch{};const limits=[4,3,2,1,1,1];const art=id=>encodeURIComponent(id)+(id==='З-058'||byId.get(id)?.neutral?'.jpg':'.webp');const count=id=>deck.filter(x=>x===id).length;function allowed(c){return c.rarity!=null&&deck.length<40&&count(c.id)<(c.type==='wonder'?1:limits[c.rarity])&&(![4,5].includes(c.rarity)||deck.filter(x=>byId.get(x).rarity===c.rarity).length<(c.rarity===4?4:2))}function el(tag,text){let e=document.createElement(tag);if(text)e.textContent=text;return e}function img(id){let e=el('img');e.src=art(id);e.alt=byId.get(id)?.name||id;e.loading='lazy';return e}
function cardCounter(card){
 const group=el('div');
 group.className='copy-counter';
 group.dataset.cardId=card.id;
 group.setAttribute('role','group');
 group.setAttribute('aria-label','Копии карты «'+card.name+'» в колоде');
 const copies=count(card.id);
 const minus=el('button','−'),plus=el('button','+'),total=el('output',String(copies));
 minus.type=plus.type='button';
 minus.dataset.delta='minus';plus.dataset.delta='plus';
 minus.setAttribute('aria-label','Убрать карту «'+card.name+'»');
 plus.setAttribute('aria-label','Добавить карту «'+card.name+'»');
 minus.disabled=copies===0;
 plus.disabled=!allowed(card);
 group.onclick=event=>event.stopPropagation();
 function change(event,delta){
  event.stopPropagation();
  if(delta===1){
   if(!allowed(card))return;
   deck.push(card.id);
  }else{
   const index=deck.lastIndexOf(card.id);
   if(index<0)return;
   deck.splice(index,1);
  }
  const focused=document.activeElement===event.currentTarget;
  render();
  if(focused){
   const replacement=document.querySelector('[data-card-id="'+card.id+'"]');
   const same=replacement.querySelector('[data-delta="'+event.currentTarget.dataset.delta+'"]');
   (same.disabled?replacement.querySelector('button:not(:disabled)'):same)?.focus({preventScroll:true});
  }
 }
 minus.onclick=event=>change(event,-1);
 plus.onclick=event=>change(event,1);
 group.append(minus,total,plus);
 return group;
}
function render(){let q=$('search').value.toLowerCase(),t=$('type').value;let list=cards.filter(c=>(!t||(t==='building'||t==='wonder'?c.type===t:c.id.startsWith(t)&&!['building','wonder'].includes(c.type)))&&[c.name,c.ability,c.id,raceName(c.id)].join(' ').toLowerCase().includes(q));$('results').textContent=`Найдено: ${list.length} из ${cards.length}`;$('cards').replaceChildren(...list.map(c=>{let tile=el('div');tile.className='tile';let image=img(c.id);tile.onclick=e=>{if(e.target.tagName==='BUTTON')return;openCard()};const openCard=()=>{const race=raceName(c.id);$('large').replaceChildren(img(c.id),el('p',price(c)),...(race?[el('p','Раса · '+race)]:[]),el('p',c.ability));$('detail').showModal()};tile.append(image,el('p',price(c)));
if(c.id.startsWith('П')){
 const choose=el('button','Выбрать правителя');
 choose.disabled=ruler===c.id;
 choose.onclick=()=>{ruler=c.id;render();};
 tile.append(choose);
}else if(c.id.startsWith('Д')){
 tile.append(el('span','Вне колоды'));
}else{
 tile.append(cardCounter(c));
}
return tile}));$('ruler').replaceChildren(...(ruler?[img(ruler),el('p',byId.get(ruler).name)]:[el('p','Правитель не выбран')]));$('count').textContent=`${deck.length} / 40`;$('progress').value=deck.length;$('status').textContent=deck.length===40&&ruler?'Черновик собран':'Выберите правителя и заполните колоду';$('save').disabled=deck.length!==40||!ruler;$('deck').replaceChildren(...[...new Set(deck)].map(id=>{let line=el('div');line.className='line';let b=el('button','−');b.onclick=()=>{deck.splice(deck.indexOf(id),1);render()};line.append(el('span',`${byId.get(id).name} ×${count(id)} · ${price(byId.get(id))}`),b);return line}))}$('search').oninput=render;$('type').onchange=render;$('clear').onclick=()=>{deck=[];ruler='';render()};
let editing = '';
function savedDecks() {
 const select = $('saved-decks');
 select.replaceChildren(new Option('Мои колоды',''),...listDecks(byId).map(item=>new Option(item.name,item.id)));
 select.value = editing;
}
function loadDeck(id) {
 const item = listDecks(byId).find(saved=>saved.id===id);
 if(!item)return;
 editing=item.id;deck=[...item.deck];ruler=item.ruler;
 $('deck-name').value=item.name;
 savedDecks();render();
}
$('saved-decks').onchange=()=>loadDeck($('saved-decks').value);
$('new-deck').onclick=()=>{
 editing='';deck=[];ruler='';$('deck-name').value='';
 savedDecks();render();
};
$('save').onclick=()=>{
 const library=listDecks(byId);
 const name=$('deck-name').value.trim()||byId.get(ruler).name;
 const item={id:editing||Array.from(crypto.getRandomValues(new Uint8Array(16)),byte=>byte.toString(16).padStart(2,'0')).join(''),name,deck:[...deck],ruler};
 saveDecks([...library.filter(saved=>saved.id!==item.id),item]);
 localStorage.setItem('kk-draft',JSON.stringify({deck,ruler}));
 editing=item.id;selectDeck(item.id);$('deck-name').value=name;
 savedDecks();$('status').textContent='Колода сохранена';
};
savedDecks();
if(listDecks(byId).some(item=>item.id===activeDeckId()))loadDeck(activeDeckId());
else render();

