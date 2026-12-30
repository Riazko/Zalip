import { validateRecipe, dt, geometry as g } from '../../contracts/recipe.mjs';

const tau = 2 * Math.PI, D = 2 * g.radius, lip = g.radius + g.stroke / 2;
const side = 28;
// Quantize transcendental inputs before they enter the collision solver.
// Direct sqrt avoids implementation-dependent hypot rounding at grazing contacts.
const sin = angle => Math.round(Math.sin(angle)*1e9)/1e9;
const cos = angle => Math.round(Math.cos(angle)*1e9)/1e9;
const length = (x,y) => Math.sqrt(x*x+y*y);
function randomSource(seed) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

export function init(input) {
  const recipe = structuredClone(validateRecipe(input));
  const { ballCount, gapDegrees, direction } = recipe.params;
  const rand = randomSource(recipe.seed), sign = direction === 'clockwise' ? 1 : -1;
  const balls = [];
  for (let i = 0; i < ballCount; i++) {
    const outside = i % 3 === 0;
    for (let attempt = 0; ; attempt++) {
      if (attempt > 5000) throw Error('Нет свободного места для шарика');
      const a = rand() * tau, c = cos(a), s = sin(a);
      const r = outside ? g.ring + lip + 4 + rand() * 91 : Math.sqrt(rand()) * (g.ring - lip - 3);
      const x = c * r, y = s * r;
      if (balls.some(b => (b.x-x)**2 + (b.y-y)**2 < (D+2)**2)) continue;
      const speed = sign * (310 + rand() * 220);
      balls.push({ x, y, vx: outside ? s*speed : rand()*680-340,
        vy: outside ? -c*speed : rand()*800-440, color: i%4+1, outside });
      break;
    }
  }
  const state = { recipe, balls, tick: -96, angle: 0, half: gapDegrees * Math.PI / 360,
    omega: sign * tau / 4.8, sign, heads: new Int16Array(side*side),
    next: new Int16Array(ballCount), exits: 0, entries: 0, illegal: 0 };
  // Pre-roll puts the flow in motion before frame 0, without a jump at playback.
  while (state.tick < 0) step(state, dt);
  state.exits = state.entries = state.illegal = 0;
  return state;
}

function contacts({balls, heads, next}, bounce) {
  heads.fill(-1);
  for (let i=0; i<balls.length; i++) {
    const a=balls[i];
    const cell = Math.floor(a.x/D+14) + side*Math.floor(a.y/D+14);
    for (let row=cell-side; row<=cell+side; row+=side) {
      for (let k=row-1; k<=row+1; k++) for (let j=heads[k]; j>=0; j=next[j]) {
        const b=balls[j], dx=a.x-b.x, dy=a.y-b.y, d2=dx*dx+dy*dy;
        if (d2 >= D*D || !d2) continue;
        const d=Math.sqrt(d2), nx=dx/d, ny=dy/d, shift=(D-d)*0.5;
        a.x+=shift*nx; a.y+=shift*ny; b.x-=shift*nx; b.y-=shift*ny;
        const v=(a.vx-b.vx)*nx+(a.vy-b.vy)*ny;
        if (v>=0) continue;
        const impulse=-(1+bounce)*v/2;
        a.vx+=impulse*nx; a.vy+=impulse*ny; b.vx-=impulse*nx; b.vy-=impulse*ny;
      }
    }
    next[i]=heads[cell]; heads[cell]=i;
  }
}

function reflect(b, nx, ny, depth, ux=0, uy=0) {
  b.x+=nx*depth; b.y+=ny*depth;
  const v=(b.vx-ux)*nx+(b.vy-uy)*ny;
  if (v<0) { b.vx-=1.86*v*nx; b.vy-=1.86*v*ny; }
}

function walls(s,b,gate) {
  const d=length(b.x,b.y);
  if (d>g.outer-g.radius-2) {
    reflect(b,-b.x/d,-b.y/d,d-g.outer+g.radius+2);
    return;
  }
  const dr=d-g.ring;
  if (Math.abs(dr)>=lip) return;
  if (b.x*gate.x+b.y*gate.y<=d*gate.cos) {
    const side=dr<0 ? -1 : 1;
    reflect(b,side*b.x/d,side*b.y/d,lip-Math.abs(dr));
  } else {
    // Collision with a rounded end uses the end's velocity in world space.
    for (const end of gate.ends) {
      const dx=b.x-end.x, dy=b.y-end.y, len=length(dx,dy);
      if (len<lip && len>0) reflect(b,dx/len,dy/len,lip-len,-s.omega*end.y,s.omega*end.x);
    }
  }
}

export function step(s, seconds=dt) {
  if (seconds!==dt) throw RangeError('Шаг должен равняться 1/120 с');
  s.tick++;
  s.angle = 1.0 + s.omega*s.tick*dt;
  const gate={x:cos(s.angle),y:sin(s.angle),cos:cos(s.half),
    ends:[s.angle-s.half,s.angle+s.half].map(a=>({x:g.ring*cos(a), y:g.ring*sin(a)}))};
  for (const b of s.balls) {
    const d=length(b.x,b.y) || 1, nx=b.x/d, ny=b.y/d;
    if (b.outside) {
      // The annulus lifts balls against gravity. A radial bias at the top feeds them back in.
      const tangential=3.1*(s.sign*425 - (b.vx*ny-b.vy*nx));
      const radial=-1240 + 1490*ny - 1.2*(b.vx*nx+b.vy*ny);
      b.vx+=dt*(nx*radial+ny*tangential);
      b.vy+=dt*(ny*radial-nx*tangential);
    } else {
      b.vy+=dt*1160;
      // Lift from the rotating drum keeps the bed moving through every revolution.
      if (d>g.ring-54 && b.y>40) {
        const drive=(s.sign*540+b.vx*ny-b.vy*nx)*1.95;
        b.vx-=ny*drive*dt; b.vy+=nx*drive*dt;
      }
    }
    const speed=length(b.vx,b.vy);
    if (speed>930) { b.vx*=930/speed; b.vy*=930/speed; }
    b.x+=b.vx*dt; b.y+=b.vy*dt;
  }
  for (let pass=0; pass<3; pass++) {
    contacts(s,pass===0 ? 0.93 : 0.2);
    for (const b of s.balls) walls(s,b,gate);
  }
  for (const b of s.balls) {
    const d=length(b.x,b.y), out=d>=g.ring;
    if (out===b.outside) continue;
    if (b.x*gate.x+b.y*gate.y<d*gate.cos) s.illegal++;
    if (out) s.exits++; else s.entries++;
    b.outside=out;
  }
  return s;
}

export function frameAt(state, frame) {
  if (!Number.isInteger(frame) || frame<0 || frame>=state.recipe.fps*state.recipe.durationSec) throw RangeError('frame');
  const tick=frame*(4*state.recipe.speed);
  if (state.tick>tick) state=init(state.recipe);
  while (state.tick<tick) step(state);
  return state;
}
