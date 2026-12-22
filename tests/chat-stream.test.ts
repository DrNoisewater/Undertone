import test from 'node:test';
import assert from 'node:assert/strict';
import {readChatStream} from '../src/shared/chat-stream.ts';

function stream(text: string, size: number): ReadableStream<Uint8Array> {
 const bytes=new TextEncoder().encode(text);
 return new ReadableStream({start(controller){for(let i=0;i<bytes.length;i+=size)controller.enqueue(bytes.slice(i,i+size));controller.close();}});
}
const line=(content:string)=>JSON.stringify({message:{content},done:false})+'\n';

test('streamed rewrite is reassembled when chunks split lines and characters',async()=>{
 const seen:string[]=[];
 const body=line('Café')+line(' — “ready”')+JSON.stringify({message:{content:''},done:true,load_duration:5e8})+'\n';
 for(const size of [1,3,1000]) {
  const reply=await readChatStream(stream(body,size),text=>seen.push(text));
  assert.deepEqual(reply,{content:'Café — “ready”',loadDuration:5e8});
 }
 assert.deepEqual(seen.slice(0,2),['Café','Café — “ready”']);
});
test('final line without a line break still completes the reply',async()=>{
 assert.equal((await readChatStream(stream(line('Hi')+'{"done":true}',7))).content,'Hi');
});
test('a cut-off reply or a model error is refused, never returned as partial text',async()=>{
 await assert.rejects(readChatStream(stream(line('Half a sent'),50)),/stopped before it finished/);
 await assert.rejects(readChatStream(stream(line('Half')+'{"error":"out of memory"}\n',50)),/out of memory/);
});
