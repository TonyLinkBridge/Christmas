import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import artifact from '../dist/server/index.js';
import {connectDatabase} from '../scripts/sqlite-adapter.mjs';
const worker={fetch:(request,env)=>artifact.fetch(request,{...env,LOCAL_SQLITE:true})};
const origin='https://santa.example';
const roster=['Candy','Kimberley','Ceci','Ck','Queenie','Haley','Tracy','Tony','Joseph','Sunnie','Janice','Tina','卡罗','Alex','Mary Ann','小明'];
const nameTokens=new Map(),idTokens=new Map();let hostToken;
function remember(state){for(const member of state.members)if(nameTokens.has(member.name))idTokens.set(member.id,nameTokens.get(member.name));}
function request(body){
 let token=body?.id?idTokens.get(body.id):undefined;
 if(body?.action==='add'){if(!nameTokens.has(body.name))nameTokens.set(body.name,Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,'0')).join(''));token=nameTokens.get(body.name);if(body.name===roster[0]||body.name==='A'){body.isHost=true;hostToken=token;}}
 if(['start','next','reset','shuffle'].includes(body?.action))token=hostToken;
 return new Request(origin+'/api/exchange',{method:'POST',headers:{'Content-Type':'application/json',Origin:origin,...(token?{'x-participant-token':token}:{})},body:JSON.stringify(body)});
}
test('HTTP API persists a complete exchange, allows independent concurrent draws, and starts a fresh exchange',async()=>{
 const dir=mkdtempSync(join(tmpdir(),'santa-test-'));let db=connectDatabase(join(dir,'test.sqlite'));
 db.database.exec(readFileSync(new URL('../drizzle/0000_exchanges.sql',import.meta.url),'utf8'));
 try{
 let state=await(await worker.fetch(new Request(origin+'/api/exchange'),{DB:db})).json();
 const post=async(action,payload={})=>{const res=await worker.fetch(request({action,revision:state.revision,...payload}),{DB:db});const data=await res.json();if(data.state){state=data.state;remember(state);}return{status:res.status,...data};};
 assert.equal(state.members.length,0);for(const name of roster)assert.equal((await post('add',{name})).status,200);
 assert.equal((await post('start')).status,200);assert.equal(state.phase,'drawing');assert.equal(state.total,roster.length);assert.equal('assignments'in state,false);
 const revision=state.revision;
 const firstMembers=state.members.slice(0,3);
 const concurrent=await Promise.all(firstMembers.map(m=>worker.fetch(request({action:'draw',id:m.id,revision}),{DB:db})));
 assert.deepEqual(concurrent.map(r=>r.status),[200,200,200]);
 const results=await Promise.all(concurrent.map(r=>r.json()));
 const first=firstMembers[0],successful=results[0];
 db.database.close();db=connectDatabase(join(dir,'test.sqlite'));state=await(await worker.fetch(new Request(origin+'/api/exchange'),{DB:db})).json();
 assert.equal((await post('draw',{id:first.id})).recipient,successful.recipient);
 const all={};all[first.name]=successful.recipient;assert.equal((await post('finish',{id:first.id})).status,200);
 for(const m of state.members.filter(m=>!m.done)){const result=await post('draw',{id:m.id});assert.equal(result.status,200);all[m.name]=result.recipient;await post('finish',{id:m.id});}
 assert.equal(new Set(Object.values(all)).size,roster.length);for(const[giver,receiver]of Object.entries(all))assert.notEqual(giver,receiver);
 assert.equal(state.phase,'complete');assert.equal((await post('draw',{id:state.members[0].id})).status,400);assert.equal((await post('next')).status,200);assert.equal(state.round,2);assert.equal(state.members.length,0);
 }finally{db.database.close();rmSync(dir,{recursive:true,force:true});}
});
test('cross-origin and malformed requests fail; private configuration is absent from public assets',async()=>{
 const db=connectDatabase(':memory:');db.database.exec(readFileSync(new URL('../drizzle/0000_exchanges.sql',import.meta.url),'utf8'));
 try{
 const cross=new Request(origin+'/api/exchange',{method:'POST',headers:{Origin:'https://other.example','Content-Type':'application/json'},body:'{}'});assert.equal((await worker.fetch(cross,{DB:db})).status,403);assert.equal((await worker.fetch(request(null),{DB:db})).status,400);
 const script=await(await worker.fetch(new Request(origin+'/app.js'),{DB:db})).text();for(const name of['Janice','Tracy','Haley','Tina','Carlo','卡罗'])assert.equal(script.includes(name),false);
 assert.equal((await worker.fetch(new Request(origin+'/lib/exchange.mjs'),{DB:db})).status,404);assert.equal((await worker.fetch(new Request(origin+'/'),{DB:db})).status,200);
 }finally{db.database.close();}
});

test('HTTP API saves optional wishlists, persists edits and returns the matched wishlist on draw', async()=>{
 const dir=mkdtempSync(join(tmpdir(),'santa-wishlist-'));let db=connectDatabase(join(dir,'test.sqlite'));
 db.database.exec(readFileSync(new URL('../drizzle/0000_exchanges.sql',import.meta.url),'utf8'));
 try{
 let state=await(await worker.fetch(new Request(origin+'/api/exchange'),{DB:db})).json();
 const post=async(action,payload={})=>{const res=await worker.fetch(request({action,revision:state.revision,...payload}),{DB:db});const data=await res.json();if(data.state){state=data.state;remember(state);}return{status:res.status,...data};};
 assert.equal((await post('add',{name:'A'})).status,200);
 assert.equal((await post('add',{name:'B',wishlist:'书'.repeat(500)})).status,200);
 assert.equal(state.viewer.wishlist,'书'.repeat(500));
 const id=state.members[1].id;
 assert.equal((await post('edit',{id,name:'B',wishlist:'x'.repeat(501)})).status,400);
 const wishlistHtml='<p><strong>Coffee</strong></p><ul><li><a href="https://example.com/gift">Gift link</a></li></ul>'+(' '.repeat(2200));
 assert.equal((await post('edit',{id,name:'B',wishlist:'Coffee\nhttps://example.com/gift\nNo perfume',wishlistHtml})).status,200);
 assert.equal(state.viewer.wishlistHtml,wishlistHtml.trim());
 db.database.close();db=connectDatabase(join(dir,'test.sqlite'));
 state=await(await worker.fetch(new Request(origin+'/api/exchange',{headers:{'x-participant-token':idTokens.get(id)}}),{DB:db})).json();
 assert.equal(state.viewer.wishlist,'Coffee\nhttps://example.com/gift\nNo perfume');
 assert.equal((await post('start')).status,200);
 const result=await post('draw',{id:state.members[0].id});
 assert.equal(result.status,200);assert.equal(result.recipient,'B');
 assert.equal(result.recipientWishlist,'Coffee\nhttps://example.com/gift\nNo perfume');
 assert.equal((await post('draw',{id:state.members[0].id})).recipientWishlist,result.recipientWishlist);
 assert.equal(result.recipientWishlistHtml,wishlistHtml.trim());
 assert.equal((await post('edit',{id,name:'B',wishlist:'Changed'})).status,400);
 }finally{db.database.close();rmSync(dir,{recursive:true,force:true});}
});

test('reset is persisted atomically, clears locked pairings and rejects old requests',async()=>{
 const db=connectDatabase(':memory:');db.database.exec(readFileSync(new URL('../drizzle/0000_exchanges.sql',import.meta.url),'utf8'));
 try{
 let state=await(await worker.fetch(new Request(origin+'/api/exchange'),{DB:db})).json();
 const post=async(action,payload={})=>{const r=await worker.fetch(request({action,revision:state.revision,...payload}),{DB:db});const data=await r.json();if(data.state){state=data.state;remember(state);}return{status:r.status,...data};};
 for(const name of ['A','B'])assert.equal((await post('add',{name,wishlist:'Books',wishlistHtml:'<p>Books</p>'})).status,200);
 await post('start');await post('draw',{id:state.members[0].id});
 const oldRevision=state.revision;
 assert.equal((await post('reset')).status,200);
 assert.deepEqual(state,{round:1,phase:'setup',members:[],active:null,revision:oldRevision+1,total:0,viewer:null,eventKey:state.eventKey});
 const saved=await(await worker.fetch(new Request(origin+'/api/exchange'),{DB:db})).json();
 assert.deepEqual(saved,state);
 const privateState=JSON.parse(db.database.prepare('select data from exchanges').get().data);
 assert.deepEqual(privateState,{round:1,phase:'setup',members:[],assignments:{},active:null,resetMarker:state.eventKey});
 assert.equal((await post('add',{name:'Stale guest',revision:oldRevision})).status,409);
 assert.equal(state.members.length,0);
 }finally{db.database.close();}
});
