import http from 'node:http';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {checkPasteTarget} from '../src/shared/paste-target.ts';
const [,,host]=process.argv;
const helper=path.resolve('build/native/undertone-helper.exe');
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const run=(args:string[],input='')=>{const t=Date.now();const r=spawnSync(helper,args,{input,encoding:'utf8',windowsHide:true,timeout:9000});let j:any;try{j=JSON.parse(r.stdout.trim());}catch{j={bad:r.stdout+r.stderr+String(r.error??'')};}return {...j,ms:Date.now()-t};};
const brief=(f:any)=>`${f.reason}${f.canPaste?' '+f.focusToken+' type '+(f.fieldSignature||'').split('|')[1]:''} ${f.ms}ms${f.bad??''}`;
const chat='<div id="e" role="textbox" aria-multiline="true" contenteditable="true"><p data-placeholder="Reply"><br></p></div>';
const pages:[string,string][]=[
 ['textarea shallow','<textarea id="e"></textarea>'],
 ['textarea deep','<div role="group" aria-label="g">'.repeat(8)+'<textarea id="e"></textarea>'+'</div>'.repeat(8)],
 ['chat box shallow',chat],
 ['plain contenteditable','<div id="e" contenteditable="true"><p><br></p></div>'],
 ['READ-ONLY box','<textarea id="e" readonly></textarea>'],
 ['PASSWORD box','<input id="e" type="password">'],
 ['NOTHING focused','<p id="e">Just an article to read.</p>'],
];
const exe=host==='electron'?createRequire(import.meta.url)('electron') as unknown as string:'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
if(!existsSync(exe))throw new Error('missing '+exe);
console.log('BEGIN',host,'warm-up',brief(run(['focus'])));
for(const [label,html] of pages) {
 let value='',ready=false;
 const server=http.createServer((q,r)=>{
  if(q.method==='POST'){let b='';q.on('data',d=>b+=d);q.on('end',()=>{const m=JSON.parse(b);value=m.value;ready=m.ready;r.end();});return;}
  r.setHeader('content-type','text/html');r.end(`<!doctype html><title>lab</title><body>${html}<script>const e=document.getElementById('e');e.focus();setInterval(()=>fetch('/',{method:'POST',body:JSON.stringify({value:e.value??e.innerText,ready:document.hasFocus()})}),80)</script>`);
 });
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',()=>r()));
 const url='http://127.0.0.1:'+(server.address() as any).port, profile=mkdtempSync(path.join(tmpdir(),'lab-'));
 const args=host==='electron'?[path.resolve('lab/electron-main.cjs'),'--user-data-dir='+profile]:['--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--window-size=900,600','--app='+url];
 const child=spawn(exe,args,{stdio:'ignore',env:{...process.env,LAB_URL:url}});
 for(let i=0;i<100&&!ready;i++)await sleep(80);
 await sleep(700);
 console.log(`== ${label}${ready?'':' (window never got focus)'}`);
 for(const round of [1,2]) {
  const text=`Dictation number ${round}.`;
  const original=run(['focus']);
  spawnSync('powershell.exe',['-NoProfile','-Command',`Set-Clipboard -Value '${text}'`],{windowsHide:true});
  await sleep(900);
  const current=run(['focus']);
  const verdict=checkPasteTarget(original,current);
  const p=verdict?null:run(['paste','',String(original.processIdentifier),original.windowHandle,original.focusToken??'',original.fieldSignature??''],text);
  await sleep(250);
  console.log(`  #${round} ${value.includes(text)?'LANDED':'NOT PASTED'} | start ${brief(original)} | finish ${brief(current)} | ${verdict?'refused: '+verdict:JSON.stringify(p)}`);
 }
 spawnSync('taskkill',['/PID',String(child.pid),'/T','/F'],{windowsHide:true});server.close();
}
process.exit(0);
