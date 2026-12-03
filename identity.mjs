// Explicit known races; unknown identities are not counted as distinct races.
const groups={human:[1,2,4,5,6,7,8,9,19,21,24,25,26,27,28,29,37,38],elf:[3,39,63],fish:[10,11,30,31,41],dryad:[12,13,32],goblin:[17],orc:[18,22],dwarf:[20],red_dwarf:[23],ent:[42]};
const races=new Map(Object.entries(groups).flatMap(([race,ids])=>ids.map(n=>['Ю-'+String(n).padStart(3,'0'),race])));
export const raceOf=id=>races.get(id);
export const protectedPair=(r,a,b)=>a!==b&&(r.pacts||[]).some(z=>z.expires>r.round&&((z.a===a&&z.b===b)||(z.a===b&&z.b===a)));
