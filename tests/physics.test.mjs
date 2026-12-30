import test from 'node:test';
import assert from 'node:assert/strict';
import recipe from '../content/ring-flow.json' with {type:'json'};
import {geometry, openingPx, validateRecipe} from '../packages/contracts/recipe.mjs';
import {init, frameAt, step} from '../packages/scenes/physics/ring-flow.mjs';

test('reject invalid format, step and unsafe opening',()=>{
  assert.ok(openingPx(recipe.params.gapDegrees)>geometry.radius*2+10);
  for(const patch of [{fps:60},{seed:-1},{durationSec:61},{durationSec:4},{sceneVersion:1},
    {params:{...recipe.params,gapDegrees:6}},{params:{...recipe.params,ballCount:129}}])
    assert.throws(()=>validateRecipe({...recipe,...patch}),RangeError);
  const a=init(recipe);
  assert.throws(()=>step(a,1/30),RangeError);
  assert.throws(()=>frameAt(a,1290),RangeError);
});
test('5s is exactly the first 150 states of 43s, also after a backward seek',()=>{
  const short=init({...recipe,durationSec:5}),long=init(recipe);
  for(let i=0;i<150;i++){
    assert.deepEqual(frameAt(short,i).balls,frameAt(long,i).balls);
    assert.equal(short.tick,i*4);
    assert.equal(short.angle,long.angle);
  }
  assert.deepEqual(frameAt(short,11).balls,frameAt(init(recipe),11).balls);
  assert.notDeepEqual(init({...recipe,seed:123}).balls,init(recipe).balls);
});
for (const n of [88,128]) test('continuous circulation and repeatability for '+n+' balls',()=>{
  const variant={...recipe,params:{...recipe.params,ballCount:n}};
  const a=init(variant), b=init(variant);
  let minSpeed=Infinity, insideMin=n, insideMax=0, events=0;
  for(let i=0;i<1290;i++) {
    frameAt(a,i);frameAt(b,i);
    assert.deepEqual(a.balls,b.balls);
    assert.equal(a.illegal,0);
    const inside=a.balls.filter(x=>!x.outside).length;
    insideMin=Math.min(insideMin,inside); insideMax=Math.max(insideMax,inside);
    let sum=0;
    for(const ball of a.balls) {
      assert.ok(Math.hypot(ball.x,ball.y)<=geometry.outer-geometry.radius+.001);
      sum+=Math.hypot(ball.vx,ball.vy);
    }
    minSpeed=Math.min(minSpeed,sum/n);
    if(i===149) assert.ok(a.exits>0 && a.entries>0);
    if(i%150===149) {
      assert.ok(a.entries+a.exits>events);
      events=a.entries+a.exits;
    }
  }
  assert.ok(minSpeed>40 && insideMin>0 && insideMax<n);
  console.log({n,insideMin,insideMax,minSpeed,exits:a.exits,entries:a.entries,illegal:a.illegal});
});
