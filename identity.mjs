const cardId = (prefix, number) => prefix + '-' + String(number).padStart(3,'0');
const range = (first,last) => Array.from({length:last-first+1},(_,i)=>first+i);

const unitNumbers = {
  'Ю': range(1,84),
  'Р': [1,2,3,4,7,8,12,13,16,17,19,...range(21,28),...range(30,35),...range(37,48),61,62,...range(65,76)],
  'М': [...range(1,6),...range(21,28),...range(37,41),49,50,51,57,58,60,61,...range(75,84)]
};
const races = new Map(Object.entries(unitNumbers).flatMap(([prefix,ids])=>ids.map(n=>[cardId(prefix,n),'human'])));
const otherRaces = {
  elf:['Ю-003','Ю-039','Ю-063','М-025','М-037','М-057','М-058','М-061','Р-039','Р-044','Р-061'],
  fish:[10,11,30,31,41].map(n=>cardId('Ю',n)),
  dryad:['Ю-012','Ю-013','Ю-032','Ю-049'],
  ent:['Ю-042'],
  dwarf:['Ю-020','Ю-023','Ю-052','М-021','Р-041','Р-046','М-082'],
  goblin:['Ю-017','Ю-053'],
  orc:['Ю-018','Ю-022','Ю-050'],
  tiefling:['Ю-054','Ю-061','М-051'],
  undead:['Ю-014','Ю-034','Ю-062','T-10','T-14','T-16'],
  arachnid:['Ю-015','T-22'],
  wolf:['Ю-016','T-21'],
  nekker:['Ю-033','T-15'],
  leshen:['Ю-043'],
  griffin:['Ю-044','T-17'],
  troll:['Ю-045','T-18'],
  fiend:['Ю-056','T-19'],
  dragon:['Ю-059','T-20'],
  construct:['Ю-048','Ю-060','М-027','М-028','T-12','T-13'],
  djinn:['Ю-064'],
  divine:['Р-062'],
  elemental:range(1,9).map(n=>'T-'+n),
  illusion:['T-11']
};
for(const [race,ids] of Object.entries(otherRaces)) for(const id of ids) races.set(id,race);

const labels = {
  human:'Человек',elf:'Эльф',fish:'Рыболюд',dryad:'Дриада',ent:'Энт',
  dwarf:'Дварф',goblin:'Гоблин',orc:'Орк',tiefling:'Тифлинг',
  undead:'Нежить',arachnid:'Паук',wolf:'Волк',nekker:'Накер',leshen:'Леший',
  griffin:'Грифон',troll:'Тролль',fiend:'Бес',dragon:'Дракон',construct:'Конструкт',
  djinn:'Джинн',divine:'Божество',elemental:'Элементаль',illusion:'Иллюзия'
};
export const raceOf=id=>races.get(id);
export const raceName=id=>labels[raceOf(id)];
export const protectedPair=(r,a,b)=>a!==b&&(r.pacts||[]).some(z=>z.expires>r.round&&((z.a===a&&z.b===b)||(z.a===b&&z.b===a)));
