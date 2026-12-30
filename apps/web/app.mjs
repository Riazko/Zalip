import { init, frameAt } from '../../packages/scenes/physics/ring-flow.mjs';
import { draw } from '../../packages/scenes/physics/draw.mjs';
import { encode, checkPlayback } from '../../packages/export/encode.mjs';

const base = await (await fetch('/content/ring-flow.json')).json();
const $ = s=>document.querySelector(s);
const recipe=structuredClone(base);
let state=init(recipe), position=0, playing=false, anchor=0, animation, task;
const canvas=$('canvas'), seek=$('#seek'), toggle=$('#toggle'), link=$('#download'), create=$('#create');
const clock=t=>'00:'+String(Math.floor(t)).padStart(2,'0');
const frames=()=>recipe.durationSec*recipe.fps;
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const cache=new Map();
$('#balls').textContent=recipe.params.ballCount;
$('#gap').textContent=recipe.params.gapDegrees+'°';
for(const color of recipe.palette.slice(1)) {
  const dot=document.createElement('i');
  dot.style.backgroundColor=color;
  $('#colors').append(dot);
}
function show(index) {
  position=Math.min(frames()-1,Math.max(0,index));
  if(position<state.tick/4) {
    const key=Math.floor(position/30)*30;
    state=cache.has(key) ? structuredClone(cache.get(key)) : init(recipe);
  }
  for(let i=30*(Math.floor(state.tick/120)+1);i<=position;i+=30) {
    state=frameAt(state,i);
    cache.set(i,structuredClone(state));
  }
  state=frameAt(state,position);
  draw(state,canvas);
  $('#clock').value=clock(position/recipe.fps);
  seek.value=position;
  seek.setAttribute('aria-valuetext','Кадр '+(position+1)+' из '+frames());
  seek.style.setProperty('--progress',position/(frames()-1)*100+'%');
}
function animate(now) {
  if(!playing) return;
  const i=Math.max(0,Math.floor((now-anchor)*recipe.fps/1000))%frames();
  if (i!==position) show(i);
  animation=requestAnimationFrame(animate);
}
function play(value) {
  playing=value;
  cancelAnimationFrame(animation);
  toggle.setAttribute('aria-label',playing?'Пауза':'Воспроизвести');
  toggle.title=toggle.getAttribute('aria-label');
  toggle.querySelector('use').setAttribute('href',playing?'#pause':'#play');
  if (playing) {
    anchor=performance.now()-position*1000/recipe.fps;
    animation=requestAnimationFrame(animate);
  }
}
function select(button) {
  for (const b of button.parentElement.children) b.setAttribute('aria-pressed',String(b===button));
}
function choose(button) {
  if(task) return;
  play(false);select(button);
  recipe.durationSec=Number(button.dataset.sec);
  state=init(recipe);cache.clear();
  seek.max=frames()-1;
  $('#end').textContent=clock(recipe.durationSec);
  $('#spec').textContent='1080 × 960 · 30 кадр/с · '+recipe.durationSec+' с · Без звука';
  $('#status').textContent='';
  if (link.href) URL.revokeObjectURL(link.href);
  link.removeAttribute('href'); link.hidden=true; create.hidden=false;
  show(0);play(!reduced.matches);
}
for (const b of document.querySelectorAll('#duration button')) b.onclick=()=>{
  if(Number(b.dataset.sec)!==recipe.durationSec) choose(b);
};
for (const b of document.querySelectorAll('#view button')) b.onclick=()=>{
  select(b);$('.stage').classList.toggle('shorts',b===b.parentElement.lastElementChild);
};
toggle.onclick=$('.stage').onclick=()=>play(!playing);
$('#start').onclick=()=>{show(0);play(playing);};
seek.oninput=()=>{play(false); show(Number(seek.value));};
$('#back').onclick=()=>{play(false);show(position-1);};
$('#forth').onclick=()=>{play(false);show(position+1);};
$('#expand').onclick=async()=>{
  if(document.fullscreenElement) await document.exitFullscreen();
  else await $('.player').requestFullscreen();
};
$('#expand').hidden=!document.fullscreenEnabled;
$('#info').onclick=()=>$('dialog').showModal();
$('#close').onclick=()=>$('dialog').close();
document.addEventListener('visibilitychange',()=>{if(document.hidden)play(false);});
reduced.addEventListener('change',()=>{if(reduced.matches) play(false);});
let tested=false;
create.onclick=async()=>{
  if (task) {task.abort();return;}
  const snapshot=structuredClone(recipe);
  const started=performance.now();
  task=new AbortController();
  play(false);
  const label=create.querySelector('span'), status=$('#status');
  create.classList.add('busy');
  label.textContent='Отменить';
  status.textContent='Проверяем кодирование. Оставь вкладку открытой.';
  for(const b of document.querySelectorAll('#duration button')) b.disabled=true;
  try {
    if(!tested && snapshot.durationSec>5) {
      const probe={...snapshot,durationSec:5};
      const sample=await encode(probe,undefined,task.signal);
      await checkPlayback(sample.blob,probe);
      tested=true;
    }
    const {blob,stats}=await encode(snapshot,(i,n)=>{
      label.textContent='Отменить · '+Math.floor(100*i/n)+'%';
      status.textContent='Готово '+i+' из '+n+' кадров. Оставь вкладку открытой.';
    },task.signal);
    await checkPlayback(blob,snapshot);
    task.signal.throwIfAborted(); tested=true;
    link.download='zalip-ring-flow-'+snapshot.durationSec+'s-1080x960.mp4';
    link.href=URL.createObjectURL(blob);
    link.querySelector('span').textContent='Сохранить MP4 · '+(blob.size/1e6).toFixed(1).replace('.',',')+' МБ';
    link.dataset.stats=JSON.stringify({...stats,withCheckMs:Math.round(performance.now()-started)});
    link.hidden=false; create.hidden=true;status.textContent='';
  } catch(e) {
    status.textContent=task.signal.aborted?'Создание отменено. Настройки сохранены.':'Ошибка экспорта. '+e.message+' Попробуй ещё раз.';
  } finally {
    create.classList.remove('busy');label.textContent='Создать MP4';
    for(const b of document.querySelectorAll('#duration button')) b.disabled=false;
    task=null;
  }
};
choose(document.querySelector('[data-sec="'+recipe.durationSec+'"]'));
