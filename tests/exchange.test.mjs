import { test } from 'node:test';
import assert from 'node:assert/strict';
import { initialExchange, transition, publicState, normalize } from '../lib/exchange.mjs';
const names = ['Candy','Kimberley','Ceci','Ck','Queenie','Haley','Tracy','Tony','Joseph','Sunnie','Janice','Tina','Carlo'];
function roster(guests = names, round = 1) {
  let state = initialExchange(round);
  for (const name of guests) state = transition(state, 'add', { name }).state;
  return state;
}
function validate(state) {
  assert.equal(Object.keys(state.assignments).length, state.members.length);
  assert.equal(new Set(Object.values(state.assignments)).size, state.members.length);
  for (const member of state.members) {
    assert.notEqual(state.assignments[member.id], member.id);
    assert.ok(state.members.some(receiver => receiver.id === state.assignments[member.id]));
  }
}
test('any two guests can start, including the formerly excluded pair, in every round', () => {
  for (const round of [1, 2]) {
    for (const guests of [['Alex', '小明'], ['Tracy', 'Tina'], ['Carlo', '卡罗']]) {
      const state = transition(roster(guests, round), 'start').state;
      validate(state);
      assert.equal(state.assignments[state.members[0].id], state.members[1].id);
      assert.equal(state.assignments[state.members[1].id], state.members[0].id);
    }
  }
  assert.throws(() => transition(initialExchange(), 'start'));
  assert.throws(() => transition(roster(['Solo']), 'start'));
});
test('the first round shuffles one shared pool across all former groups', t => {
  const state = roster();
  t.mock.method(globalThis.crypto, 'getRandomValues', buffer => { buffer[0] = 0; return buffer; });
  const drawn = transition(state, 'start').state;
  validate(drawn);
  const matches = Object.fromEntries(drawn.members.map(m => [m.name, drawn.members.find(r => r.id === drawn.assignments[m.id]).name]));
  assert.equal(matches.Queenie, 'Haley');
  assert.equal(matches.Tracy, 'Tony');
  assert.equal(matches.Janice, 'Tina');
  assert.equal(matches.Tina, 'Carlo');
});
test('three-person draws can produce either valid permutation', t => {
  for (const [values, expected] of [[[0, 0], ['B', 'C', 'A']], [[1, 0], ['C', 'A', 'B']]]) {
    const state = roster(['A', 'B', 'C']);
    const mock = t.mock.method(globalThis.crypto, 'getRandomValues', buffer => { buffer[0] = values.shift(); return buffer; });
    const drawn = transition(state, 'start').state;
    assert.deepEqual(drawn.members.map(m => drawn.members.find(r => r.id === drawn.assignments[m.id]).name), expected);
    mock.mock.restore();
  }
});
test('1,000 draws preserve one-to-one gift matching without self matches', () => {
  const state = roster();
  for (let i = 0; i < 1000; i++) validate(transition(state, 'start').state);
  for (const size of [3, 7, 43]) validate(transition(roster(Array.from({ length: size }, (_, i) => `Guest ${i}`)), 'start').state);
});
test('names retain entered spelling without hardcoded aliases, while duplicates and invalid names are rejected', () => {
  const state = roster(['  hALey  ', '卡罗', 'Carlo', '  Mary   Ann  ', '小明']);
  assert.deepEqual(state.members.map(m => m.name), ['hALey', '卡罗', 'Carlo', 'Mary Ann', '小明']);
  for (const name of ['HALEY', 'MARY ANN', 'Ｃａｒｌｏ', '小明']) assert.throws(() => transition(state, 'add', { name }));
  for (const name of ['', ' ', null, {}, 'x'.repeat(41), 'Hidden\u200bName', 'Line\nBreak']) assert.throws(() => transition(state, 'add', { name }));
  assert.equal(normalize(' ＨＡＬＥＹ '), 'haley');
});
test('reloads preserve matches while other participants draw independently', () => {
  let state = transition(roster(), 'start').state;
  const [first, second] = state.members, assignments = structuredClone(state.assignments);
  const drawn = transition(state, 'draw', { id: first.id });
  state = JSON.parse(JSON.stringify(drawn.state));
  const resumed = transition(state, 'draw', { id: first.id });
  assert.equal(drawn.recipient, resumed.recipient);
  assert.deepEqual(resumed.state.assignments, assignments);
  for (const [action, payload] of [['finish', { id: second.id }], ['start', {}], ['add', { name: 'New' }], ['edit', { id: first.id, name: first.name, wishlist: 'Changed' }], ['next', {}]]) assert.throws(() => transition(state, action, payload));
  state = transition(state, 'draw', { id: second.id }).state;
  assert.equal(state.members.find(m=>m.id===second.id).drawn,true);
  state = transition(state, 'finish', { id: first.id }).state;
  assert.throws(() => transition(state, 'draw', { id: first.id }));
  assert.deepEqual(state.assignments, assignments);
});
test('public responses omit pairings and completing an exchange allows a fresh roster', () => {
  let state = transition(roster(['A', 'B']), 'start').state;
  assert.deepEqual(Object.keys(publicState(state)).sort(), ['active', 'eventKey', 'members', 'phase', 'revision', 'round', 'total']);
  for (const member of state.members) {
    state = transition(state, 'draw', { id: member.id }).state;
    state = transition(state, 'finish', { id: member.id }).state;
  }
  assert.equal(state.phase, 'complete');
  state = transition(state, 'next').state;
  assert.equal(state.round, 2);
  assert.equal(state.members.length, 0);
  validate(transition(roster(['New A', 'New B'], state.round), 'start').state);
});
test('reset clears every event phase, including active turns and later rounds', () => {
  let setup=roster(['A','B'],7);
  setup=transition(setup,'edit',{id:setup.members[0].id,name:'A',wishlist:'Books',wishlistHtml:'<p>Books</p>'}).state;
  const drawing=transition(setup,'start').state;
  let active=transition(drawing,'draw',{id:drawing.members[0].id}).state;
  let complete=structuredClone(drawing);
  for(const member of complete.members){complete=transition(complete,'draw',{id:member.id}).state;complete=transition(complete,'finish',{id:member.id}).state;}
  for(const state of [initialExchange(),setup,drawing,active,complete]) {
    const before=structuredClone(state);
    const result=transition(state,'reset');
    assert.deepEqual(result.state,initialExchange());
    assert.equal(result.recipient,undefined);
    assert.deepEqual(state,before);
  }
});
test('roster editing, removal and shuffling preserve member identities and wishlists', () => {
  let state = roster(['A', 'B', 'C']);
  const first = state.members[0];
  state = transition(state, 'edit', { id: first.id, name: 'Updated', wishlist: 'Coffee' }).state;
  assert.throws(() => transition(state, 'edit', { id: first.id, name: 'B' }));
  const before = structuredClone(state.members);
  state = transition(state, 'shuffle').state;
  assert.deepEqual([...state.members].sort((a, b) => a.name.localeCompare(b.name)), before.sort((a, b) => a.name.localeCompare(b.name)));
  state = transition(state, 'remove', { id: first.id }).state;
  assert.equal(state.members.length, 2);
  assert.ok(state.members.every(m => m.id !== first.id));
});
test('optional wishlists save, edit, survive name-only edits, and can be cleared', () => {
  let state = transition(initialExchange(), 'add', { name: 'A', wishlist: '  Coffee\nhttps://example.com/gift\nNo perfume  ' }).state;
  const id = state.members[0].id;
  assert.equal(state.members[0].wishlist, 'Coffee\nhttps://example.com/gift\nNo perfume');
  state = transition(state, 'edit', { id, name: 'Renamed' }).state;
  assert.equal(state.members[0].wishlist, 'Coffee\nhttps://example.com/gift\nNo perfume');
  state = transition(state, 'edit', { id, name: 'Renamed', wishlist: 'x'.repeat(500) }).state;
  assert.equal(state.members[0].wishlist.length, 500);
  state = transition(state, 'edit', { id, name: 'Renamed', wishlist: '' }).state;
  assert.equal(state.members[0].wishlist, '');
  state = transition(state, 'add', { name: 'B' }).state;
  assert.equal(state.members[1].wishlist, '');
});
test('invalid wishlists fail without modifying the previous state', () => {
  const state = roster(['A', 'B']), before = structuredClone(state);
  for (const wishlist of [null, 123, {}, [], 'x'.repeat(501), 'Hidden\u200bText', 'Bad\u0000Text']) {
    assert.throws(() => transition(state, 'add', { name: 'C', wishlist }));
    assert.throws(() => transition(state, 'edit', { id: state.members[0].id, name: 'A', wishlist }));
    assert.deepEqual(state, before);
  }
});
test('draw returns the recipient wishlist and resumes it after reload; legacy members default to empty', () => {
  let state = roster(['A', 'B']);
  state = transition(state, 'edit', { id: state.members[1].id, name: 'B', wishlist: 'Books' }).state;
  state = transition(state, 'start').state;
  const drawn = transition(state, 'draw', { id: state.members[0].id });
  assert.equal(drawn.recipient, 'B');
  assert.equal(drawn.recipientWishlist, 'Books');
  const resumed = transition(JSON.parse(JSON.stringify(drawn.state)), 'draw', { id: state.members[0].id });
  assert.equal(resumed.recipientWishlist, 'Books');
  delete state.members[0].wishlist;
  assert.equal(transition(state, 'draw', { id: state.members[1].id }).recipientWishlist, '');
});

test('formatted wishlists persist through edits, draws and reloads; text-only edits clear stale formatting', () => {
  let state = transition(initialExchange(), 'add', { name: 'New guest', wishlist: 'Coffee\nBooks', wishlistHtml: '<p><strong>Coffee</strong></p><ul><li>Books</li></ul>' }).state;
  const id = state.members[0].id;
  assert.equal(state.members[0].wishlistHtml, '<p><strong>Coffee</strong></p><ul><li>Books</li></ul>');
  state = transition(state, 'edit', { id, name: 'Renamed' }).state;
  assert.equal(state.members[0].wishlistHtml, '<p><strong>Coffee</strong></p><ul><li>Books</li></ul>');
  state = transition(state, 'add', { name: 'Other guest' }).state;
  const drawn = transition(transition(state, 'start').state, 'draw', { id: state.members[1].id });
  assert.equal(drawn.recipientWishlistHtml, '<p><strong>Coffee</strong></p><ul><li>Books</li></ul>');
  assert.equal(transition(JSON.parse(JSON.stringify(drawn.state)), 'draw', { id: state.members[1].id }).recipientWishlistHtml, drawn.recipientWishlistHtml);
  state = transition(state, 'edit', { id, name: 'Renamed', wishlist: 'Tea' }).state;
  assert.equal(state.members[0].wishlistHtml, '');
  state = transition(state, 'edit', { id, name: 'Renamed', wishlist: '', wishlistHtml: '<p><br></p>' }).state;
  assert.equal(state.members[0].wishlistHtml, '');
});
test('formatted wishlist requests reject invalid or oversized HTML without modifying saved data', () => {
  const state = roster(['A', 'B']);
  for (const wishlistHtml of [null, 12, {}, [], 'x'.repeat(8001)]) {
    assert.throws(() => transition(state, 'edit', { id: state.members[0].id, name: 'A', wishlist: 'Coffee', wishlistHtml }));
    assert.throws(() => transition(state, 'add', { name: 'C', wishlist: 'Coffee', wishlistHtml }));
  }
  assert.equal(state.members[0].wishlistHtml, '');
});
