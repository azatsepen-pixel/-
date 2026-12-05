import {raceName} from './identity.mjs';
import {activeDeckId,listDecks,selectDeck,starterDeck,starterPlans} from './decks.mjs';
const $ = id => document.getElementById(id);
const resources = {gold:'Золото', mana:'Мана', faith:'Вера', influence:'Влияние'};
const phaseNames = {lobby:'Ожидание игроков',mulligan:'Стартовая замена',income:'Выбор дохода',startEffects:'Начало хода',endEffects:'Конец хода',reaction:'Реакция',eventDecision:'Решение по событию',survival:'Спасение',sacrifice:'Самопожертвование',battle:'Основная фаза',finished:'Партия завершена'};
const cards = await fetch('cards.json').then(response => response.json());
const byId = new Map(cards.map(card => [card.id,card]));
let session = JSON.parse(sessionStorage.getItem('kk-session') || 'null');
const resourceIcons = {gold:'🪙',mana:'✦',faith:'☀',influence:'♛'};
let state, snapshot, leaving = false, busy = false, selected = null, attacker = null;
let pendingAction, observedOpponent;
const pressedPointers = new Set();
document.addEventListener('pointerdown',event => {
  if(event.target.closest('button')) pressedPointers.add(event.pointerId);
},true);
for(const type of ['pointerup','pointercancel']) {
  document.addEventListener(type,event => pressedPointers.delete(event.pointerId),true);
}
window.addEventListener('blur',() => pressedPointers.clear());

function add(parent, tag, text = '', className = '') {
  const element = document.createElement(tag);
  element.textContent = text;
  element.className = className;
  parent.append(element);
  return element;
}
function button(parent, text, action, className = '') {
  const element = add(parent,'button',text,className);
  element.type = 'button';
  if(action) element.onclick = action;
  return element;
}
function art(parent, id) {
  const card = byId.get(id);
  const illustratedToken=card?.token || id==='T-20';
  const img = add(parent,'img');
  img.src = encodeURIComponent(id) + (illustratedToken || card?.neutral || id==='З-058' ? '.jpg' : '.webp');
  img.alt = card?.name || id;
  img.draggable = false;
}
function rulerName(player) {
  return ({royal:'Рейнард III',rebel:'Рулен II'})[player.redaniaSide] || byId.get(player.ruler)?.name || 'Правитель';
}
function readDraft() {
  try { return JSON.parse(localStorage.getItem('kk-draft') || '{}') ?? {}; }
  catch { return {}; }
}
const rulers = cards.filter(card => card.id.startsWith('П-'));
function draftForGame() {
  const id = activeDeckId();
  if(id.startsWith('starter:')) {
    const [ruler,variantText] = id.slice(8).split(':');
    const variant=Number(variantText||0);
    const plan=starterPlans[ruler]?.[variant];
    if(plan) return {ruler,name:plan[0],deck:starterDeck(cards,ruler,variant),redaniaSide:plan[3]};
  }
  return listDecks(byId).find(deck => deck.id === id) || readDraft();
}
function populateMenu() {
  const id = activeDeckId();
  add($('my-decks'),'option','Выберите сохранённую').value = '';
  for(const deck of listDecks(byId)) add($('my-decks'),'option',deck.name).value = deck.id;
  add($('starter-decks'),'option','Выберите готовую').value = '';
  for(const ruler of rulers){
    const group=add($('starter-decks'),'optgroup');group.label=ruler.name;
    starterPlans[ruler.id].forEach(([name],i)=>{add(group,'option',name).value=ruler.id+':'+i;});
  }
  if(id.startsWith('starter:')) $('starter-decks').value = id.slice(8)+(id.split(':').length===2?':0':'');
  else if(id) $('my-decks').value = id;
  updateDeckStatus();
}
function updateDeckStatus() {
  const draft = draftForGame();
  $('deck-status').textContent = draft.deck?.length === 40
    ? 'Выбрана: '+(draft.name || byId.get(draft.ruler)?.name || 'сохранённая колода')+' · 40 карт'
    : 'Выберите готовую колоду или сохраните свою в редакторе';
  $('menu-redania-choice').hidden = draft.ruler !== 'П-003'||!!draft.redaniaSide;
}
function startBotGame(mode,capacity) {
  const draft = draftForGame();
  act('createBots',{name:$('name').value.trim() || 'Вы',capacity,mode,
    ruler:draft.ruler,deck:draft.deck,redaniaSide:draft.redaniaSide||$('menu-redania').value});
}
function dialog(title) {
  const body = $('dialog-body');
  body.replaceChildren();
  add(body,'h2',title);
  if(!$('inspect').open) $('inspect').showModal();
  return body;
}
function bindPreview(element, preview) {
  element.classList.add('hold-preview');
  let timeout, origin, held = false;
  function stop() {
    clearTimeout(timeout);
    origin = null;
  }
  element.addEventListener('pointerdown',event => {
    if(event.button !== 0 || !event.isPrimary) return;
    held = false;
    origin = [event.clientX,event.clientY];
    timeout = setTimeout(() => { stop(); held = true; preview(); },420);
  });
  element.addEventListener('pointermove',event => {
    if(origin && Math.hypot(event.clientX-origin[0],event.clientY-origin[1]) > 9) stop();
  });
  for(const type of ['pointerup','pointercancel','pointerleave']) element.addEventListener(type,stop);
  element.addEventListener('click',event => {
    if(held && event.detail) { event.preventDefault(); event.stopImmediatePropagation(); held = false; }
  },true);
  element.addEventListener('contextmenu',event => event.preventDefault());
  element.addEventListener('keydown',event => {
    if(event.key === ' ' && !event.repeat) { event.preventDefault(); preview(); }
  });
}
function preview(id, unit, player) {
  const card = byId.get(id);
  if(!card) return;
  const body = dialog(player ? rulerName(player) : card.name);
  const grid = add(body,'div','','preview');
  art(grid,id);
  const detail = add(grid,'article');
  const race = raceName(id);
  if(race) add(detail,'p','Раса · '+race);
  add(detail,'h3','Активные и пассивные способности');
  add(detail,'p',card.ability || 'Без способностей');
  if(player) {
    add(detail,'p','ОЗ '+player.hp+'/30 · Защита '+player.rulerDefense);
    if(player.morgulFace) add(detail,'p','Лик: '+player.morgulFace);
  }
  else if(unit) {
    add(detail,'p',[(unit.atk === undefined ? '' : 'АТК '+unit.atk),'ОЗ '+unit.hp+'/'+(unit.maxHp ?? unit.hp),'Защита '+unit.def].filter(Boolean).join(' · '));
    if(unit.used) add(detail,'p','Действие потрачено');
    if(unit.atk !== undefined) showUnitEffects(grid,unit);
  } else if(card.type==='building'||card.type==='wonder') {
    const [cost,hp,def]=card.stats.split('/');
    add(detail,'p',`Цена ${cost} влияния · ОЗ ${hp} · Защита ${def}`);
  } else add(detail,'p',card.stats);

}

function showUnitEffects(parent,unit) {
  const good=(unit.passiveBonuses||[]).map(({source,atk,def,effect})=>[source,atk&&'+'+atk+' АТК',def&&'+'+def+' ЗЩТ',effect].filter(Boolean).join(' · '));
  const bad=[];
  for(const [key,label] of Object.entries({
    frozen:'Заморозка · атака и активные способности недоступны до конца своего хода',prison:'Кристаллическая темница',suppressed:'Подавление',
    immobilized:'Обездвиживание',hypnosis:'Гипноз',disease:'Болезнь · −1 АТК',
    puppet:'Кукла',morgulJudged:'Лик Судьи'
  })) if(unit[key]) bad.push(label);
  if(unit.poison) bad.push('Яд · '+unit.poison);
  if(unit.burn) bad.push('Горение · '+unit.burn);
  if(unit.seal) bad.push(unit.seal.mode === 'silence' ? 'Печать · безмолвие' : 'Печать');
  if(unit.judgeBy !== undefined) bad.push('Судья · способности подавлены');
  if(unit.growth) good.push('Разрастание ×'+unit.growth);
  if(unit.rage) good.push('Ярость ×'+unit.rage);
  if(unit.micBlessed) good.push('Благословение Мицентриуса');
  if(unit.onslaught) good.push('Натиск сработал');
  const cursed=new Set(['М-035','М-055','М-059','М-062']);
  for(const id of unit.equipment || []) {
    const name=byId.get(id)?.name || id;
    good.push('Снаряжение · '+name);
    if(cursed.has(id)) bad.push('Проклятие · '+name);
  }
  for(const mark of unit.blessings || []) {
    const penalties=[],bonuses=[];
    for(const [key,name] of Object.entries({atk:'АТК',def:'ЗЩТ',hp:'ОЗ',ward:'Оберег',pierce:'Пробитие',revenge:'Возмездие',onslaught:'Натиск'})){
      const amount=mark[key];
      if(typeof amount==='number'&&amount!==0)(amount<0?penalties:bonuses).push((amount>0?'+':'')+amount+' '+name);
    }
    if(mark.haste) bonuses.push('Стремительность');
    if(mark.stubborn) bonuses.push('Упрямство');
    if(mark.loyal) bonuses.push('Верность');
    const name=byId.get(mark.id)?.name;
    const duration=mark.expires ? ' (до раунда '+mark.expires+')' : mark.ownStart ? ' (до начала своего хода)' : '';
    if(penalties.length) bad.push([name,...penalties].filter(Boolean).join(' · ')+duration);
    if(bonuses.length || (!penalties.length && name)) good.push([name,...bonuses].filter(Boolean).join(' · ')+duration);
  }
  const block=add(parent,'section','','effect-block');
  block.setAttribute('aria-label','Текущие эффекты');
  for(const [title,values,style] of [['Положительные эффекты',good,'effect-good'],['Отрицательные эффекты',bad,'effect-bad']]){
    const section=add(block,'div','',style);
    add(section,'h3',title);
    if(!values.length) add(section,'p','Нет');
    else {
      const list=add(section,'ul');
      for(const value of new Set(values)) add(list,'li',value);
    }
  }
}

const searchKey=text=>text.toLocaleLowerCase('ru').replaceAll('ё','е').trim();
const alphabet=new Intl.Collator('ru',{numeric:true});
let encyclopedia;
async function openBook() {
  const body=dialog('Энциклопедия способностей');
  const toolbar=add(body,'div','','book-search');
  const search=add(toolbar,'input');
  search.type='search';
  search.placeholder='Название способности, эффект, карта или номер';
  search.setAttribute('aria-label','Поиск по энциклопедии');
  const results=add(body,'div','','book-results');
  const status=add(toolbar,'small','Загрузка…');
  status.setAttribute('aria-live','polite');
  try {
    encyclopedia = encyclopedia || await fetch('encyclopedia.json').then(response => {
      if(!response.ok) throw Error('Справочник недоступен');
      return response.json();
    });
  } catch {
    status.textContent='Справочник не загрузился. Откройте книгу ещё раз.';
    return;
  }
  if(!body.contains(results))return;
  const passive=[],activeEntries=[],named=[];
  for(const entry of encyclopedia){
    if(/Именная|лик Моргула|Награда за комплект/.test(entry.type+' '+entry.name))named.push(entry);
    else if(/^(Активная|Реакция|Разовый)/.test(entry.type))activeEntries.push(entry);
    else passive.push(entry);
  }
  const index = cards.map(card => ({name:card.name,type:'Карта',ids:[card.id],description:card.ability || 'Без способностей'}));
  const sections=[['Активные способности и реакции',activeEntries],['Пассивные и автоматические способности',passive],['Способности по картам · '+cards.length,index],['Именные способности',named]];
  for(const [,entries] of sections)entries.sort((a,b)=>alphabet.compare(a.name,b.name));
  function render(){
    results.replaceChildren();
    const words=searchKey(search.value).split(/\s+/).filter(Boolean);
    let count=0;
    for(const [title,entries] of sections){
      const matches=entries.filter(entry=>{
        const haystack=searchKey([entry.name,entry.type,entry.description,...entry.ids,...entry.ids.map(id=>byId.get(id)?.name||'')].join(' '));
        return words.every(word=>haystack.includes(word));
      });
      if(!matches.length)continue;
      count+=matches.length;
      const section=add(results,'section');
      add(section,'h3',title);
      for(const entry of matches){
        const row=add(section,'details');
        row.open=words.length>0 && matches.length<=8;
        add(row,'summary',entry.name+(entry.type==='Карта'?' · '+entry.ids[0]:''));
        add(row,'p',entry.description);
        if(entry.type!=='Карта')add(row,'small',entry.type+' · '+entry.ids.join(', '));
      }
    }
    status.textContent=words.length ? (count ? 'Найдено записей: '+count : 'Ничего не найдено') : encyclopedia.length+' справочных записей · '+cards.length+' карты';
  }
  search.oninput=render;
  render();
  search.focus({preventScroll:true});
}
function active() {
  return state.phase === 'battle' && state.turn === state.me;
}
function cardActions(index) {
  const options = state.options || {};
  const effects = [
    ...(options.extra?.[index] || []).map(data => ({action:'extra', data:{...data,index}})),
    ...(options.events?.[index] || []).map(data => ({action:'event', data:{...data,index}}))
  ];
  return {slots:options.plays?.[index] || [],effects};
}
function playAt(index, key) {
  const [,row,slot] = key.split(':');
  selected = null;
  act('play',{index,row,slot:Number(slot)});
}
function selectSlot(index) {
  selected = index;
  attacker = null;
  drawTable();
  markHand();
}
function requiresUse(id) {
  const card = byId.get(id);
  return !!card?.spell_school || id.startsWith('Р-') && !card?.stats.includes('/');
}
function useMenu(title, slots, effects, index, confirmUse = false) {
  const body = dialog(title);
  if(slots.length) button(body,'Выбрать ячейку',() => { $('inspect').close(); selectSlot(index); });
  if(confirmUse && effects.length === 1) {
    const label = effects[0].data.label;
    button(body,/^Бросить/.test(label) ? label : 'Использовать',() => choose(effects[0]));
  } else if(confirmUse && effects.length > 1) {
    button(body,'Использовать',event => {
      event.currentTarget.remove();
      renderChoices(add(body,'div','','choice-list'),effects);
    });
  } else renderChoices(add(body,'div','','choice-list'),effects);
}
function tapHand(id,index) {
  if(state.phase === 'mulligan' && !state.confirmed) { act('replace',{index}); return; }
  if(!active()) return;
  const {slots,effects} = cardActions(index);
  attacker = null;
  if(!slots.length && !effects.length) return;
  if(requiresUse(id) || effects.some(({data}) => /^Бросить/.test(data.label)) || id === 'С-002') { useMenu(byId.get(id).name,slots,effects,index,true); return; }
  if(slots.length && !effects.length) {
    if(slots.length === 1) playAt(index,slots[0]);
    else if(selected === index) { selected = null; drawTable(); markHand(); }
    else selectSlot(index);
    return;
  }
  if(!slots.length && effects.length === 1) { choose(effects[0]); return; }
  useMenu(byId.get(id).name,slots,effects,index);
}
function execute(choice) {
  selected = null;
  attacker = null;
  $('inspect').close();
  act(choice.action,choice.data);
}
function choose(choice) {
  const {orderCards,images,search,...data} = choice.data;
  if(!orderCards || !orderCards.length) {
    execute({action:choice.action,data:orderCards ? {...data,mode:''} : data});
    return;
  }
  const body = dialog(data.label);
  const hint = add(body,'p','','order-hint');
  hint.setAttribute('aria-live','polite');
  const grid = add(body,'div','','card-list');
  const order = [];
  const takesFirst = data.kind === 'legacyFate';
  const cards = orderCards.map((id,index) => {
    const tile = button(grid,'',() => {
      order.push(index);
      update();
    },'order-card');
    art(tile,id);
    add(tile,'span',byId.get(id)?.name || id);
    const position = add(tile,'strong','','order-position');
    return {tile,position};
  });
  const controls = add(body,'div','','order-controls');
  button(controls,'Сбросить выбор',() => { order.length = 0; update(); });
  const save = button(controls,'Подтвердить',() => execute({
    action:choice.action,data:{...data,mode:order.join(',')}
  }));
  function update() {
    const next = order.length;
    const deckPosition = next + Number(!takesFirst);
    hint.textContent = next === cards.length ? 'Порядок выбран' :
      takesFirst && !next ? 'Выберите карту, которую хотите взять в руку.' :
      deckPosition === 1 ? 'Выберите верхнюю карту.' : 'Выберите следующую карту сверху.';
    cards.forEach(({tile,position},index) => {
      const placed = order.indexOf(index);
      tile.disabled = placed >= 0;
      position.textContent = placed < 0 ? '' : takesFirst && placed === 0 ? 'В руку' : String(placed + Number(!takesFirst));
      position.hidden = placed < 0;
    });
    save.disabled = next !== cards.length;
  }
  update();
}
function searchPicker(choices) {
  const body = dialog('Выберите карты');
  const hint = add(body,'p','','order-hint');
  const grid = add(body,'div','','card-list');
  const controls = add(body,'div','','order-controls');
  const selectedCards = [];
  button(controls,'Сбросить выбор',() => { selectedCards.length = 0; drawChoices(); });
  const confirm = button(controls,'Подтвердить',() => choose(matchingChoice));
  let matchingChoice;
  function remaining(cards) {
    const rest = [...cards];
    for(const id of selectedCards) {
      const index = rest.indexOf(id);
      if(index === -1) return;
      rest.splice(index,1);
    }
    return rest;
  }
  function drawChoices() {
    const next = new Set();
    matchingChoice = undefined;
    for(const choice of choices) {
      const rest = remaining(choice.data.search.cards);
      if(rest?.length === 0) matchingChoice = choice;
      for(const id of rest || []) next.add(id);
    }
    hint.textContent = selectedCards.length
      ? 'Выбрано: '+selectedCards.map(id=>byId.get(id)?.name || id).join(', ')
      : 'Нажмите на карты, которые хотите взять.';
    confirm.disabled = !matchingChoice;
    grid.replaceChildren();
    for(const id of next) {
      const tile = button(grid,'',() => { selectedCards.push(id); drawChoices(); },'order-card');
      art(tile,id);
      add(tile,'span',byId.get(id)?.name || id);
    }
  }
  drawChoices();
}
function renderChoices(parent, choices) {
  const searches = new Map();
  for(const choice of choices) {
    const search = choice.data.search;
    if(!search) continue;
    if(!searches.has(search.group)) searches.set(search.group,[]);
    searches.get(search.group).push(choice);
  }
  for(const group of searches.values()) {
    if(!group.some(choice=>choice.data.search.cards.length > 1)) continue;
    const label = searches.size > 1 ? group[0].data.label.split(' · ').slice(0,2).join(' · ') : 'Выбрать карты';
    button(parent,label,() => searchPicker(group));
    choices = choices.filter(choice=>!group.includes(choice));
  }
  const illustrated = choices.filter(({data})=>data.images?.length);
  if(illustrated.length) {
    const grid = add(parent,'div','','card-list action-card-list');
    for(const choice of illustrated) {
      const {data} = choice;
      const tile = button(grid,'',() => choose(choice),'order-card action-card');
      const images = add(tile,'span','','action-card-art');
      for(const id of data.images) art(images,id);
      add(tile,'span',data.label);
    }
  }
  for(const choice of choices) {
    if(!choice.data.images?.length) button(parent,choice.data.label,() => choose(choice));
  }
}
function markHand() {
  [...$('hand').children].forEach((card,i) => card.classList.toggle('chosen',i === selected));
}
function drawHand() {
  const hand = $('hand');
  const scroll = hand.scrollLeft;
  hand.replaceChildren();
  for(const [index,id] of state.hand.entries()) {
    const name = byId.get(id)?.name || id;
    const {slots,effects} = cardActions(index);
    const b = button(hand,'',() => tapHand(id,index),'hand-card');
    b.classList.toggle('unavailable',active() && !slots.length && !effects.length);
    b.setAttribute('aria-label',name+' · Пробел для просмотра');
    art(b,id);
    add(b,'span',name,'card-label');
    bindPreview(b,() => preview(id));
  }
  markHand();
  hand.scrollLeft = scroll;
}

let attackSequence=0, attackQueue=[], animating=false;
function animateAttacks(data, sameRoom){
 if(!sameRoom){
   attackSequence=data.at(-1)?.sequence??0;
   attackQueue=[];
   return;
 }
 for(const entry of data)if(entry.sequence>attackSequence)attackQueue.push(entry);
 attackSequence=Math.max(attackSequence,data.at(-1)?.sequence??0);
 attackQueue=attackQueue.slice(-12);
 if(!animating)playNextAttack();
}
function playNextAttack(){
 const hit=attackQueue.shift();
 if(!hit){animating=false;return;}
 animating=true;
 const source=document.querySelector('[data-position="'+hit.source+'"]');
 const destination=document.querySelector('[data-position="'+hit.destination+'"]');
 const overlay=add(document.body,'div','','attack-overlay');
 const caption=add(overlay,'div',(byId.get(hit.sourceId)?.name||'Атакующий')+' → '+(byId.get(hit.targetId)?.name||'Древний дракон'),'attack-caption');
 caption.setAttribute('role','status');
 if(source&&destination){
   const from=source.getBoundingClientRect(),to=destination.getBoundingClientRect();
   function marker(rect,className){
     const e=add(overlay,'div','',className);
     Object.assign(e.style,{left:rect.left+'px',top:rect.top+'px',width:rect.width+'px',height:rect.height+'px'});
   }
   marker(from,'attack-source');
   marker(to,'attack-target');
   const x=to.left+to.width/2-from.left-from.width/2;
   const y=to.top+to.height/2-from.top-from.height/2;
   const trail=add(overlay,'div','','attack-trail');
   Object.assign(trail.style,{left:from.left+from.width/2+'px',top:from.top+from.height/2+'px',width:Math.hypot(x,y)+'px',transform:'rotate('+Math.atan2(y,x)+'rad)'});
 }
 setTimeout(()=>{overlay.remove();playNextAttack();},520);
}
function unitPowers(row,slot){
 if(!['battle','startEffects','endEffects'].includes(state.phase))return []; return (state.options?.special||[]).filter(choice=>choice.row===row&&choice.slot===slot);
}
function drawPlayer(parent, index, targets) {
  const player = state.players[index];
  const own = index === state.me;
  const board = add(parent,'section','','player-board'+(index === state.turn ? ' current' : ''));
  board.setAttribute('aria-label',player.name);
  const lands = add(board,'div','','territories');
  lands.style.setProperty('--lands',player.territories || 1);
  add(lands,'span','Границы '+player.territories);
  for(let slot = 0; slot < player.territories; slot++) {
    const building = player.buildings?.[slot];
    const key = index+':building:'+slot;
    const b = button(lands,building ? '' : String(slot+1),attacker && targets.has(key) ? () => hit(key) : null,'territory');
    if(building) {
      art(b,building.id);
      add(b,'span',building.hp+'♥ '+building.def+'⛨','unit-stats');
      bindPreview(b,() => preview(building.id,building));
    }
    b.dataset.position=key;
    b.classList.toggle('legal',targets.has(key));
  }
  const ranks = add(board,'div','','ranks');
  for(const row of (own ? ['front','back'] : ['back','front'])) {
    const label = row === 'front' ? 'Передний ряд' : 'Задний ряд';
    const rank = add(ranks,'div','','rank');
    rank.setAttribute('aria-label',label);
    rank.style.gridTemplateColumns='repeat('+player[row].length+', minmax(0,1fr))';
    for(const [slot,unit] of (player[row] || []).entries()) {
      const key = index+':'+row+':'+slot;
      const canAttack=own&&active()&&!!state.options?.attacks?.[row+':'+slot]?.length;
      const powers=own ? unitPowers(row,slot) : [];
      const b = button(rank,unit ? '' : (row === 'front' ? 'Перед.' : 'Задн.'),() => {
        if(targets.has(key)) {
          if(attacker) hit(key);
          else playAt(selected,key);
        } else if(canAttack) {
          attacker = {row,slot};
          selected = null;
          drawTable();
          markHand();
        } else if(powers.length) {
          useMenu(byId.get(unit.id).name,[],powers.map(data=>({action:'extra',data})));
        }
      },'slot');
      b.dataset.position=key;
      if(slot===4)b.classList.add('fortified-slot');
      b.classList.toggle('legal',targets.has(key));
      b.setAttribute('aria-label',label+' · '+(slot+1)+(unit?' · '+byId.get(unit.id)?.name:''));
      b.classList.toggle('occupied',!!unit);
      b.classList.toggle('spent',!!unit?.used);
      b.classList.toggle('chosen',own && attacker?.row === row && attacker.slot === slot);
      if(unit) {
        art(b,unit.id);
        if(canAttack||powers.length){
          b.classList.add(canAttack?'attack-ready':'power-ready');
          const badges=add(b,'span','','ready-badges');
          if(canAttack) add(badges,'span','⚔','attack-badge').title='Доступна атака';
          if(powers.length) add(badges,'span','✦','power-badge').title='Доступна способность';
          b.setAttribute('aria-label',b.getAttribute('aria-label')+(canAttack?' · доступна атака':'')+(powers.length?' · доступна способность':''));
        }
        add(b,'span',unit.atk+'⚔ '+unit.hp+'♥ '+unit.def+'⛨','unit-stats');
        bindPreview(b,() => preview(unit.id,unit));
      }
    }
  }
  const ruler = add(board,'div','','ruler-area');
  const name = add(ruler,'span',rulerName(player));
  name.title = player.name+(own ? ' · Вы' : '');
  const key = index+':ruler:0';
  const b = button(ruler,'',attacker && targets.has(key) ? () => hit(key) : null,'ruler');
  b.dataset.position=key;
  b.classList.toggle('power-ready',own&&!!state.options?.ruler?.enabled);
  b.setAttribute('aria-label',rulerName(player)+' · ОЗ '+player.hp+' · Защита '+player.rulerDefense);
  b.classList.toggle('legal',targets.has(key));
  art(b,player.ruler);
  add(b,'span',player.hp+'♥ '+player.rulerDefense+'⛨','unit-stats');
  if(player.morgulFace) b.title = player.morgulFace;
  if(!own) renderResources(add(ruler,'div','','resource-list opponent-resources'),player);
  bindPreview(b,() => preview(player.ruler,undefined,player));
  return board;
}
function hit(key) {
  const [target,targetRow,targetSlot] = key.split(':');
  const source = attacker;
  attacker = null;
  act('attack',{...source,target:Number(target),targetRow,targetSlot:Number(targetSlot)});
}
function drawTable() {
  const root = $('table');
  root.replaceChildren();
  if(!$('room').classList.contains('playing')) return;
  const {options = {}, players, me, phase} = state;
  const targets = new Set(active() ? attacker ? options.attacks?.[attacker.row+':'+attacker.slot] : options.plays?.[selected] : []);
  const fivePlayers = players.length === 5;
  const field = add(root,'div','','field'+(fivePlayers ? ' five-player' : ''));
  field.style.setProperty('--opponents',players.length-1);
  const opponents = add(field,'div','','opponents');
  const seats = [...players.keys()].filter(index => index !== me);
  if(fivePlayers) {
    const picker = add(opponents,'div','','opponent-picker');
    picker.setAttribute('role','group');
    picker.setAttribute('aria-label','Поле соперника');
    const views = seats.map(index => {
      const player = players[index];
      const control = button(picker,player.name,() => showOpponent(index));
      control.title = player.name+' · '+rulerName(player);
      const legal = [...targets].some(key => key.startsWith(index+':'));
      control.classList.toggle('legal',legal);
      if(legal) control.setAttribute('aria-label',player.name+' · есть цель для атаки');
      return {index,control,board:drawPlayer(opponents,index,targets)};
    });
    function showOpponent(index) {
      observedOpponent = index;
      for(const view of views) {
        const visible = view.index === index;
        view.control.setAttribute('aria-pressed',String(visible));
        view.board.classList.toggle('observed',visible);
      }
    }
    showOpponent(observedOpponent ?? (state.turn !== me ? state.turn : seats.find(index => players[index].hp>0) ?? seats[0]));
  } else {
    for(const index of seats) drawPlayer(opponents,index,targets);
  }
  drawPlayer(field,me,targets);
  const controls = add(root,'div','','controls');
  if(state.dragon) {
    const legal = targets.has('-1:dragon:0');
    const b = button(controls,'Дракон '+state.dragon.hp+'♥',legal ? () => hit('-1:dragon:0') : null,'dragon-card');
    art(b,'T-20');
    bindPreview(b,() => preview('T-20',{hp:state.dragon.hp,maxHp:24,def:state.dragon.def}));
    b.dataset.position='-1:dragon:0';
    b.classList.toggle('legal',legal);
  }
  if(phase === 'income' && state.turn === me) {
    for(const [resource,label] of Object.entries(resources)) button(controls,'+2 '+label,() => act('income',{resource}));
  }
  const choices = (options.special || []).map(data => ({action:'extra',data}));
  if(options.ruler?.enabled) button(controls,'Способность правителя',() => act('ruler'));
  if(choices.length === 1) button(controls,choices[0].data.label,() => choose(choices[0]));
  else if(choices.length) button(controls,'Действия · '+choices.length,() => {
    renderChoices(add(dialog('Доступные действия'),'div','','choice-list'),choices);
  });
  if(active()) {
    if(selected !== null) add(controls,'span','Нажмите на подсвеченную ячейку','control-hint');
    if(selected !== null || attacker) button(controls,'Сбросить выбор',() => { selected = attacker = null; drawTable(); markHand(); });
    button(controls,'Завершить ход',() => { selected = attacker = null; act('end'); });
  }
  if(phase === 'finished') add(controls,'span','Победитель: '+(players.find(p => p.hp > 0)?.name || 'Ничья'));
  button(controls,'Журнал',() => {
    const body = dialog('Журнал событий');
    for(const message of (state.log || []).slice(-24)) add(body,'p',message);
  });
}
function renderResources(parent, player) {
  parent.replaceChildren();
  for(const [key,name] of Object.entries(resources)) {
    const amount = key === 'mana' ? player.mana+'/'+player.manaLimit : String(player[key]);
    const badge = add(parent,'span','','resource resource-'+key);
    badge.title = name+' '+amount;
    const icon = add(badge,'span',resourceIcons[key],'resource-icon');
    icon.setAttribute('aria-hidden','true');
    const label = add(badge,'span',name+' ','resource-name');
    if(parent.id !== 'my-resources') label.classList.add('sr-only');
    add(badge,'strong',amount);
  }
}
function openDeck() {
  const {deckCount} = state.players[state.me];
  const body = dialog('Колода · '+deckCount);
  const contents = state.deckContents || [];
  if(!contents.length) { add(body,'p','В колоде не осталось карт.'); return; }
  const list = add(body,'div','','card-list');
  for(const [id,count] of contents) {
    const tile = button(list,'',null,'order-card');
    art(tile,id);
    add(tile,'span',(byId.get(id)?.name || id)+' ×'+count);
    bindPreview(tile,() => preview(id));
  }
}
let diceTimer;
function showRolls(rolls) {
  const panel = $('dice-results');
  panel.replaceChildren();
  for(const {source,value,card} of rolls) {
    const row = add(panel,'div','','dice-row');
    if(card && byId.has(card)) art(row,card);
    add(row,'span',source+' · 🎲 '+value+(card && byId.has(card) ? ' · '+byId.get(card).name : ''));
  }
  panel.hidden = false;
  clearTimeout(diceTimer);
  diceTimer = setTimeout(() => { panel.hidden = true; },3200);
}
function draw(s) {
  const next = JSON.stringify(s);
  if(snapshot === next) return;
  if(state && (state.phase !== s.phase || state.turn !== s.turn || state.hand[selected] !== s.hand[selected])) {
    selected = attacker = null;
    if($('inspect').open) $('inspect').close();
  }
  const sameRoom=state?.code===s.code;
  if(!sameRoom || state.turn !== s.turn) observedOpponent = undefined;
  const lastRoll = sameRoom ? state.diceResults?.at(-1)?.sequence ?? 0 : Infinity;
  state = s;
  snapshot = next;
  for(const card of s.tokens || []) byId.set(card.id,card);
  const playing = !['lobby','mulligan'].includes(s.phase);
  document.body.classList.toggle('in-game',playing);
  $('room').classList.toggle('playing',playing);
  $('intro').hidden = $('entry').hidden = true;
  $('room').hidden = false;
  $('lobby').hidden = playing;
  $('title').textContent = 'Комната '+s.code+' · '+s.players.length+'/'+s.capacity;
  $('phase').textContent = playing ? 'Раунд '+s.round+' · '+s.players[s.turn]?.name+' · '+phaseNames[s.phase] : phaseNames[s.phase];
  $('players').replaceChildren();
  for(const p of s.players) add($('players'),'p',p.name+' · '+rulerName(p)+' · '+(p.ready ? 'готов' : 'ожидание'));
  $('ready').hidden = s.phase !== 'lobby';
  $('redania-choice').hidden = s.phase !== 'lobby' || (draftForGame().ruler !== 'П-003'||!!draftForGame().redaniaSide);
  $('start').hidden = s.phase !== 'lobby' || !s.host;
  $('start').disabled = s.players.length !== s.capacity || !s.players.every(p => p.ready);
  $('confirm').hidden = s.phase !== 'mulligan' || s.confirmed;
  $('confirm').textContent = 'Утвердить руку · замен: '+s.attempts;
  $('discard').hidden = $('deck').hidden = !playing;
  $('my-resources').hidden = !playing;
  if(playing) {
    const me = s.players[s.me], discard = me.discard || [];
    renderResources($('my-resources'),me);
    for(const [id,label,count] of [['discard','Сброс',discard.length],['deck','Колода',me.deckCount]]) {
      const pile = $(id);
      pile.replaceChildren();
      if(id === 'discard' && discard.length && !byId.get(discard.at(-1))?.token) art(pile,discard.at(-1));
      add(pile,'small',label);
      add(pile,'strong',String(count));
    }
    $('discard').onclick = () => {
      const body = dialog('Сброс · '+discard.length);
      const list = add(body,'div','','discard-list');
      for(const id of discard.toReversed()) {
        const tile = button(list,'',null);
        art(tile,id);
        bindPreview(tile,() => preview(id));
      }
    };
  }
  const rolls = (s.diceResults || []).filter(roll=>roll.sequence>lastRoll);
  if(rolls.length) showRolls(rolls);
  drawTable();
  drawHand();
  animateAttacks(s.attackAnimations||[],sameRoom);
}
async function act(action, data = {}) {
  if(leaving) return;
  if(busy) {
    if(busy === 'state' && action !== 'state' && !pendingAction) pendingAction = {action,data};
    return;
  }
  if(action === 'state' && pressedPointers.size) return;
  busy = action;
  try {
    const response = await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...session,action,...data})});
    const next = await response.json();
    if(leaving) return;
    if(!response.ok) throw Error(next.error);
    session = {code:next.code,token:next.token};
    sessionStorage.setItem('kk-session',JSON.stringify(session));
    if(action !== 'state' || !pressedPointers.size && !pendingAction) draw(next);
    if(action !== 'state' || $('error').dataset.pollError) {
      $('error').textContent = $('entry-error').textContent = '';
      delete $('error').dataset.pollError;
    }
  } catch(error) {
    $($('room').hidden ? 'entry-error' : 'error').textContent = error.message;
    if(action === 'state') $('error').dataset.pollError = 'true';
    else delete $('error').dataset.pollError;
    if(action === 'state' && error.message === 'Сессия не найдена') {
      session = null;
      sessionStorage.removeItem('kk-session');
      location.reload();
    }
  } finally {
    busy = false;
    if(pendingAction) {
      const next = pendingAction;
      pendingAction = undefined;
      act(next.action,next.data);
    }
  }
}
$('create').onclick = () => act('create',{name:$('name').value,capacity:Number($('capacity').value)});
$('join').onclick = () => act('join',{name:$('name').value,code:$('code').value.trim()});
$('ready').onclick = () => {
  const draft = draftForGame();
  act('ready',{deck:draft.deck,ruler:draft.ruler,redaniaSide:draft.redaniaSide||$('redania-side').value});
};
$('start').onclick = () => act('start');
$('confirm').onclick = () => act('confirm');
$('leave').onclick = () => { leaving = true; session = null; sessionStorage.removeItem('kk-session'); location.reload(); };
bindPreview($('deck'),openDeck);
$('dialog-close').onclick = () => $('inspect').close();
$('my-decks').onchange = () => {
  selectDeck($('my-decks').value);
  $('starter-decks').value = '';
  updateDeckStatus();
};
$('starter-decks').onchange = () => {
  const deck = $('starter-decks').value;
  selectDeck(deck ? 'starter:'+deck : '');
  $('my-decks').value = '';
  updateDeckStatus();
};
for(const control of document.querySelectorAll('[data-bot-mode]'))
  control.onclick=()=>startBotGame(control.dataset.botMode,Number(control.dataset.seats));
for(const control of document.querySelectorAll('[data-book]')) control.onclick=openBook;
populateMenu();
if(session) act('state');
setInterval(() => { if(session) act('state'); },1500);

