import test from "node:test";
import assert from "node:assert/strict";
import {fixMp4Duration} from "../kamera/mp4fix.js";
const mkbytes=(len,values={})=>{const b=new Uint8Array(len),d=new DataView(b.buffer);for(const [i,n] of Object.entries(values))d.setUint32(Number(i),n);return b;};
function box(name,...parts) {
 const n=8+parts.reduce((sum,p)=>sum+p.byteLength,0),b=new Uint8Array(n),d=new DataView(b.buffer);
 d.setUint32(0,n);b.set(new TextEncoder().encode(name),4);
 let off=8;for(const p of parts){b.set(p,off);off+=p.byteLength;}return b;
}
const ftyp=box("ftyp",mkbytes(8));
const makeMoov=duration=>box("moov",box("mvhd",mkbytes(32,{12:1000,16:duration})),
  box("trak",box("tkhd",mkbytes(32,{12:1})),box("mdia",box("mdhd",mkbytes(32,{12:1000})))),
  box("mvex",box("trex",mkbytes(24,{4:1,12:100}))));
const moof=box("moof",box("traf",box("tfhd",mkbytes(8,{4:1})),box("trun",mkbytes(8,{4:10}))));
function fixture(duration) {
 const payload=new Blob([new Uint8Array(4*1024*1024)]);
 const size=payload.size*32+8,mdataHead=mkbytes(8,{0:size});mdataHead.set(new TextEncoder().encode("mdat"),4);
 const raw=new Blob([ftyp,makeMoov(duration),moof,mdataHead,...Array(32).fill(payload)],{type:"video/mp4"});
 raw.arrayBuffer=async()=>{throw Error("Playback must not read the full recording into JS memory");};
 const slice=raw.slice.bind(raw);
 let bytesRead=0;
 raw.slice=(a,b)=>{const part=slice(a,b);const grab=part.arrayBuffer.bind(part);
   part.arrayBuffer=()=>{bytesRead+=part.size;assert.ok(part.size<=4*1024*1024);return grab();};
   return part;};
 return {raw,bytesRead:()=>bytesRead};
}
test("a large already-fixed MP4 is reused and its payload is not read",async()=>{
 const {raw,bytesRead}=fixture(2000);assert.equal(await fixMp4Duration(raw),raw);
 assert.ok(bytesRead()<1024);
});
test("repair reads metadata of a large legacy clip and keeps original sample bytes",async()=>{
 const {raw,bytesRead}=fixture(0);const out=await fixMp4Duration(raw);
 assert.ok(bytesRead()<1024);
 assert.equal(out.size,raw.size+16);
 const header=new DataView(await out.slice(0,128).arrayBuffer());
 assert.equal(header.getUint32(ftyp.length+8+8+16),1000);
 assert.equal(new Uint8Array(await out.slice(-1).arrayBuffer())[0],0);
});
