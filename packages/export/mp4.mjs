// Minimal ISO BMFF writer for one CFR AVC track, one chunk and no B-frames.
// All times use fps ticks per second. Data are length-prefixed AVC, not Annex B.
const ascii = s => new TextEncoder().encode(s);
const zero = n => new Uint8Array(n);
const u16 = n => Uint8Array.of(n>>>8,n);
const u32 = n => Uint8Array.of(n>>>24,n>>>16,n>>>8,n);
function join(parts) {
  const dst=zero(parts.reduce((n,p)=>n+p.length,0));
  let pos=0;
  for (const p of parts) { dst.set(p,pos); pos+=p.length; }
  return dst;
}
function box(tag,...parts) {
  return join([u32(parts.reduce((n,p)=>n+p.length,8)),ascii(tag),...parts]);
}
const fullBox=(tag,flags,...bytes)=>box(tag,u32(flags),...bytes);
const identity=join([u32(65536),zero(12),u32(65536),zero(12),u32(1<<30)]);

export function mp4({width,height,fps}, avcC, samples) {
  const count=samples.length, keys=[], sizes=[];
  samples.forEach(({bytes,key,timestamp},i)=>{
    if (timestamp!==Math.round(i*1e6/fps)) throw Error('Пропуск или перестановка кадров AVC на позиции '+i);
    if (key) keys.push(u32(i+1));
    sizes.push(u32(bytes.byteLength));
  });
  if (!avcC || !samples[0].key) throw Error('Нет описания AVC или ключевого кадра');
  const ftyp=box('ftyp',ascii('isom'),u32(512),ascii('isomiso2avc1mp41'));
  const time=join([zero(8),u32(fps),u32(count)]);
  const mvhd=fullBox('mvhd',0,time,u32(65536),u16(256),zero(10),identity,zero(24),u32(2));
  const tkhd=fullBox('tkhd',7,zero(8),u32(1),zero(4),u32(count),zero(16),identity,u32(width<<16),u32(height<<16));
  const mdhd=fullBox('mdhd',0,time,u16(0x55c4),zero(2));
  const hdlr=fullBox('hdlr',0,zero(4),ascii('vide'),zero(12),ascii('VideoHandler\0'));
  const dref=fullBox('dref',0,u32(1),fullBox('url ',1));
  const avc=box('avc1',zero(6),u16(1),zero(16),u16(width),u16(height),u32(72<<16),u32(72<<16),
    zero(4),u16(1),zero(32),u16(24),u16(65535),box('avcC',avcC),box('pasp',u32(1),u32(1)));
  function movie(offset) {
    const stbl=box('stbl',
      fullBox('stsd',0,u32(1),avc),
      fullBox('stts',0,u32(1),u32(count),u32(1)),
      fullBox('stss',0,u32(keys.length),...keys),
      fullBox('stsc',0,u32(1),u32(1),u32(count),u32(1)),
      fullBox('stsz',0,u32(0),u32(count),...sizes),
      fullBox('stco',0,u32(1),u32(offset)));
    const minf=box('minf',fullBox('vmhd',1,zero(8)),box('dinf',dref),stbl);
    return box('moov',mvhd,box('trak',tkhd,box('mdia',mdhd,hdlr,minf)));
  }
  const header=movie(ftyp.length+movie(0).length+8);
  const length=samples.reduce((n,s)=>n+s.bytes.byteLength,8);
  return new Blob([ftyp,header,u32(length),ascii('mdat'),...samples.map(s=>s.bytes)],{type:'video/mp4'});
}
