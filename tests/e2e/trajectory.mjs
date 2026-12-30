import {init,frameAt} from '../../packages/scenes/physics/ring-flow.mjs';

export async function trajectory(recipe) {
  const count=recipe.durationSec*recipe.fps, s=init(recipe);
  const values=new Float64Array(count*(s.balls.length*4+1));
  let j=0;
  for(let i=0;i<count;i++) {
    frameAt(s,i);
    values[j++]=s.angle;
    for(const b of s.balls){
      values[j++]=b.x; values[j++]=b.y; values[j++]=b.vx; values[j++]=b.vy;
    }
  }
  const bytes=new Uint8Array(await crypto.subtle.digest('SHA-256',values));
  return {frames:count,balls:s.balls.length,exits:s.exits,entries:s.entries,illegal:s.illegal,
    sha256:Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')};
}
