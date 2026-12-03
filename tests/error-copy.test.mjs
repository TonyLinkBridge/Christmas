import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { errorCopy } from '../lib/error-copy.mjs';
import { initialExchange, transition } from '../lib/exchange.mjs';

test('name errors use the selected language and preserve the entered name', () => {
  let state = transition(initialExchange(), 'add', { name: 'Mary Ann' }).state;
  assert.throws(() => transition(state, 'add', { name: 'Mary Ann' }), error => {
    assert.equal(errorCopy(error.message, true), 'Mary Ann 已经在名单里了，不用再加一次。');
    assert.equal(errorCopy(error.message, false), 'Mary Ann is already on the list.');
    return true;
  });
  assert.throws(() => transition(state, 'add', { name: '' }), error => {
    assert.equal(errorCopy(error.message, true), '名字填 1 到 40 个字就好。');
    return true;
  });
});

test('every fixed API and validation error has a Chinese message', () => {
  for (const file of ['lib/exchange.mjs', 'worker/exchange-api.mjs']) {
    const source = readFileSync(new URL(`../${file}`, import.meta.url), 'utf8');
    const messages = [...source.matchAll(/(?:throw new Error\(|error:\s*)(["'])(.*?)\1/g)];
    assert.ok(messages.length > 10);
    for (const [, , message] of messages) {
      assert.match(errorCopy(message, true), /[\u4e00-\u9fff]/u, message);
      assert.notEqual(errorCopy(message, true), '出了点问题，请再试一次。', message);
    }
  }
});

test('network failures and unknown errors stay readable in both languages', () => {
  assert.equal(errorCopy('Failed to fetch', true), '连接不上了，请再试一次。');
  assert.equal(errorCopy('Failed to fetch', false), 'Couldn’t connect. Please try again.');
  assert.equal(errorCopy('Unexpected internal error', true), '出了点问题，请再试一次。');
  assert.equal(errorCopy('Unexpected internal error', false), 'Something went wrong. Please try again.');
});
