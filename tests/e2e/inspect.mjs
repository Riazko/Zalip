// Independent reader for the narrow single-chunk, non-fragmented MP4 profile used here.
function check(ok,what) {if(!ok) throw Error('MP4: '+what);}
export function demux(buffer,seconds) {
  const view=new DataView(buffer);
  const u32=i=>view.getUint32(i), u16=i=>view.getUint16(i);
  const bytes=(a,b)=>new Uint8Array(buffer,a,b-a);
  const four=i=>String.fromCharCode(...bytes(i,i+4));
  function boxes(parent,skip=0) {
    const found=[];
    let i=parent.start+skip;
    for(;i<parent.end;) {
      const size=u32(i);
      check(size>=8 && i+size<=parent.end,'invalid box at '+i);
      found.push({type:four(i+4),start:i+8,end:i+size});
      i+=size;
    }
    check(i===parent.end,'trailing data');
    return found;
  }
  function get(parent,name,skip=0) {
    const found=boxes(parent,skip).filter(b=>b.type===name);
    check(found.length===1,name);
    return found[0];
  }
  const root={start:0,end:buffer.byteLength}, movie=get(root,'moov'), media=get(root,'mdat');
  check(four(get(root,'ftyp').start)==='isom','container');
  const tracks=boxes(movie).filter(b=>b.type==='trak').map(b=>get(b,'mdia'));
  const types=tracks.map(t=>four(get(t,'hdlr').start+8));
  check(types.length===1 && types[0]==='vide','expected only video');
  const t=tracks[0], timing=get(t,'mdhd').start, scale=u32(timing+12), duration=u32(timing+16)/scale;
  const stbl=get(get(t,'minf'),'stbl'), entry=get(get(stbl,'stsd'),'avc1',8);
  const width=u16(entry.start+24),height=u16(entry.start+26);
  const ratio=get(entry,'pasp',78).start;
  const sar=u32(ratio)+':'+u32(ratio+4);
  const desc=get(entry,'avcC',78), config=bytes(desc.start,desc.end);
  const codec='avc1.'+[...config.slice(1,4)].map(b=>b.toString(16).padStart(2,'0')).join('');
  const times=get(stbl,'stts').start, n=u32(times+8), delta=u32(times+12);
  check(u32(times+4)===1 && !boxes(stbl).some(b=>b.type==='ctts'),'not CFR');
  check(duration===seconds && n===seconds*30 && scale/delta===30,'timing');
  check(width===1080 && height===960 && sar==='1:1','geometry');
  const ss=get(stbl,'stss').start, keys=new Set();
  for(let i=0;i<u32(ss+4);i++) keys.add(u32(ss+8+i*4)-1);
  const sizes=get(stbl,'stsz').start, offsets=get(stbl,'stco').start, chunks=get(stbl,'stsc').start;
  check(u32(offsets+4)===1 && u32(chunks+12)===n && u32(sizes+4)===0 && u32(sizes+8)===n,'sample counts');
  let offset=u32(offsets+8);
  check(offset===media.start,'chunk offset');
  const samples=[];
  for(let i=0;i<n;i++) {
    const size=u32(sizes+12+i*4);
    check(size>0 && offset+size<=media.end,'sample '+i);
    samples.push({type:keys.has(i)?'key':'delta',timestamp:Math.round(i*delta*1e6/scale),data:bytes(offset,offset+size)});
    offset+=size;
  }
  check(offset===media.end,'truncated media');
  return {config,samples,info:{container:'MP4',codec,width,height,sar,duration,fps:scale/delta,cfr:true,
    sampleCount:n,trackTypes:types,audioTracks:types.filter(x=>x==='soun').length,keyframes:keys.size,bytes:buffer.byteLength}};
}

function difference(a,b) {
  let total=0;
  for(let i=0;i<a.length;i+=4) total+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
  return total/(a.length*.75);
}
function surface(width,height) {
  const c=document.createElement('canvas');
  c.width=width;c.height=height;
  const ctx=c.getContext('2d',{alpha:false,willReadFrequently:true});
  return source=>{
    ctx.drawImage(source,0,0,width,height);
    return ctx.getImageData(0,0,width,height).data;
  };
}

export async function inspect(path,seconds) {
  const response=await fetch(path,{cache:'no-store'});
  check(response.ok,'fetch');
  const {config,samples,info}=demux(await response.arrayBuffer(),seconds);
  const seek=document.querySelector('#seek'), canvas=document.querySelector('canvas');
  check(Number(seek.max)+1===samples.length,'preview frame count');
  const small=surface(270,240), original=surface(1080,960);
  const controls=[0,1,15,Math.floor(samples.length/2),samples.length-22,samples.length-1];
  let previous,seen=0,sum=0,worst=0,leastMargin=Infinity,minChange=Infinity,failure;
  const full=[];
  const decoder=new VideoDecoder({
    error(e){failure=e;},
    output(frame) {
      try {
        const i=seen++;
        check(frame.timestamp===samples[i].timestamp,'PTS '+i);
        check(frame.displayWidth===info.width && frame.displayHeight===info.height,'decoded size');
        check(frame.format==='I420','unexpected pixel format '+frame.format);
        info.decodedFormat=frame.format;
        seek.value=i;
        seek.dispatchEvent(new Event('input'));
        const expected=small(canvas), actual=small(frame);
        const err=difference(expected,actual);
        worst=Math.max(worst,err);sum+=err;
        if (previous) {
          const vsPrevious=difference(previous,actual);
          leastMargin=Math.min(leastMargin,vsPrevious-err);
          minChange=Math.min(minChange,difference(previous,expected));
        }
        previous=expected;
        if (controls.includes(i)) {
          const a=original(canvas), b=original(frame);
          const mae=difference(a,b);
          let lit=0,energy=0;
          for(let k=0;k<b.length;k+=4) {
            if (Math.max(b[k],b[k+1],b[k+2])>100) lit++;
            energy+=b[k]+b[k+1]+b[k+2];
          }
          check(lit>40000 && energy>10000000 && mae<4,'full frame '+i);
          full.push({frame:i,mae:+mae.toFixed(5),litPixels:lit});
        }
      } catch(e) {failure??=e;} finally {frame.close();}
    }
  });
  const start=performance.now();
  decoder.configure({codec:info.codec,description:config,hardwareAcceleration:'prefer-software'});
  try {
    for(let i=0;i<samples.length;i++){
      decoder.decode(new EncodedVideoChunk(samples[i]));
      if (i%60===59 || i===samples.length-1) {
        await decoder.flush();
        if (failure) throw failure;
      }
    }
  } finally { if(decoder.state!=='closed')decoder.close(); }
  check(seen===samples.length,'decoded count');
  check(worst<3 && leastMargin>0 && minChange>0,'frame mismatch '+[worst,leastMargin,minChange]);
  return {...info,decodedFrames:seen,compareMs:Math.round(performance.now()-start),
    comparison:{resolution:'270x240',mae:+(sum/seen).toFixed(5),maxMae:+worst.toFixed(5),
      minMarginVsPrevious:+leastMargin.toFixed(5),minPreviewMotion:+minChange.toFixed(5),fullResolution:full}};
}
