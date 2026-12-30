export const geometry = Object.freeze({ radius: 16, ring: 274, stroke: 10, outer: 413, cx: 540, cy: 514 });
export const dt = 1 / 120;

export function openingPx(degrees) {
  return 2 * geometry.ring * Math.sin(degrees * Math.PI / 360) - geometry.stroke;
}

export function validateRecipe(r) {
  const expect = (test, key) => { if (!test) throw new RangeError('Недопустимый параметр ' + key); };
  const integer = (n, min, max) => Number.isInteger(n) && n >= min && n <= max;
  expect(r?.sceneId === 'ring-flow' && r.sceneVersion === 2 && r.schemaVersion === 1, 'scene');
  expect(r.presetId === 'ring-flow-01', 'presetId');
  expect(r.width === 1080 && r.height === 960 && r.fps === 30, 'format');
  expect(integer(r.seed, 0, 0xffffffff), 'seed');
  expect(integer(r.durationSec, 5, 60), 'durationSec');
  expect(typeof r.speed==='number' && integer(r.speed*4,2,8), 'speed');
  expect(Array.isArray(r.palette) && r.palette.length === 5 &&
    r.palette.every(c => /^#[0-9a-f]{6}$/i.test(c)) && new Set(r.palette.map(c=>c.toUpperCase())).size === 5, 'palette');
  expect(r.palette[0]==='#000000' && r.palette.slice(1).every(visibleOnBlack), 'contrast');
  const p = r.params;
  expect(integer(p?.ballCount, 60, 128), 'ballCount');
  expect(integer(p.gapDegrees, 12, 56) && openingPx(p.gapDegrees) >= 2 * geometry.radius + 10, 'gapDegrees');
  expect(['clockwise', 'counterclockwise'].includes(p.direction), 'direction');
  return r;
}

export function visibleOnBlack(hex) {
  const [r,g,b] = hex.slice(1).match(/../g).map(pair=>{
    const c = parseInt(pair,16)/255;
    return c<=.04045 ? c/12.92 : ((c+.055)/1.055)**2.4;
  });
  return .2126*r + .7152*g + .0722*b >= .1;
}
