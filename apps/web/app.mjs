import {makePlayer} from './player.mjs';
import {sets,createEditor} from './model.mjs';
import {available,exportVideo} from '../../packages/export/job.mjs';

const $=s=>document.querySelector(s), all=s=>document.querySelectorAll(s);
const card=await (await fetch('/content/ready.json')).json();
const embedded=$('#embedded');
const offline=!!embedded;
let movieURL;
function embeddedMovie(){
  if(!movieURL){
    const data=Uint8Array.fromBase64?Uint8Array.fromBase64(embedded.textContent):
      Uint8Array.from(atob(embedded.textContent),c=>c.charCodeAt(0));
    if(data.length!==card.ready.bytes)throw Error('Повреждён встроенный ролик');
    movieURL=URL.createObjectURL(new Blob([data],{type:'video/mp4'}));
    embedded.remove();embedded.textContent='';
  }
  return movieURL;
}
const preview=()=>offline?embeddedMovie():'/samples/'+card.preview.file;
const player=makePlayer(preview,card.preview.duration);
const key='zalip:'+card.recipe.presetId;
function load(suffix) {try{return JSON.parse(localStorage.getItem(key+suffix));}catch{return null;}}
function store(suffix,data) {try{localStorage.setItem(key+suffix,JSON.stringify(data));return true;}catch{return false;}}
const model=createEditor(card.recipe,load(':draft'));
const status=$('#status'),link=$('#download'),create=$('#create'),progress=$('#progress');
const duration=$('#seconds'), settings=$('#settings'), validation=$('#validation');
let favorite=load(':favorite')===true, saved=true, route, task, support, readyTask;
const pressed=(el,yes)=>el.setAttribute('aria-pressed',String(yes));
const mb=n=>(n/1e6).toFixed(2).replace('.',',')+' МБ';
const editorPath='/scene/ring-flow-01';
const inEditor=()=>route===editorPath;
const address=path=>offline?'#'+path:path;
const currentPath=()=>offline?location.hash.slice(1)||'/':location.pathname;
const presetButtons=all('[data-sec]');
function setRoute(el,path) {el.dataset.route=path;el.href=address(path);}
for(const a of all('[data-route]')) setRoute(a,a.dataset.route);
function changeRoute(path) {
  history.pushState({from:route},'',address(path));
  openPage();scrollTo(0,0);
}
document.addEventListener('click',e=>{
  const a=e.target.closest('a[data-route]');
  if(!a || e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey)return;
  e.preventDefault();
  if(a.dataset.route!==route) changeRoute(a.dataset.route);
});
addEventListener('popstate',openPage);
$('#return').onclick=()=>history.state?.from?history.back():changeRoute('/');
$('#info').onclick=()=>$('dialog').showModal();
$('#close').onclick=()=>$('dialog').close();

function paintFavorite(){
  const b=$('#heartButton');
  pressed(b,favorite);b.title=favorite?'Убрать из избранного':'Добавить в избранное';
  b.setAttribute('aria-label',b.title);
  $('#count').hidden=$('#favoriteNote').hidden=!favorite;
  $('#favoriteNote').textContent=saved?'В избранном на этом устройстве':'В избранном до закрытия страницы';
}
$('#heartButton').onclick=()=>{
  favorite=!favorite;saved=store(':favorite',favorite);paintFavorite();
  if(route==='/favorites')openPage();
};

function showSpec(){
  const r=inEditor()?model.value:card.recipe;
  $('#spec').textContent=r.width+' × '+r.height+' · '+r.fps+' кадр/с · '+r.durationSec+' с · Без звука'
    +(inEditor()?'':' · '+mb(card.ready.bytes));
}
function resetResult(){
  if(link.href)URL.revokeObjectURL(link.href);
  link.removeAttribute('href');delete link.dataset.stats;
  link.hidden=true;create.hidden=false;
  status.textContent='';
}
function controls(){
  settings.disabled=!!task;
  $('#undoButton').disabled=!!task||!model.canUndo;
  $('#restore').disabled=!!task||(model.isBase&&!validation.textContent);
  create.disabled=!task&&(support===false||!!validation.textContent||!!readyTask);
  $('#getOriginal').disabled=!!task||!!readyTask;
  $('#ready').disabled=!!readyTask;
  progress.hidden=!task;
  create.classList.toggle('busy',!!task);
  create.querySelector('span').textContent=task?'Отменить':support===false?'Экспорт недоступен':'Создать MP4';
}
function paintEditor(){
  const r=model.value;
  duration.value=r.durationSec;
  for(const b of presetButtons)pressed(b,Number(b.dataset.sec)===r.durationSec);
  for(const id of ['speed','gapDegrees','ballCount']){
    const value=id==='speed'?r.speed:r.params[id];
    $('#'+id).value=value;
    $('#'+id+'Value').value=String(value).replace('.',',')+({speed:'×',gapDegrees:'°',ballCount:''})[id];
  }
  for(const b of all('[data-dir]')) pressed(b,b.dataset.dir===r.params.direction);
  all('#palettes button').forEach((b,i)=>pressed(b,sets[i].slice(1).every((c,j)=>c===r.palette[j+1])));
  all('#picks input').forEach((b,i)=>b.value=r.palette[i+1]);
  validation.textContent='';controls();showSpec();
}
function edit(fn) {
  if(task)return;
  try {
    const changed=fn();
    if(changed){
      store(':draft',model.value);
      resetResult();
      player.set(model.value,false);
    }
    paintEditor();
    if(support===false)status.textContent='Этот браузер не кодирует H.264. Можно скачать исходный ролик ниже.';
  }catch{
    resetResult();
    validation.textContent='Выбери четыре разных цвета, достаточно ярких на чёрном фоне.';
    controls();
  }
}
function dots(el,colors) {
  for(const color of colors){
    const dot=document.createElement('i');dot.style.backgroundColor=color;el.append(dot);
  }
}
dots($('#colors'),card.recipe.palette.slice(1));
for(const [title,...colors] of sets){
  const b=document.createElement('button');
  b.setAttribute('aria-label',title);b.title=title;dots(b,colors);
  b.onclick=()=>edit(()=>model.change({palette:['#000000',...colors]}));
  $('#palettes').append(b);
}
for(let i=1;i<=4;i++) {
  const b=document.createElement('input');b.type='color';b.setAttribute('aria-label','Цвет '+i);
  b.onchange=()=>edit(()=>model.change({palette:['#000000',...Array.from(all('#picks input'),x=>x.value.toUpperCase())]}));
  $('#picks').append(b);
}
for(const button of [$('#more'),$('#custom')]){
  const panel=$('#'+button.getAttribute('aria-controls'));
  button.onclick=()=>{panel.hidden=!panel.hidden;button.setAttribute('aria-expanded',String(!panel.hidden));};
}
for(const b of presetButtons) b.onclick=()=>edit(()=>model.change({durationSec:Number(b.dataset.sec)}));
for(const b of all('[data-dir]')) b.onclick=()=>edit(()=>model.change({params:{direction:b.dataset.dir}}));
duration.oninput=()=>{
  if(duration.validity.valid)edit(()=>model.change({durationSec:duration.valueAsNumber}));
  else {
    resetResult();validation.textContent='Введи целое число от 5 до 60 секунд.';controls();
  }
};
for(const id of ['ballCount','gapDegrees','speed']){
  const input=$('#'+id);let moving=false;
  input.oninput=()=>{
    const n=input.valueAsNumber;
    edit(()=>model.change(id==='speed'?{speed:n}:{params:{[id]:n}},!moving));
    moving=true;
  };
  input.onchange=()=>moving=false;
}
$('#random').onclick=()=>edit(model.shuffle);
$('#undoButton').onclick=()=>edit(model.undo);
$('#restore').onclick=()=>edit(model.reset);

function openPage(){
  route=currentPath();
  const editing=inEditor(), empty=route==='/favorites'&&!favorite, license=route==='/license';
  if(!editing && task)task.abort();
  readyTask?.abort();
  player.pause();
  $('main').hidden=empty||license;
  $('#empty').hidden=!empty;$('#license').hidden=!license;
  $('#editor').hidden=$('#editorTop').hidden=!editing;
  $('#original').hidden=$('#catalogTop').hidden=editing;
  $('#getOriginal').hidden=!editing;
  document.body.classList.toggle('editing',editing);
  for(const a of all('nav a'))a.toggleAttribute('aria-current',a.dataset.route===route);
  if(editing)setRoute($('#goBack'),history.state?.from==='/favorites'?'/favorites':'/');
  document.title=(license?'Условия использования':empty?'Избранное':editing?'Настроить фон':'Через прорезь')+' · Залип';
  if(empty||license)return;
  status.textContent='';paintFavorite();paintEditor();
  player.set(editing?model.value:card.recipe,!editing,true);
  if(editing)available().then(value=>{
    support=value;controls();
    if(!value && inEditor()) status.textContent='Этот браузер не кодирует H.264. Можно скачать исходный ролик ниже.';
  });
}

function downloadUrl(url,file){
  const a=document.createElement('a');
  a.href=url;a.download=file;
  document.body.append(a);a.click();a.remove();
}
async function readyDownload(){
  if(readyTask||task)return;
  const path='/samples/'+card.ready.file;
  if(offline){
    try {downloadUrl(embeddedMovie(),card.ready.file);}
    catch {status.textContent='Повреждён встроенный ролик. Скачай страницу заново.';}
    return;
  }
  const token=readyTask=new AbortController();controls();
  status.textContent='Получаем готовый файл…';
  try {
    const res=await fetch(path+'?download',{signal:token.signal});
    if(!res.ok || !res.headers.get('Content-Type')?.startsWith('video/mp4'))throw Error();
    const blob=await res.blob();
    if(blob.size!==card.ready.bytes)throw Error();
    if(crypto.subtle){
      const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer()));
      if(Array.from(digest,x=>x.toString(16).padStart(2,'0')).join('')!==card.ready.sha256)throw Error();
    }
    token.signal.throwIfAborted();
    const src=URL.createObjectURL(blob);
    downloadUrl(src,card.ready.file);setTimeout(()=>URL.revokeObjectURL(src),60000);
    status.textContent='Если открылся плеер, выбери «Поделиться» → «Сохранить в Файлы».';
  }catch{
    if(!token.signal.aborted)status.textContent='Не удалось получить готовый файл. Повтори скачивание или создай свой MP4.';
  }finally{readyTask=null;controls();}
}
$('#ready').onclick=$('#getOriginal').onclick=readyDownload;

create.onclick=async()=>{
  if(task){task.abort();return;}
  if(readyTask||validation.textContent)return;
  const snapshot=model.value, started=performance.now(), controller=task=new AbortController();
  player.pause();resetResult();progress.value=0;controls();
  status.textContent='Проверяем кодирование. Оставь вкладку открытой.';
  try {
    const {blob,stats}=await exportVideo(snapshot,(i,n)=>{
      progress.value=100*i/n;
      create.querySelector('span').textContent='Отменить · '+Math.floor(progress.value)+'%';
      status.textContent='Готово '+i+' из '+n+' кадров. Оставь вкладку открытой.';
    },controller.signal);
    controller.signal.throwIfAborted();
    if(stats.illegal)throw Error('Проверка движения не пройдена.');
    link.download='zalip-ring-flow-'+snapshot.seed+'-'+snapshot.durationSec+'s-1080x960.mp4';
    link.href=URL.createObjectURL(blob);
    link.querySelector('span').textContent='Сохранить MP4 · '+mb(blob.size);
    link.dataset.stats=JSON.stringify({...stats,withCheckMs:Math.round(performance.now()-started)});
    link.hidden=false;create.hidden=true;status.textContent='';
  } catch(e) {
    if(inEditor())status.textContent=controller.signal.aborted?'Создание отменено. Настройки сохранены.':
      'Ошибка экспорта. '+e.message+' Попробуй ещё раз или сократи длительность.';
  } finally {task=null;controls();}
};
openPage();
