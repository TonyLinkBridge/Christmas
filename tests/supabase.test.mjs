import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import api from '../worker/exchange-api.mjs';
import { createSupabaseStore } from '../lib/supabase-store.mjs';
import { proxyExchange } from '../lib/supabase-proxy.mjs';
import { connectDatabase } from '../scripts/sqlite-adapter.mjs';

test('Supabase storage preserves existing records and rejects stale revisions', async () => {
  let row;
  const calls=[];
  const store=createSupabaseStore('https://test.supabase.co', 'sb_secret_test', async (url, init) => {
    calls.push({url,init});
    assert.equal(init.headers.apikey,'sb_secret_test');
    assert.equal(init.headers.Authorization,undefined);
    const params=new URL(url).searchParams;
    if(init.method==='POST') {
      assert.equal(init.headers.Prefer,'resolution=ignore-duplicates,return=minimal');
      row ??= JSON.parse(init.body);
      return new Response(null,{status:201});
    }
    if(init.method==='PATCH') {
      if(params.get('revision')!==`eq.${row.revision}`)return Response.json([]);
      row={...row,...JSON.parse(init.body)};
      return Response.json([{id:row.id}]);
    }
    return Response.json([row]);
  });
  const original=await store.read();
  const updated={...original.state, round:2, assignments:{private:'pairing'}};
  assert.deepEqual(await Promise.all([store.save(updated,0),store.save(updated,0)]),[1,0]);
  assert.deepEqual(await store.read(),{state:updated,revision:1});
  assert.ok(calls.some(call=>call.init.method==='PATCH'&&call.url.includes('revision=eq.0')));
  const failed=createSupabaseStore('https://test.supabase.co','legacy',async()=>new Response('private diagnostic',{status:500}));
  await assert.rejects(failed.read(),/Exchange storage returned 500/);
});

test('website proxy preserves API behavior and blocks cross-site writes before forwarding', async () => {
  const db=connectDatabase(':memory:');
  db.database.exec(readFileSync(new URL('../drizzle/0000_exchanges.sql',import.meta.url),'utf8'));
  let forwarded=0;
  const fetcher=async(url,init)=>{
    forwarded++;
    assert.ok(init.headers.Authorization.startsWith('Bearer eyJ'));
    assert.equal(new URL(url).hostname,'galesfuiyiynbxsxzcse.supabase.co');
    return api(new Request('http://edge-runtime.internal/secret-santa-exchange',init),{DB:db,PUBLIC_ORIGIN:new URL(url).origin});
  };
  const origin='https://santa.example';
  const post=(body,headers={})=>new Request(origin+'/api/exchange',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json',...headers},body:JSON.stringify(body)});
  try {
    let response=await proxyExchange(new Request(origin+'/api/exchange'),fetcher);
    let state=await response.json();
    const tokens={A:'a'.repeat(64),B:'b'.repeat(64)};
    for(const name of ['A','B']) {
      response=await proxyExchange(post({action:'add',name,revision:state.revision,isHost:name==='A'},{'x-participant-token':tokens[name]}),fetcher);
      assert.equal(response.status,200);
      state=(await response.json()).state;
    }
    response=await proxyExchange(post({action:'start',revision:state.revision},{'x-participant-token':tokens.A}),fetcher);
    state=(await response.json()).state;
    assert.equal(state.phase,'drawing');
    assert.equal('assignments' in state,false);
    response=await proxyExchange(post({action:'draw',id:state.members[0].id,revision:state.revision},{'x-participant-token':tokens.A}),fetcher);
    const result=await response.json();
    assert.equal(result.recipient,'B');
    assert.equal(response.headers.get('cache-control'),'no-store, private');
    const count=forwarded;
    assert.equal((await proxyExchange(post({}, {Origin:'https://other.example'}),fetcher)).status,403);
    assert.equal((await proxyExchange(post({}, {'sec-fetch-site':'cross-site'}),fetcher)).status,403);
    assert.equal((await proxyExchange(post({}, {'Content-Length':'20000'}),fetcher)).status,413);
    assert.equal((await proxyExchange(new Request(origin+'/api/exchange',{method:'DELETE'}),fetcher)).status,405);
    assert.equal(forwarded,count);
    const unavailable=await proxyExchange(new Request(origin+'/api/exchange'),async()=>new Response('secret diagnostic',{status:401}));
    assert.equal(unavailable.status,503);
    assert.equal((await unavailable.text()).includes('secret diagnostic'),false);
  } finally { db.database.close(); }
});
