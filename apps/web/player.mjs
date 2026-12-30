import {init,frameAt} from '../../packages/scenes/physics/ring-flow.mjs';
import {draw} from '../../packages/scenes/physics/draw.mjs';

const $=s=>document.querySelector(s);
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const clock=t=>[Math.floor(t/60),Math.floor(t%60)].map(n=>String(n).padStart(2,'0')).join(':');

export function makePlayer(previewPath,previewSeconds) {
  const canvas=$('canvas'), video=$('video'), seek=$('#seek'), toggle=$('#toggle');
  let state,position=0,playing=false,anchor,animation,preview=false,loop=false;
  let frames=0, hoverPlay=false, failed=false;
  const cache=new Map();
  function useFilm(){return preview && !failed;}
  function show(index) {
    const old=position;
    position=Math.min(frames-1,Math.max(0,index));
    if(!useFilm()){
      if(position<old) {
        const key=Math.floor(position/30)*30;
        state=structuredClone(cache.get(key)??cache.get(0));
      }
      const previousFrame=state.tick/(4*state.recipe.speed);
      for(let i=30*(Math.floor(previousFrame/30)+1);i<=position;i+=30) {
        if(!cache.has(i)) cache.set(i,structuredClone(frameAt(state,i)));
        state=structuredClone(cache.get(i));
      }
      state=frameAt(state,position);
      draw(state,canvas);
    }
    $('#clock').value=clock(position/30);
    seek.value=position;
    seek.setAttribute('aria-valuetext','Кадр '+(position+1)+' из '+frames);
    seek.style.setProperty('--progress',position/(frames-1)*100+'%');
  }
  function jump(index){
    show(index);
    if(useFilm() && (position || video.readyState)) {
      if(!video.hasAttribute('src')) video.src=previewPath();
      video.currentTime=position/30;
    }
  }
  function animate(now){
    if(!playing) return;
    let i=useFilm()?Math.floor(video.currentTime*30):Math.max(0,Math.floor((now-anchor)*.03));
    if(i>=frames && !loop) {jump(frames-1);play(false);return;}
    if(i>=frames && useFilm()) video.currentTime=(i%frames)/30;
    if(i%frames!==position) show(i%frames);
    animation=requestAnimationFrame(animate);
  }
  function play(value) {
    cancelAnimationFrame(animation);
    if(value && position===frames-1) jump(0);
    playing=value;
    toggle.setAttribute('aria-label',playing?'Пауза':'Воспроизвести');
    toggle.title=toggle.getAttribute('aria-label');
    toggle.querySelector('use').setAttribute('href',playing?'#pause':'#play');
    if(!playing) {video.pause();return;}
    anchor=performance.now()-position*1000/30;
    if(useFilm()) {
      if(!video.hasAttribute('src')) video.src=previewPath();
      video.play().catch(e=>{if(e.name==='NotAllowedError') play(false);});
    }
    animation=requestAnimationFrame(animate);
  }
  function set(recipe,asPreview,restart=false) {
    const resume=restart?!reduced.matches:playing;
    play(false);preview=asPreview;hoverPlay=false;position=0;
    state=init(recipe);cache.clear();cache.set(0,structuredClone(state));
    frames=(preview?previewSeconds:recipe.durationSec)*30;
    seek.max=frames-1;$('#end').textContent=clock(frames/30);
    video.hidden=true;canvas.hidden=false;
    if(video.hasAttribute('src')){video.removeAttribute('src');video.load();}
    draw(state,canvas);show(0);
    if(!preview && resume) play(true);
  }
  video.onloadeddata=()=>{ if(useFilm()){canvas.hidden=true;video.hidden=false;} };
  video.onended=()=>{if(useFilm()){play(false);show(frames-1);}};
  video.onerror=()=>{
    if(!useFilm() || !video.hasAttribute('src'))return;
    failed=true;video.hidden=true;canvas.hidden=false;
    show(position);play(playing);
  };
  $('.stage').onpointerenter=e=>{
    if(preview && !playing && !reduced.matches && e.pointerType==='mouse') {hoverPlay=true;play(true);}
  };
  $('.stage').onpointerleave=()=>{if(hoverPlay){hoverPlay=false;play(false);}};
  toggle.onclick=$('.stage').onclick=()=>{hoverPlay=false;play(!playing);};
  $('#start').onclick=()=>{jump(0);play(playing);};
  seek.oninput=()=>{play(false);jump(Number(seek.value));};
  $('#back').onclick=()=>{play(false);jump(position-1);};
  $('#forth').onclick=()=>{play(false);jump(position+1);};
  $('#looping').onclick=()=>{
    video.loop=loop=!loop;
    $('#looping').setAttribute('aria-pressed',String(loop));
  };
  $('#expand').onclick=async()=>{
    if(document.fullscreenElement) await document.exitFullscreen();
    else await $('.player').requestFullscreen();
  };
  $('#expand').hidden=!document.fullscreenEnabled;
  for(const b of document.querySelectorAll('#view button')) b.onclick=()=>{
    for(const child of b.parentElement.children)child.setAttribute('aria-pressed',String(b===child));
    $('.stage').classList.toggle('shorts',b===b.parentElement.lastElementChild);
  };
  document.addEventListener('visibilitychange',()=>{if(document.hidden)play(false);});
  reduced.addEventListener('change',()=>{if(reduced.matches) play(false);});
  return {set,pause:()=>play(false)};
}
