import { geometry as g } from '../../contracts/recipe.mjs';

const sprites = new Map();
function bead(color) {
  if (sprites.has(color)) return sprites.get(color);
  if(sprites.size>=32) sprites.clear();
  const el=typeof document==='undefined' ? new OffscreenCanvas(80,80) : document.createElement('canvas');
  el.width=el.height=80;
  const c=el.getContext('2d');
  c.translate(40,40);
  c.scale(2,2);
  const r=g.radius;
  c.beginPath(); c.arc(0,0,r,0,Math.PI*2);
  c.fillStyle=color; c.fill();
  const gloss=c.createRadialGradient(-5,-6,0,-3,-5,22);
  gloss.addColorStop(0,'#ffffff8a');
  gloss.addColorStop(0.35,'#ffffff18');
  gloss.addColorStop(0.62,'#00000000');
  gloss.addColorStop(0.88,'#13063544');
  gloss.addColorStop(1,'#ffffff55');
  c.fillStyle=gloss; c.fill();
  c.beginPath(); c.ellipse(-5,-7,4.1,2.1,-.58,0,Math.PI*2);
  c.fillStyle='#ffffff86'; c.fill();
  sprites.set(color,el);
  return el;
}

export function draw(state,canvas) {
  const c=canvas.getContext('2d',{alpha:false});
  c.setTransform(canvas.width/1080,0,0,canvas.height/960,0,0);
  c.fillStyle=state.recipe.palette[0];
  c.fillRect(0,0,1080,960);
  c.translate(g.cx,g.cy);
  const ring=(r,from,to,color,width)=>{
    c.beginPath(); c.arc(0,0,r,from,to); c.strokeStyle=color; c.lineWidth=width; c.stroke();
  };
  const full=Math.PI*2;
  ring(g.outer,0,full,'#e2e5ec',4);
  c.lineCap='round';
  const a=state.angle+state.half, b=state.angle+full-state.half;
  const metal=c.createLinearGradient(0,-g.ring,0,g.ring);
  metal.addColorStop(0,'#b4b6c1'); metal.addColorStop(.55,'#737786'); metal.addColorStop(1,'#a8aab3');
  ring(g.ring,a,b,metal,g.stroke);
  ring(g.ring,a,a+.067,'#f1f3ff',g.stroke);
  ring(g.ring,b-.067,b,'#f1f3ff',g.stroke);
  for (const ball of state.balls) {
    c.drawImage(bead(state.recipe.palette[ball.color]),ball.x-20,ball.y-20,40,40);
  }
  c.resetTransform();
}
