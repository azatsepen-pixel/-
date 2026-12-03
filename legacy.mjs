import {hitRuler} from './passive-reactions.mjs';
import {thrallLevel} from './passive-groups.mjs';
import {removeDiscardCard,returnSpell,discardOwnedGear,discardOwnedUnit} from './card-state.mjs';
import {protectedPair} from './identity.mjs';
import {backOnly} from './extra.mjs';
import {rank,ability,sweep,hurt,wardValue} from './abilities.mjs';
import {barrier,boostedHeal,resourceLimit,manaSphere} from './objects.mjs';
import {summon} from './tokens.mjs';
import {shuffle} from './setup.mjs';

const rows=['front','back'];
export const sealed=u=>u?.id==='Ю-064'&&(u.sealsRemoved??0)<10;
const army=g=>rows.flatMap(row=>g[row].flatMap((u,slot)=>u&&!sealed(u)?[{u,row,slot}]:[]));
const inHand=(g,id)=>{if(id)(g.hand.length<10?g.hand:g.discard).push(id);};
const gain=(g,k,n)=>g[k]=Math.min(resourceLimit(g,k),g[k]+n);
const enemies=(r,p)=>r.players.flatMap((enemy,target)=>enemy!==p&&enemy.game.hp>0&&
  !protectedPair(r,r.players.indexOf(p),target)?[{enemy,target}]:[]);
const immune=(u,map)=>/Невосприимчивость/.test(ability(u,map));
const unstoppable=(u,map)=>/Неудержимость/.test([ability(u,map),...(u.equipment??[]).map(id=>map.get(id).ability)].join(' '));
const position=(row,slot)=>row+':'+slot;
const space=(g,row)=>g[row].flatMap((u,slot)=>u?[]:[slot]);
const isUnit=c=>c&&/^\d+\/\d+\/\d+\/\d+$/.test(c.stats);
const name=(map,u)=>map.get(u.id).name;
function combinations(items,max) {
  const result=[[]];
  for (const item of items) result.push(...result.filter(xs=>xs.length<max).map(xs=>[...xs,item]));
  return result;
}
function permutations(items) {
  return items.length?items.flatMap((value,i)=>permutations(items.filter((_,j)=>i!==j)).map(rest=>[value,...rest])):[[]];
}
export const curses=new Set(['М-035','М-055','М-059','М-062']);
export function searchSpells(g,map,max) {
  const ids=[...new Set(g.deck.filter(id=>map.get(id)?.spell_school))];
  return combinations(ids,max).filter(list=>new Set(list.map(id=>map.get(id).spell_school)).size===list.length);
}
export function takeFromDeck(g,ids) {
  for(const id of ids){const index=g.deck.indexOf(id);if(index>=0)inHand(g,g.deck.splice(index,1)[0]);}
  shuffle(g.deck);
}

export function legacySpellChoices(r,p,c,map) {
  const g=p.game;
  switch(c.id) {
    case 'М-043':return [
      {kind:'legacySpell',mode:'clearArmy',label:'Очистить свою армию'},
      ...enemies(r,p).map(({enemy,target})=>({kind:'legacySpell',target,mode:'stripArmy',label:'Снять чары: '+enemy.name})),
      ...army(g).flatMap(({u,row,slot})=>(u.equipment??[]).filter(id=>curses.has(id)).map(id=>({
        kind:'legacySpell',row,slot,mode:id,label:'Снять проклятие: '+map.get(id).name+' · '+name(map,u),
      }))),
    ];
    case 'М-044':return enemies(r,p).flatMap(({enemy,target})=>army(enemy.game).filter(({u})=>!immune(u,map))
      .map(({u,row,slot})=>({kind:'legacySpell',target,row,slot,label:'Темница: '+name(map,u)})));
    case 'М-053':return enemies(r,p).map(({enemy,target})=>({kind:'legacySpell',target,label:'Безмолвие: '+enemy.name}));
    case 'М-056':return space(g,'front').map(slot=>({kind:'legacySpell',slot,label:'Великий голем · '+(slot+1)}));
    default:return [];
  }
}
const temporaryStatus=['poison','burn','disease','frozen','immobilized','prison','suppressed','seal','hypnosis'];
const isTemporary=b=>b.expires||b.ownStart||b.targetEndTurn||b.endThisTurn;
export const hasTemporaryPenalty=u=>temporaryStatus.some(key=>u[key])||
  (u.blessings??[]).some(b=>isTemporary(b)&&(b.atk<0||b.def<0));
export const clearTemporary=u=>{
  for(const key of temporaryStatus)delete u[key];
  for(const b of u.blessings??[]){
    if(!isTemporary(b))continue;
    if(b.atk<0)delete b.atk;if(b.def<0)delete b.def;
  }
};
function stripMagic(u){
  u.blessings=(u.blessings??[]).filter(b=>!b.id?.startsWith('М-')||!(b.expires||b.ownStart||b.endThisTurn));
}
export function removeGear(g,u,id,gear) {
  const [,atk,def,hp=0]=gear[id];
  u.equipment=u.equipment.filter(item=>item!==id);
  u.atk-=atk;u.def-=def;u.maxHp-=hp;u.hp=Math.max(1,u.hp-hp);
  discardOwnedGear(g,u,id);
  if(id==='М-063'&&!manaSphere(g)){g.mana=Math.min(10,g.mana);g.sphereCharges=0;}
}
export function playLegacySpell(r,p,b,c,map,gear) {
  const g=p.game,enemy=r.players[b.target]?.game;
  if(c.id==='М-044')enemy[b.row][b.slot].prison=true;
  if(c.id==='М-053')enemy.magicSilence=true;
  if(c.id==='М-056')assertSummon(g,map,13,r.round,'front',b.slot);
  if(c.id==='М-043'){
    if(b.mode==='clearArmy')for(const {u} of army(g))clearTemporary(u);
    else if(b.mode==='stripArmy'){for(const {u} of army(enemy))if(!immune(u,map))stripMagic(u);}
    else removeGear(g,g[b.row][b.slot],b.mode,gear);
  }
}
function assertSummon(g,map,n,round,row,slot) {
  if(!summon(g,map,n,round,row,slot))throw Error('Нет допустимой ячейки для призыва');
}
export function directMagic(g,row,slot,damage,map,checkDeaths=true) {
  const u=g[row][slot];
  if(sealed(u))return;
  const ward=wardValue(g,u,map);
  hurt(u,Math.max(0,damage-ward-barrier(g,row)));
  if(checkDeaths)sweep(g,map);
}
function action(source,kind,fields,label){return {kind,row:source.row,slot:source.slot,...fields,label};}
export const cursedSilence=u=>u.equipment?.includes('М-055')&&u.hp<=u.maxHp/2;
const glassReady=(g,u)=>thrallLevel(u)<5&&!cursedSilence(u)&&!u.used&&!u.frozen&&!u.prison&&!u.suppressed&&u.seal?.mode!=='silence'&&u.judgeBy===undefined&&
  (!u.id.startsWith('М-')||!g.magicSilence);
export function legacyChoices(r,p,map){
  const g=p.game,results=[];
  for(const source of army(g)){
    const {u}=source;
    if(u.equipment?.includes('М-064')&&!g.magicSilence&&g.mana>=3&&!g.grimoireUsed){
      for(const [i,id] of g.discard.entries())if(map.get(id)?.spell_school&&!g.returnedSpellDiscard?.includes(i))
        results.push(action(source,'legacyGrimoire',{mode:String(i)},'Гримуар · '+map.get(id).name));
    }
    if(u.id==='Ю-064'&&!u.wishUsed&&(u.wishes??0)<3)for(const [mode,text] of [
      ['income','+3 каждого ресурса'],['heal','полное исцеление'],['buff','+2 АТК и +1 ЗЩТ'],
    ])if(!(u.wishModes??[]).includes(mode))results.push(action(source,'legacyWish',{mode},'Желание · '+text));
    if(!glassReady(g,u))continue;
    if(u.id==='М-039'&&g.mana>=1)results.push(...portalChoices(g,source,map));
    if(u.id==='М-049'&&g.mana>=2&&g.deck.length){
      const top=g.deck.slice(-5).reverse();
      for(const order of permutations(top.map((_,i)=>i)))results.push(action(source,'legacyFate',{mode:order.join(',')},
        'Обман судьбы · взять '+map.get(top[order[0]]).name+'; порядок: '+order.slice(1).map(i=>map.get(top[i]).name).join(', ')));
    }
    if((u.id==='М-051'&&g.mana>=2)||(u.id==='М-057'&&g.mana>=3)){
      for(const {enemy,target} of enemies(r,p)){
        for(const v of army(enemy.game))if(!immune(v.u,map)){
          const fields={target,targetRow:v.row,targetSlot:v.slot};
          if(u.id==='М-057')results.push(action(source,'legacyHighMagic',fields,'Высшая магия · '+name(map,v.u)));
          else for(const [mode,text] of [['atk','−2 АТК'],['def','−2 ЗЩТ'],['silence','запрет способностей']])
            if(v.u.id!=='Ю-064'||mode!=='silence')results.push(action(source,'legacySeal',{...fields,mode},'Печать '+text+' · '+name(map,v.u)));
        }
        if(u.id==='М-057'){
          results.push(action(source,'legacyHighMagic',{target,targetRow:'ruler'},'Высшая магия · '+enemy.name));
          for(const [targetSlot,z] of enemy.game.buildings.entries())if(z&&map.get(z.id).type==='building')
            results.push(action(source,'legacyHighMagic',{target,targetRow:'building',targetSlot},'Высшая магия · '+map.get(z.id).name));
        }
      }
    }
    if(u.id==='Ю-062'&&g.mana>=3&&!g.malkarionUsed){
      for(const [target,owner] of r.players.entries())for(const [index,id] of owner.game.discard.entries()){
        const c=map.get(id);
        if(!isUnit(c)||c.rarity>1||owner.game.revivedDiscardSlots?.includes(index))continue;
        const row=backOnly(c)?'back':'front';
        for(const slot of space(g,row))results.push(action(source,'legacyRevive',{target,targetRow:row,targetSlot:slot,mode:String(index)},
          'Воскресить · '+c.name+' → '+(slot+1)));
      }
    }

  }
  return results;
}
export function riftChoices(g,map){
  return positionPlans(g,map).map(plan=>({kind:'riftMove',mode:encodePlan(plan),label:movementLabel(plan,'Пространственный разлом')}));
}
function portalChoices(g,source,map){
  return positionPlans(g,map).map(plan=>action(source,'legacyPortal',{mode:encodePlan(plan)},movementLabel(plan,'Врата пространства')));
}
function encodePlan(plan){return plan.map(m=>m.from+'>'+m.to).join(',');}
function movementLabel(plan,title){return title+' · '+plan.map(m=>m.from+' → '+m.to).join(', ');}
function positionPlans(g,map){
  const from=army(g).filter(v=>!v.u.immobilized&&!v.u.prison);
  const moves=[];
  for(const v of from){
    const row=backOnly(map.get(v.u.id))?'back':'front';
    for(const slot of space(g,row))moves.push({from:position(v.row,v.slot),to:position(row,slot)});
  }
  const pairs=combinations(moves,2).slice(1).filter(list=>new Set(list.map(m=>m.from)).size===list.length&&
    new Set(list.map(m=>m.to)).size===list.length);
  for(const [i,v] of from.entries())for(const w of from.slice(i+1)){
    if((backOnly(map.get(v.u.id))?'back':'front')!==w.row||(backOnly(map.get(w.u.id))?'back':'front')!==v.row)continue;
    pairs.push([{from:position(v.row,v.slot),to:position(w.row,w.slot)},{from:position(w.row,w.slot),to:position(v.row,v.slot)}]);
  }
  return pairs;
}
export function useLegacy(r,p,b,map,destroyObject){
  const g=p.game,u=g[b.row][b.slot],enemy=r.players[b.target]?.game;
  if(b.kind==='legacyGrimoire'){
    const id=removeDiscardCard(g,+b.mode);
    g.mana-=3;g.grimoireUsed=true;returnSpell(g,id);return;
  }
  if(b.kind==='legacyWish'){
    u.wishUsed=true;u.wishes=(u.wishes??0)+1;(u.wishModes??=[]).push(b.mode);
    if(b.mode==='income')for(const key of ['gold','faith','mana','influence'])gain(g,key,3);
    if(b.mode==='heal')for(const {u:v} of army(g))boostedHeal(g,v,v.maxHp-v.hp);
    if(b.mode==='buff')for(const {u:v} of army(g)){v.atk+=2;v.def++;}
    if(u.wishes===3){discardOwnedUnit(g,u);g[b.row][b.slot]=null;}
    return;
  }
  if(b.kind==='legacyRevive'){
    const id=removeDiscardCard(enemy,+b.mode),c=map.get(id);
    const [,atk,hp,def]=c.stats.split('/').map(Number);
    g.mana-=3;g.malkarionUsed=true;
    g[b.targetRow][b.targetSlot]={id,atk,baseAtk:atk,def,hp:Math.ceil(hp/2),maxHp:hp,used:true,acted:false,revivedByMalkarion:true,ownerSeat:enemy.seat};
    return;
  }
  if(u.hypnosis){delete u.hypnosis;u.used=true;u.acted=true;return;}
  u.used=true;u.acted=true;
  if(b.kind==='legacyPortal'){
    g.mana--;
    applyPositionMoves(g,b.mode);
  }else if(b.kind==='legacyFate'){
    g.mana-=2;const top=g.deck.splice(-Math.min(5,g.deck.length)).reverse();
    const [first,...rest]=b.mode.split(',').map(Number);
    inHand(g,top[first]);g.deck.push(...rest.map(i=>top[i]).reverse());
  }else if(b.kind==='legacySeal'){
    g.mana-=2;enemy[b.targetRow][b.targetSlot].seal={mode:b.mode};
  }else if(b.kind==='legacyHighMagic'){
    g.mana-=3;
    const dmg=6+3*Number(!!u.equipment?.includes('М-063'));
    if(b.targetRow==='ruler')hitRuler(r,p,b.target,dmg,map,{direct:true,magical:true});
    else if(b.targetRow==='building'){
      const object=enemy.buildings[b.targetSlot];object.hp-=dmg;if(object.hp<=0)destroyObject(enemy,b.targetSlot,r);
    }else directMagic(enemy,b.targetRow,b.targetSlot,dmg,map);
  }
}
export function payManaCards(g,spent){
  for(const row of rows)for(const u of g[row]){
    if(!sealed(u))continue;
    u.sealMana=(u.sealMana??0)+spent;
    u.sealsRemoved=Math.min(10,Math.floor(u.sealMana/2));
  }
}
export function prepareLegacyTurn(g){
  g.grimoireUsed=false;g.malkarionUsed=false;
  for(const {u} of army(g))u.wishUsed=false;
  const pending=g.phylacteries??=[];
  g.phylacteries=[];
  for(const u of pending){
    const slot=space(g,'front')[0];
    if(slot===undefined){g.phylacteries.push(u);continue;}
    g.front[slot]=u;u.hp=Math.min(u.maxHp,5);u.used=false;u.acted=false;
  }
}
export function endLegacyTurn(g){
  delete g.magicSilence;
  for(const {u} of army(g)){delete u.prison;delete u.seal;}
}

export function hypnosisChoices(r,p,map){
  return enemies(r,p).flatMap(({enemy,target})=>army(enemy.game).filter(({u})=>u.id!=='Ю-064'&&!immune(u,map)&&!unstoppable(u,map))
    .map(({u,row,slot})=>({kind:'legacyHypnosis',target,targetRow:row,targetSlot:slot,label:'Гипноз · '+name(map,u)})));
}




export function applyPositionMoves(g,mode){
  const positions=mode.split(',').map(pair=>pair.split('>').map(p=>p.split(':')));
  const moving=positions.map(([[row,slot]])=>g[row][+slot]);
  for(const [[row,slot]] of positions)g[row][+slot]=null;
  for(const [i,[,[row,slot]]] of positions.entries())g[row][+slot]=moving[i];
}
