import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import worker from '../dist/server/index.js';

const url='https://santa.example/music/LinkBridge.mp3';
const get=(headers={},method='GET')=>worker.fetch(new Request(url,{headers,method}),{});
test('built-in music is served without a database and supports browser byte ranges',async()=>{
 const full=await get();
 assert.equal(full.status,200);
 assert.equal(full.headers.get('content-type'),'audio/mpeg');
 assert.equal(full.headers.get('accept-ranges'),'bytes');
 const bytes=new Uint8Array(await full.arrayBuffer());
 assert.ok(bytes.length>100000);
 assert.deepEqual(bytes,new Uint8Array(await readFile(new URL('../public/music/LinkBridge.mp3',import.meta.url))));
 const partial=await get({Range:'bytes=0-31'});
 assert.equal(partial.status,206);
 assert.equal(partial.headers.get('content-range'),`bytes 0-31/${bytes.length}`);
 assert.deepEqual(new Uint8Array(await partial.arrayBuffer()),bytes.slice(0,32));
 const suffix=await get({Range:'bytes=-16'});
 assert.equal(suffix.status,206);
 assert.deepEqual(new Uint8Array(await suffix.arrayBuffer()),bytes.slice(-16));
 const tail=await get({Range:`bytes=${bytes.length-10}-`});
 assert.equal(tail.status,206);
 assert.deepEqual(new Uint8Array(await tail.arrayBuffer()),bytes.slice(-10));
 const head=await get({},'HEAD');
 assert.equal(head.status,200);
 assert.equal(Number(head.headers.get('content-length')),bytes.length);
 assert.equal((await head.arrayBuffer()).byteLength,0);
 for(const range of [`bytes=${bytes.length}-`,'bytes=5-1','bytes=-0']){
  const response=await get({Range:range});
  assert.equal(response.status,416);
  assert.equal(response.headers.get('content-range'),`bytes */${bytes.length}`);
 }
 for(const range of ['invalid','bytes=0-1,4-5'])assert.equal((await get({Range:range})).status,200);
});
