import {init,frameAt} from '../scenes/physics/ring-flow.mjs';
import {draw} from '../scenes/physics/draw.mjs';
import {mp4} from './mp4.mjs';

export const config={
  codec:'avc1.4d4028',width:1080,height:960,framerate:30,bitrate:2200000,
  hardwareAcceleration:'prefer-software',latencyMode:'realtime',avc:{format:'avc'}
};

export async function encode(input, progress=()=>{}, signal) {
  const started=performance.now(), state=init(input), recipe=state.recipe;
  const {width,height,fps,durationSec}=recipe, count=fps*durationSec;
  const canvas=typeof document==='undefined' ? new OffscreenCanvas(width,height) : document.createElement('canvas');
  canvas.width=width; canvas.height=height;
  if (!globalThis.VideoEncoder || !(await VideoEncoder.isConfigSupported(config)).supported)
    throw Error('Нужен браузер с кодированием H.264 через WebCodecs.');
  let avcC, failure, maxQueue=0, peakHeap=0;
  const samples=[];
  const measure=()=>{ peakHeap=Math.max(peakHeap,performance.memory?.usedJSHeapSize||0); };
  const encoder=new VideoEncoder({
    output(chunk,meta) {
      if (meta.decoderConfig?.description) {
        const d=new Uint8Array(meta.decoderConfig.description);
        if (avcC && (avcC.length!==d.length || avcC.some((x,i)=>x!==d[i]))) failure=Error('Изменился формат AVC');
        avcC=d;
      }
      const bytes=new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      samples.push({bytes,key:chunk.type==='key',timestamp:chunk.timestamp});
    },
    error(e) {failure=e;}
  });
  try {
    encoder.configure(config);
    const stamp=i=>Math.round(i*1e6/fps);
    for(let i=0;i<count;i++) {
      signal?.throwIfAborted();
      if (failure) throw failure;
      draw(frameAt(state,i),canvas);
      const frame=new VideoFrame(canvas,{timestamp:stamp(i),duration:stamp(i+1)-stamp(i)});
      try {encoder.encode(frame,{keyFrame:i%60===0});} finally {frame.close();}
      maxQueue=Math.max(maxQueue,encoder.encodeQueueSize);
      if (encoder.encodeQueueSize>=4) await encoder.flush();
      if (i%5===0) {measure(); progress(i+1,count);}
    }
    await encoder.flush();
    if (failure) throw failure;
    if (samples.length!==count) throw Error('Получено '+samples.length+' из '+count+' кадров');
    signal?.throwIfAborted();
    const blob=mp4(recipe,avcC,samples);
    measure(); progress(count,count);
    return {blob,stats:{elapsedMs:Math.round(performance.now()-started),peakJsHeapBytes:peakHeap||null,
      maxQueue,frames:count,bytes:blob.size,exits:state.exits,entries:state.entries,illegal:state.illegal}};
  } finally { if (encoder.state!=='closed') encoder.close(); }
}

export async function checkPlayback(blob,recipe) {
  const video=document.createElement('video');
  video.muted=true;
  const src=URL.createObjectURL(blob);
  try {
    await new Promise((ok,fail)=>{
      const timer=setTimeout(()=>fail(Error('Истекло время проверки MP4')),15000);
      video.onloadeddata=()=>{clearTimeout(timer);ok();};
      video.onerror=()=>{clearTimeout(timer);fail(Error('Браузер не открыл MP4'));};
      video.preload='auto'; video.src=src;
    });
    if (video.videoWidth!==recipe.width || video.videoHeight!==recipe.height ||
        Math.abs(video.duration-recipe.durationSec)>.001) throw Error('Неверные параметры MP4');
  } finally {video.removeAttribute('src');video.load();URL.revokeObjectURL(src);}
}
