import {encode} from './encode.mjs';

self.onmessage=async({data})=>{
  try {
    const {blob,stats}=await encode(data,(done,count)=>self.postMessage({done,count}));
    self.postMessage({blob,stats});
  } catch(e) { self.postMessage({error:e.message}); }
};
