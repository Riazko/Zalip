import {validateRecipe} from '../../packages/contracts/recipe.mjs';

export const sets=[
  ['Конфетти','#FF487A','#36D9FF','#FFCE43','#64F29D'],
  ['Мята и роза','#74FFAB','#FF649A','#B1FFD9','#E83B89'],
  ['Прибой','#26C3ED','#8179FF','#83F6EF','#E5F4FF'],
  ['Закат','#FF784F','#FFC857','#FF466C','#FFE3B5'],
  ['Сирень','#CC92FF','#6C8CFF','#FF72CE','#FFDEF6']
];

export function createEditor(original,stored) {
  let current=structuredClone(validateRecipe(original));
  try{current=structuredClone(validateRecipe(stored));}catch{/* missing or obsolete draft */}
  const history=[];
  function change(patch,remember=true) {
    const next=validateRecipe({...current,...patch,params:{...current.params,...patch.params}});
    if(JSON.stringify(next)===JSON.stringify(current))return false;
    if(remember) {
      history.push(current);
      if(history.length>50)history.shift();
    }
    current=structuredClone(next);
    return true;
  }
  return {
    get value(){return structuredClone(current);},
    get canUndo(){return history.length>0;},
    get isBase(){return JSON.stringify(current)===JSON.stringify(original);},
    change,
    undo(){if(!history.length)return false;current=history.pop();return true;},
    reset(){return change(original);},
    shuffle(){
      const n=crypto.getRandomValues(new Uint32Array(3));
      return change({
        seed:n[0]===current.seed ? (current.seed+1)>>>0 : n[0],
        params:{ballCount:68+n[1]%41,gapDegrees:24+n[2]%25,
          direction:n[2]%2?'clockwise':'counterclockwise'}
      });
    }
  };
}
