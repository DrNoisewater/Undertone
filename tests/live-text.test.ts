import test from 'node:test';
import assert from 'node:assert/strict';
import {liveText} from '../src/shared/live-text.ts';

test('before the rewrite starts only spoken words are shown',()=>{
 assert.deepEqual(liveText('um so hello there',''),{written:[],ahead:['um','so','hello','there'],from:0});
});
test('spoken words give way as the rewrite reaches them, including dropped fillers',()=>{
 assert.deepEqual(liveText('um so hello there my friend','Hello, there'),{written:['Hello,','there'],ahead:['my','friend'],from:4});
});
test('a half-written word replaces its spoken word instead of doubling it',()=>{
 assert.deepEqual(liveText('we went home','We we').ahead,['home']);
});
test('reworded words do not run ahead of the rewrite',()=>{
 const view=liveText('i kinda think it works fine','I somewhat');
 assert.equal(view.from,1);
 assert.deepEqual(liveText('i kinda think it works fine','I somewhat think').ahead,['it','works','fine']);
});
test('spoken words shown ahead are limited for long dictation',()=>{
 assert.equal(liveText('word '.repeat(700),'').ahead.length,30);
});
