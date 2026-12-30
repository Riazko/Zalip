import test from 'node:test';
import {strict as assert} from 'node:assert';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {createEditor,sets} from '../apps/web/model.mjs';
import {validateRecipe} from '../packages/contracts/recipe.mjs';
import {init,frameAt} from '../packages/scenes/physics/ring-flow.mjs';
import {serve} from '../tools/server.mjs';
import {demux} from './e2e/inspect.mjs';
import card from '../content/ready.json' with {type:'json'};

const base=card.recipe;
test('stale drafts, editing, randomize, undo and reset leave the original intact',()=>{
  const copy=structuredClone(base);
  const editor=createEditor(base,{...base,sceneVersion:0});
  assert.deepEqual(editor.value,base);
  editor.change({speed:1.75,durationSec:43,palette:['#000000',...sets[1].slice(1)]});
  const old=editor.value;
  editor.shuffle();const first=editor.value;
  assert.notEqual(first.seed,base.seed);
  editor.shuffle();assert.notEqual(editor.value.seed,first.seed);
  editor.undo();assert.deepEqual(editor.value,first);
  assert.deepEqual(first.palette,old.palette);assert.equal(first.speed,1.75);assert.equal(first.durationSec,43);
  editor.reset();assert.deepEqual(editor.value,base);assert.deepEqual(base,copy);
});
test('reject unsafe palette, unsupported speeds, and invalid durations',()=>{
  for(const [, ...colors] of sets) validateRecipe({...base,palette:['#000000',...colors]});
  for(const patch of [{speed:1.3},{speed:0},{speed:'1'},{speed:2.5},{durationSec:5.5},{durationSec:61},
    {palette:[...base.palette.slice(0,4),'#111111']},{palette:[...base.palette.slice(0,4),base.palette[2]]}])
    assert.throws(()=>validateRecipe({...base,...patch}),RangeError);
});
test('frame time at each speed corresponds to an exact number of 120 Hz physics steps',()=>{
  const normal=frameAt(init(base),120);
  for(const speed of [.5,.75,1,1.25,1.5,1.75,2]){
    const state=frameAt(init({...base,speed}),80);
    assert.equal(state.tick,320*speed);
    if(speed===1.5)assert.deepEqual(state.balls,normal.balls);
  }
});
test('duration limits, both directions, gap and density limits preserve boundaries',()=>{
  for(const direction of ['clockwise','counterclockwise']) for(const ballCount of [60,128]) for(const gapDegrees of [12,56]){
    const speed=ballCount===128?2:.5;
    const r={...base,speed,durationSec:60,params:{direction,ballCount,gapDegrees}};
    const state=frameAt(init(r),1799);
    assert.equal(state.balls.length,ballCount);assert.equal(state.illegal,0);
    assert.equal(state.tick,1799*4*speed);
    assert.ok(state.balls.every(b=>Math.hypot(b.x,b.y)<=395.01));
    assert.deepEqual(frameAt(state,24).balls,frameAt(init(r),24).balls);
    assert.throws(()=>frameAt(state,1800));
  }
});
test('real preview is a bit-exact prefix of the ready file',()=>{
  function read(clip){
    const b=readFileSync('samples/'+clip.file);
    assert.equal(createHash('sha256').update(b).digest('hex'),clip.sha256);
    return demux(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),clip.duration).samples;
  }
  const short=read(card.preview),full=read(card.ready);
  assert.equal(full.length,900);assert.equal(short.length,150);
  for(let i=0;i<short.length;i++)assert.deepEqual(short[i],full[i]);
});
test('single range, suffix, HEAD, failed range and unavailable file',async()=>{
  const {server,url}=await serve();
  try{
    const path='/samples/'+card.ready.file, request=(route,options)=>fetch(url+route,options);
    const meta=await request(path+'?download',{method:'HEAD'});
    assert.equal(meta.status,200);assert.equal(meta.headers.get('Content-Type'),'video/mp4');
    assert.equal(meta.headers.get('Content-Disposition'),'attachment; filename="'+card.ready.file+'"');
    assert.equal(Number(meta.headers.get('Content-Length')),card.ready.bytes);
    const file=readFileSync('samples/'+card.ready.file);
    for(const [range,start,end] of [['0-15',0,15],['-64',file.length-64,file.length-1],[(file.length-512)+'-',file.length-512,file.length-1]]){
      const response=await request(path,{headers:{Range:'bytes='+range}});
      assert.equal(response.status,206);
      assert.equal(response.headers.get('Content-Range'),'bytes '+start+'-'+end+'/'+file.length);
      assert.deepEqual(Buffer.from(await response.arrayBuffer()),file.subarray(start,end+1));
    }
    for(const range of ['999999999-','1-0','-0','4-5,8-9'])assert.equal((await request(path,{headers:{Range:'bytes='+range}})).status,416);
    assert.equal((await request('/samples/unknown.mp4')).status,404);
    for(const route of ['/','/favorites','/license','/scene/ring-flow-01'])assert.equal((await request(route)).status,200);
  }finally{server.close();}
});
