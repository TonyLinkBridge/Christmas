import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile, stat} from 'node:fs/promises';

test('Vercel output includes a homepage and every local asset referenced by it', async()=>{
 const root=new URL('../dist/public/',import.meta.url);
 let html;
 try { html=await readFile(new URL('index.html',root),'utf8'); }
 catch { assert.fail('The Vercel static output has no index.html.'); }
 const paths=[...html.matchAll(/(?:src|href)="(\/[^"?#]+)"/g)].map(match=>match[1]);
 assert.ok(paths.includes('/app.js'));
 assert.ok(paths.includes('/style.css'));
 for(const path of paths) assert.ok((await stat(new URL('.'+path,root))).size>0,path);
 assert.equal((await stat(new URL('music/LinkBridge.mp3',root))).size,(await stat(new URL('../public/music/LinkBridge.mp3',import.meta.url))).size);
});
