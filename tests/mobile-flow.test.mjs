import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import api from '../worker/exchange-api.mjs';
import {initialExchange,transition} from '../lib/exchange.mjs';
import {connectDatabase} from '../scripts/sqlite-adapter.mjs';
import {resolveAccess,rememberAccess,newAccessToken} from '../lib/browser-access.mjs';

const origin='https://santa.example';
function database(){const db=connectDatabase(':memory:');db.database.exec(readFileSync(new URL('../drizzle/0000_exchanges.sql',import.meta.url),'utf8'));return db;}
async function call(db,body,token){const response=await api(new Request(origin+'/api/exchange',{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',...(token?{'x-participant-token':token}:{})},...(body?{body:JSON.stringify(body)}:{})}),{DB:db});return{status:response.status,data:await response.json()};}

test('a phone remembers its identity; an explicit personal link overrides it safely',()=>{
 const data=new Map(),storage={getItem:key=>data.get(key),setItem:(key,value)=>data.set(key,value),removeItem:key=>data.delete(key)};
 const first=newAccessToken(),second=newAccessToken();assert.match(first,/^[a-f0-9]{64}$/);assert.notEqual(first,second);
 assert.equal(rememberAccess(first,storage),true);assert.equal(resolveAccess('',storage),first);
 assert.equal(resolveAccess('#p='+second,storage),second);assert.equal(resolveAccess('#p=wrong',storage),'');
 assert.equal(rememberAccess('',storage),true);assert.equal(resolveAccess('',storage),'');
 const blocked={getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');},removeItem(){throw new Error('blocked');}};
 assert.equal(resolveAccess('',blocked),'');assert.equal(resolveAccess('#p='+first,blocked),first);assert.equal(rememberAccess(first,blocked),false);
});

test('15 phones can join, draw and finish concurrently without duplicate matches or waiting',async()=>{
 const db=database(),tokens=Array.from({length:15},()=>newAccessToken());
 try{
  const joined=await Promise.all(tokens.map((token,index)=>call(db,{action:'add',revision:0,eventKey:'initial',name:`Guest ${index}`,wishlist:`Private wish ${index}`,isHost:index===0},token)));
  assert.deepEqual(joined.map(result=>result.status),Array(15).fill(200));
  let state=(await call(db,null,tokens[0])).data;assert.equal(state.total,15);
  const start=await call(db,{action:'start',revision:state.revision},tokens[0]);assert.equal(start.status,200);state=start.data.state;
  const ids=joined.map(result=>result.data.state.viewer.id),revision=state.revision;
  const draws=await Promise.all(ids.map((id,index)=>call(db,{action:'draw',id,revision},tokens[index])));
  assert.deepEqual(draws.map(result=>result.status),Array(15).fill(200));
  assert.equal(new Set(draws.map(result=>result.data.recipient)).size,15);
  draws.forEach((result,index)=>{assert.notEqual(result.data.recipient,`Guest ${index}`);assert.equal(result.data.state.viewer.drawn,true);assert.equal(result.data.state.active,null);});
  const saved=(await call(db,null,tokens[0])).data;
  const resumed=await call(db,{action:'draw',id:ids[0],revision:0},tokens[0]);assert.equal(resumed.status,200);assert.equal(resumed.data.recipient,draws[0].data.recipient);
  const finished=await Promise.all(ids.map((id,index)=>call(db,{action:'finish',id,revision:saved.revision},tokens[index])));
  assert.deepEqual(finished.map(result=>result.status),Array(15).fill(200));
  const complete=(await call(db,null,tokens[0])).data;assert.equal(complete.phase,'complete');assert.ok(complete.members.every(member=>member.done));
  const reopened=await call(db,{action:'result',id:ids[0],revision:complete.revision},tokens[0]);assert.equal(reopened.data.recipient,draws[0].data.recipient);
 }finally{db.database.close();}
});

test('participants self-select host permissions without gaining private wishlist access',async()=>{
 const db=database(),first=newAccessToken(),second=newAccessToken();
 try{
  let a=(await call(db,{action:'add',name:'A',wishlist:'Private A',revision:0,eventKey:'initial'},first)).data.state;
  const b=await call(db,{action:'add',name:'B',wishlist:'Private B',revision:a.revision,eventKey:'initial'},second);a=b.data.state;
  for(const action of ['start','reset','shuffle','next'])assert.equal((await call(db,{action,revision:a.revision},first)).status,403);
  assert.equal((await call(db,{action:'host',id:a.viewer.id,enabled:true,revision:a.revision},first)).status,403);
  const own=(await call(db,null,first)).data;
  const edited=await call(db,{action:'edit',id:own.viewer.id,name:'A',isHost:true,revision:own.revision},first);assert.equal(edited.data.state.viewer.isHost,false);
  const promoted=await call(db,{action:'host',id:own.viewer.id,enabled:true,revision:own.revision},first);assert.equal(promoted.status,200);assert.equal(promoted.data.state.viewer.isHost,true);
  const host=(await call(db,null,first)).data;assert.equal(host.viewer.wishlist,'Private A');assert.equal(JSON.stringify(host).includes('Private B'),false);
  assert.equal((await call(db,{action:'edit',id:b.data.state.viewer.id,name:'B',revision:host.revision},first)).status,403);
  assert.equal((await call(db,{action:'reissue',id:b.data.state.viewer.id,revision:host.revision},first)).status,400);
  const started=await call(db,{action:'start',revision:host.revision},first);assert.equal(started.status,200);
  const reset=await call(db,{action:'reset',revision:started.data.state.revision},first);assert.equal(reset.status,200);assert.equal(reset.data.state.viewer,null);
  assert.equal((await call(db,{action:'start',revision:reset.data.state.revision},first)).status,403);
  const stale=await call(db,{action:'add',name:'Old form',revision:reset.data.state.revision,eventKey:'initial'},second);assert.equal(stale.status,409);
  assert.equal((await call(db,null)).data.total,0);
 }finally{db.database.close();}
});

test('upgrading a legacy active turn preserves its fixed match and unlocks other phones',()=>{
 let state=initialExchange();for(const name of ['A','B','C'])state=transition(state,'add',{name}).state;
 state=transition(state,'start').state;const assignments=structuredClone(state.assignments);state.active=state.members[0].id;
 const next=transition(state,'draw',{id:state.members[1].id}).state;
 assert.equal(next.members[0].drawn,true);assert.equal(next.members[1].drawn,true);assert.equal(next.active,null);assert.deepEqual(next.assignments,assignments);
 assert.equal(transition(next,'finish',{id:next.members[0].id}).state.members[0].done,true);
});
