import {activeDeckId,deckIssue,listDecks,selectDeck,starterDeck} from './decks.mjs';
function price(c){if(!c)return '';const k=c.id[0];if(k==='П')return 'Правитель · вне колоды';if(k==='Д')return c.stats;return 'Цена: '+c.stats.split('/')[0]+' '+({Ю:'золото',Р:'вера',М:'мана',С:'влияние'}[k]);}
let selected=null, attacker=null;
const $=id=>document.getElementById(id);let session=JSON.parse(sessionStorage.getItem('kk-session')||'null'),busy=false,menuOnly=false;const cards=await fetch('cards.json').then(r=>r.json());const byId=new Map(cards.map(c=>[c.id,c]));const names=new Map(cards.map(c=>[c.id,c.name]));function draw(s){if(menuOnly)return;for(const c of s.tokens||[]){byId.set(c.id,c);names.set(c.id,c.name)}$('entry').hidden=true;$('room').hidden=false;$('title').textContent='Комната '+s.code+' · '+s.players.length+'/'+s.capacity;$('phase').textContent=({lobby:'Ожидание игроков',mulligan:'Стартовая замена',income:'Выбор дополнительного дохода',battle:'Основная фаза',finished:'Партия завершена'})[s.phase];$('players').replaceChildren(...s.players.map((p,i)=>{let e=document.createElement('p');e.textContent=`${i+1}. ${p.name}${p.bot?(p.bot==='easy'?' · тренировочный':' · тактический'):''}${i===s.me?' (вы)':''} — ${names.get(p.ruler)||'правитель не выбран'} · ${s.phase==='lobby'?(p.ready?'готов':'не готов'):`карт: ${p.handCount}, золото: ${p.gold}, вера: ${p.faith}, мана: ${p.mana}, влияние: ${p.influence}`}`;
if(p.bot&&s.host&&s.phase==='lobby'){
 const remove=document.createElement('button');remove.textContent='Убрать';
 remove.setAttribute('aria-label','Убрать '+p.name);remove.onclick=()=>act('removeBot',{seat:i});e.append(' ',remove);
}
return e}));$('lobby-deck').hidden=s.phase!=='lobby';
$('bot-controls').hidden=s.phase!=='lobby'||!s.host||s.players.length>=s.capacity;$('hand-section').hidden=s.phase==='lobby';showSide(s.phase);
$('copy-code').onclick=async()=>{try{await navigator.clipboard.writeText(s.code);$('copy-code').textContent='Код скопирован';}
catch{$('copy-code').textContent=s.code;}};$('start').hidden=s.phase!=='lobby'||!s.host;$('start').disabled=s.players.length!==s.capacity||!s.players.every(p=>p.ready);$('confirm').hidden=s.phase!=='mulligan'||s.confirmed;$('confirm').textContent=`Утвердить руку (осталось замен: ${s.attempts})`;drawTable(s);$('hand').replaceChildren(...s.hand.map((id,i)=>{let b=document.createElement('button'),img=document.createElement('img');img.src=encodeURIComponent(id)+'.webp';img.alt=names.get(id);const c=byId.get(id), label=document.createElement('div');label.textContent=price(c);const key=({Ю:'gold',Р:'faith',М:'mana',С:'influence'})[c.id[0]];label.className='card-price';if(key&&s.players[s.me][key]<Number(c.stats.split('/')[0]))label.style.color='var(--danger)';b.append(img,label,document.createTextNode(s.phase==='mulligan'&&!s.confirmed?'Заменить':names.get(id)));b.disabled=!(s.phase==='mulligan'&&!s.confirmed)&&!(s.phase==='battle'&&s.turn===s.me);b.onclick=()=>{if(s.phase==='mulligan')act('replace',{index:i});else{attacker=null;selected=i;inspected={id};drawTable(s)}};return b}))}async function act(action,extra={}){if(busy)return;if(['create','join','solo'].includes(action))menuOnly=false;busy=true;try{let r=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...session,action,...extra})});let s=await r.json();if(!r.ok)throw Error(s.error);session={code:s.code,token:s.token};sessionStorage.setItem('kk-session',JSON.stringify(session));draw(s);if(action!=='state')$('error').textContent=''}catch(e){$('error').textContent=e.message;if(action==='state'&&e.message==='Сессия не найдена'){session=null;resume.hidden=true;sessionStorage.removeItem('kk-session');$('entry').hidden=false;$('room').hidden=true}}finally{busy=false}}$('create').onclick=()=>act('create',{name:$('name').value,capacity:+$('capacity').value});$('join').onclick=()=>act('join',{name:$('name').value,code:$('code').value.trim()});const redania=document.createElement('label');
redania.textContent='Сторона Редании ';
const side=document.createElement('select');
for(const [value,text] of [['','Выберите сторону'],['royal','Рейнард III'],['rebels','Рулен II']]){
 const option=document.createElement('option');option.value=value;option.textContent=text;side.append(option);
}
redania.append(side);
$('ready').before(redania);
const picker=$('deck-picker');
const soloPicker=$('solo-deck');
const soloSelection=()=>library.find(entry=>entry.id===soloPicker.value);
function showSoloSide(){
 const ruler=soloSelection()?.ruler||soloPicker.value;
 $('solo-side-label').hidden=ruler!=='П-003';
}
soloPicker.onchange=showSoloSide;
$('solo-start').onclick=()=>{
 const selected=soloSelection();
 const ruler=selected?.ruler||soloPicker.value;
 const deck=selected?.deck||starterDeck(cards,ruler);
 act('solo',{name:$('name').value.trim()||'Игрок',ruler,deck,side:$('solo-side').value,difficulty:$('solo-difficulty').value});
};
$('add-bot').onclick=()=>act('addBot',{difficulty:$('room-difficulty').value});
let library=[];
let phase='lobby';
function refreshLibrary(){
 const previous=picker.value||activeDeckId();
 library=listDecks(byId).filter(entry=>!deckIssue(entry.deck,entry.ruler,byId));
 picker.replaceChildren(...(library.length?library.map(entry=>new Option(entry.name+' · '+names.get(entry.ruler),entry.id)):
  [new Option('Сначала создайте колоду','')]));
 if(library.some(entry=>entry.id===previous))picker.value=previous;
 $('ready').disabled=!library.length;
 const soloPrevious=soloPicker.value||activeDeckId();
 const generated=document.createElement('optgroup');generated.label='Готовые наборы';
 for(const card of cards.filter(c=>c.id.startsWith('П-')))generated.append(new Option(card.name,card.id));
 const stored=document.createElement('optgroup');stored.label='Мои колоды';
 for(const entry of library)stored.append(new Option(entry.name,entry.id));
 soloPicker.replaceChildren(...(library.length?[stored]:[]),generated);
 if([...soloPicker.options].some(option=>option.value===soloPrevious))soloPicker.value=soloPrevious;
 showSoloSide();
 const entries=library.map(entry=>{
  const item=document.createElement('div');item.className='saved-item';
  const description=document.createElement('span');description.textContent=entry.name+' · '+names.get(entry.ruler);
  const choose=document.createElement('button');choose.textContent='Выбрать';
  choose.setAttribute('aria-pressed',String(entry.id===picker.value));
  choose.onclick=()=>{picker.value=entry.id;selectDeck(entry.id);refreshLibrary();showSide(phase);};
  item.append(description,choose);return item;
 });
 if(!entries.length){const empty=document.createElement('p');empty.textContent='Создай первую колоду или выбери готовый набор в редакторе.';entries.push(empty);}
 $('menu-decks').replaceChildren(...entries);
}
function showSide(next){
 phase=next;
 const selectedDeck=library.find(entry=>entry.id===picker.value);
 redania.hidden=phase!=='lobby'||selectedDeck?.ruler!=='П-003';
}
picker.onchange=()=>{selectDeck(picker.value);showSide(phase);};
window.addEventListener('storage',()=>{refreshLibrary();showSide(phase);});
refreshLibrary();
$('ready').onclick=()=>{
 const chosen=library.find(entry=>entry.id===picker.value);
 if(!chosen){$('error').textContent='Сначала сохрани колоду в редакторе';return;}
 act('ready',{deck:chosen.deck,ruler:chosen.ruler,side:side.value});
};
$('start').onclick=()=>act('start');$('confirm').onclick=()=>act('confirm');$('leave').onclick=()=>{menuOnly=true;$('entry').hidden=false;$('room').hidden=true;$('resume').hidden=!session;$('error').textContent='';};
$('resume').onclick=()=>{menuOnly=false;act('state');};
redania.hidden=true;if(session)act('state');setInterval(()=>{if(session&&!menuOnly)act('state')},1500);

let inspected=null, opponent=null;
function drawTable(s){const root=$('table');root.replaceChildren();if(!['income','battle','finished'].includes(s.phase))return;const add=(tag,text,parent=root,cls='')=>{const e=document.createElement(tag);e.textContent=text;e.className=cls;parent.append(e);return e};const active=s.phase==='battle'&&s.turn===s.me;const opts=s.options||{attacks:{},plays:{}};const targets=active?(attacker?opts.attacks[`${attacker.row}:${attacker.slot}`]||[]:selected!==null?opts.plays[selected]||[]:[]):[];add('h2',`Раунд ${s.round} · Ход: ${s.players[s.turn]?.name}`);if(s.dragon)add('p','Древний дракон · '+s.dragon.hp+'/24 ОЗ');const layout=add('div','',root,'board-layout'),field=add('div','',layout),detail=add('aside','',layout,'inspect');function inspect(c,u){detail.replaceChildren();if(!c){add('p','Выберите карту для просмотра',detail);return}add('h3',c.name,detail);const img=add('img','',detail);if(c.token)img.remove();else img.src=encodeURIComponent(c.id)+'.webp';add('p',c.token?'Жетон':price(c),detail);add('p',c.ability||'Нет описания',detail);if(!u&&/^\d+\/\d+\/\d+\/\d+$/.test(c.stats)){const [,atk,hp,def]=c.stats.split('/');add('p','АТК '+atk+' · ОЗ '+hp+' · ЗЩТ '+def,detail);}if(u){add('p',`АТК ${u.atk} · ОЗ ${u.hp}/${u.maxHp} · ЗЩТ ${u.def}`,detail);add('p',effects(u).join(' · ')||'Нет активных эффектов',detail);add('p',u.used?'Не готов к атаке':'Готов к атаке',detail)}}function effects(u){return [u.frozen?"Следующая атака пропускается":"",...(u.blessings||[]).map(b=>names.get(b.id)),...(u.equipment||[]).map(id=>'Снаряжение: '+names.get(id)),u.disease?'Болезнь: −1 АТК':'',u.poison?`☠ Яд ${u.poison}`:'',u.burn?`🔥 Горение ${u.burn}`:'',u.growth?`Разрастание ×${u.growth}`:'',u.returned?'Возвращение использовано':'',u.onslaught?'Натиск сработал':''].filter(Boolean)}function show(id,u){inspected={id};inspect(byId.get(id),u)}const enemies=s.players.map((p,i)=>i).filter(i=>i!==s.me);if(!enemies.includes(opponent))opponent=enemies[0];if(enemies.length>1){const nav=add("div","",field);for(const i of enemies){const b=add("button",s.players[i].name,nav);b.disabled=i===opponent;b.onclick=()=>{opponent=i;drawTable(s)}}}for(const i of [opponent,s.me].filter(i=>i!==undefined)){const p=s.players[i];const panel=add('section','',field,'player-board');add('h3',`${p.name}${i===s.me?' (вы)':''} · ОЗ ${p.hp} · Колода ${p.deckCount} · Сброс ${p.discard?.length||0}`,panel);panel.classList.add(i===s.me?'own-board':'enemy-board');const lands=add('div','Территории: '+p.territories,panel);for(let j=0;j<p.territories;j++){const z=p.buildings?.[j];const e=add('button',z?names.get(z.id)+' · ОЗ '+z.hp:'Свободная территория '+(j+1),lands);if(z){const key=`${i}:building:${j}`;if(targets.includes(key))e.classList.add('legal');e.onclick=()=>{show(z.id);if(attacker&&targets.includes(key))hitTarget(i,'building',j)}}if(z){const im=add('img','',e);im.src=encodeURIComponent(z.id)+'.webp';im.style.width='65px'}}const ruler=add('button',names.get(p.ruler)||'Правитель',panel,'ruler');const rk=`${i}:ruler:0`;if(targets.includes(rk))ruler.classList.add('legal');ruler.onclick=()=>{show(p.ruler);if(attacker&&targets.includes(rk))hitTarget(i,'ruler',0)};for(const row of (i===s.me?['front','back']:['back','front'])){add('div',row==='front'?'Передний ряд':'Задний ряд',panel,'row-label');const line=add('div','',panel,'slots');for(const [j,u] of (p[row]||[]).entries()){const key=`${i}:${row}:${j}`,legal=targets.includes(key);const b=add('button','',line,'slot'+(legal?' legal':'')+(u?' occupied':'')+(u&&u.used?' spent':''));if(u){const img=add('img','',b);if(u.token){img.remove();add('div',names.get(u.id)+' · жетон',b)}else{img.src=encodeURIComponent(u.id)+'.webp';img.alt=names.get(u.id);}add('div',`${u.atk} ⚔ · ${u.hp}/${u.maxHp} ♥ · ${u.def} ⛨`,b,'statline');for(const effect of effects(u))add('span',effect,b,'effect');b.title=byId.get(u.id)?.ability||'';if(inspected?.id===u.id)inspect(byId.get(u.id),u)}else add('span','Свободно',b);if(attacker&&i===s.me&&attacker.row===row&&attacker.slot===j)b.classList.add('chosen');b.onclick=()=>{if(u)show(u.id,u);if(!active)return;if(legal){if(attacker){hitTarget(i,row,j);return}if(selected!==null){const index=selected;selected=null;act(s.hand[index]==='М-011'?'spell':'play',{index,row,slot:j});return}}if(i===s.me&&u&&opts.attacks[`${row}:${j}`]?.length){attacker={row,slot:j};selected=null;drawTable(s)}}}}}const me=s.players[s.me];const own=field.querySelector('.own-board');if(own){const bar=add('div','',own,'resource-bar');for(const [k,n] of Object.entries({gold:'Золото',mana:'Мана',faith:'Вера',influence:'Влияние'}))add('span',`${n}: ${me[k]}/10`,bar);const ability=add('button','Использовать способность правителя',own);ability.disabled=!s.options?.ruler?.enabled;ability.title=s.options?.ruler?.reason||'';ability.onclick=()=>{if(confirm('Использовать единственный заряд способности?'))act('ruler')};add('p',s.options?.ruler?.reason||'Способность доступна',own,'ruler-hint');add('p',byId.get(me.ruler)?.ability||'',own,'ruler-hint');}if(s.diplomacy?.length||s.pacts?.length){
 const section=add('section','',root);
 add('h3','Дипломатия',section);
 const pactNames={peace:'Пакт о ненападении',trade:'Торговое соглашение',alliance:'Военный союз',magic:'Магическое соглашение'};
 for(const pact of s.pacts||[])add('p',pactNames[pact.type]+': '+s.players[pact.a].name+' / '+s.players[pact.b].name,section);
 for(const choice of s.diplomacy||[])add('button',choice.label,section).onclick=()=>act('diplomacy',choice);
 }if(!detail.children.length)inspect(byId.get(inspected?.id||s.hand[selected]));if(active){for(const choice of opts.special||[]){const b=add('button',choice.label,root);b.onclick=()=>act('extra',choice)}}if(active&&selected!==null){for(const choice of opts.extra?.[selected]||[]){const b=add('button',choice.label,detail);b.onclick=()=>{const index=selected;selected=null;act('extra',{index,...choice})}}for(const choice of opts.events?.[selected]||[]){const b=add('button',choice.label,detail);b.onclick=()=>{const index=selected;selected=null;act('event',{index,...choice})}}}if(active){add('p',attacker?'Выберите подсвеченную цель':selected!==null?'Выберите подсвеченную ячейку или цель':'Выберите карту или готового юнита',root);const cancel=add('button','Отменить выбор');cancel.onclick=()=>{selected=null;attacker=null;drawTable(s)};add('button','Завершить ход').onclick=()=>{selected=null;attacker=null;act('end')}}if(s.phase==='income'&&s.turn===s.me)for(const [k,n] of Object.entries({gold:'Золото',faith:'Вера',mana:'Мана',influence:'Влияние'}))add('button','+2 '+n).onclick=()=>act('income',{resource:k});if(s.phase==='finished')add('h2','Победитель: '+(s.players.find(p=>p.hp>0)?.name||'Ничья'));const log=add('details','');add('summary','Журнал событий',log);for(const msg of (s.log||[]).slice(-12))add('p',msg,log)}
function hitTarget(target,targetRow,targetSlot){const a=attacker;attacker=null;act("attack",{...a,target,targetRow,targetSlot});}
