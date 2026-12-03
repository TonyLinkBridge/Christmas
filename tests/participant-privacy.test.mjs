import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import api from '../worker/exchange-api.mjs';
import {initialExchange,transition,publicState} from '../lib/exchange.mjs';
import {tokenHash} from '../lib/participant-access.mjs';
import {connectDatabase} from '../scripts/sqlite-adapter.mjs';

const origin='https://santa.example';
const tokens=['a','b','c'].map(char=>char.repeat(64));
const privateText=['Only A can read this','Only B can read this','Only C can read this'];
async function fixture(phase='setup') {
 const db=connectDatabase(':memory:');db.database.exec(readFileSync(new URL('../drizzle/0000_exchanges.sql',import.meta.url),'utf8'));
 let state=initialExchange();
 for(let i=0;i<3;i++){
  state=transition(state,'add',{name:['A','B','C'][i],wishlist:privateText[i],wishlistHtml:`<p>${privateText[i]}</p>`}).state;
  state.members[i].accessHash=await tokenHash(tokens[i]);
 }
 if(phase==='drawing'){state.phase='drawing';state.assignments=Object.fromEntries(state.members.map((m,i)=>[m.id,state.members[(i+1)%3].id]));}
 db.database.prepare('insert into exchanges(id,revision,data) values(?,0,?)').run('christmas-exchange',JSON.stringify(state));
 return{db,state};
}
function req(body,token){return new Request(origin+'/api/exchange',{method:body?'POST':'GET',headers:{Origin:origin,'Content-Type':'application/json',...(token?{'x-participant-token':token}:{})},...(body?{body:JSON.stringify(body)}:{})});}
function assertNoSecrets(value,allowed=[]) {
 const text=JSON.stringify(value);
 for(let i=0;i<privateText.length;i++)if(!allowed.includes(i))assert.equal(text.includes(privateText[i]),false);
 assert.equal(text.includes('accessHash'),false);
 for(const token of tokens)assert.equal(text.includes(token),false);
}
test('anonymous and personal GET responses expose only the allowed wishlist',async()=>{
 const{db,state}=await fixture();
 try{
  const anonymous=await(await api(req(),{DB:db})).json();
  assert.equal(anonymous.viewer,null);assertNoSecrets(anonymous);
  assert.deepEqual(Object.keys(publicState(state).members[0]).sort(),['done','hasWishlist','id','isHost','name']);
  for(let i=0;i<3;i++){
   const own=await(await api(req(null,tokens[i]),{DB:db})).json();
   assert.equal(own.viewer.id,state.members[i].id);assert.equal(own.viewer.wishlist,privateText[i]);assertNoSecrets(own,[i]);
  }
  const wrong=await(await api(req(null,'f'.repeat(64)),{DB:db})).json();assert.equal(wrong.viewer,null);assertNoSecrets(wrong);
 }finally{db.database.close();}
});
test('a link cannot edit, remove, draw, finish or read results for another participant',async()=>{
 const{db,state}=await fixture();
 try{
  for(const action of ['edit','remove','draw','finish','result'])for(const token of [undefined,tokens[1],'f'.repeat(64)]){
   const response=await api(req({action,id:state.members[0].id,name:'Stolen',wishlist:'Changed',revision:0},token),{DB:db});
   assert.equal(response.status,403);assertNoSecrets(await response.json());
  }
  const conflict=await api(req({action:'edit',id:state.members[0].id,name:'A',revision:-1},tokens[0]),{DB:db});
  assert.equal(conflict.status,409);assertNoSecrets(await conflict.json(),[0]);
  const stored=JSON.parse(db.database.prepare('select data from exchanges').get().data);assert.deepEqual(stored,state);
 }finally{db.database.close();}
});
test('only the authenticated giver receives the recipient wishlist, including after completion',async()=>{
 const{db,state}=await fixture('drawing');
 try{
  let response=await api(req({action:'draw',id:state.members[0].id,revision:0},tokens[0]),{DB:db});
  assert.equal(response.status,200);let data=await response.json();
  assert.equal(data.recipient,'B');assert.equal(data.recipientWishlist,privateText[1]);assertNoSecrets(data,[0,1]);
  assertNoSecrets(await(await api(req(),{DB:db})).json());
  response=await api(req({action:'finish',id:state.members[0].id,revision:data.state.revision},tokens[0]),{DB:db});
  data=await response.json();assert.equal(data.state.viewer.done,true);assertNoSecrets(data,[0]);
  response=await api(req({action:'result',id:state.members[0].id,revision:data.state.revision},tokens[0]),{DB:db});
  data=await response.json();assert.equal(response.status,200);assert.equal(data.recipientWishlist,privateText[1]);assertNoSecrets(data,[0,1]);
  assert.equal(data.state.active,null);
 }finally{db.database.close();}
});
test('registration keeps link hashes private, survives retries, and reset revokes old links',async()=>{
 const db=connectDatabase(':memory:');db.database.exec(readFileSync(new URL('../drizzle/0000_exchanges.sql',import.meta.url),'utf8'));
 try{
  assert.equal((await api(req({action:'add',name:'A',wishlist:privateText[0],revision:0}),{DB:db})).status,403);
  let response=await api(req({action:'add',name:'A',wishlist:privateText[0],revision:0,isHost:true},tokens[0]),{DB:db});
  let data=await response.json();assert.equal(response.status,200);assertNoSecrets(data,[0]);
  response=await api(req({action:'add',name:'A',wishlist:privateText[0],revision:0,isHost:true},tokens[0]),{DB:db});
  const retried=await response.json();assert.equal(response.status,200);assert.equal(retried.state.members.length,1);assert.equal(retried.state.revision,data.state.revision);
  const stored=JSON.parse(db.database.prepare('select data from exchanges').get().data);assert.equal(stored.members[0].accessHash,await tokenHash(tokens[0]));
  await api(req({action:'reset',revision:data.state.revision},tokens[0]),{DB:db});
  const cleared=await(await api(req(null,tokens[0]),{DB:db})).json();assert.equal(cleared.viewer,null);assertNoSecrets(cleared);
 }finally{db.database.close();}
});
