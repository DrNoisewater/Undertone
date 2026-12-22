import http from 'node:http';
import path from 'node:path';
import {spawn, spawnSync} from 'node:child_process';
import {existsSync, mkdtempSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {checkPasteTarget} from '../src/shared/paste-target.ts';
const helper=path.resolve('build/native/undertone-helper.exe');
const sleep=(ms:number)=>new Promise(r=>setTimeout(r,ms));
const run=(args:string[],input='')=>{const t=Date.now();const r=spawnSync(helper,args,{input,encoding:'utf8',windowsHide:true,timeout:8000});let j:any;try{j=JSON.parse(r.stdout.trim());}catch{j={bad:r.stdout+r.stderr+String(r.error??'')};}return {...j,ms:Date.now()-t};};
const brief=(f:any)=>JSON.stringify({ok:f.canPaste,reason:f.reason,app:f.appName,token:f.focusToken,type:(f.fieldSignature||'').split('|')[1],ms:f.ms,bad:f.bad});
const deep=(inner:string,n:number)=>'<div role="group" aria-label="g">'.repeat(n)+inner+'</div>'.repeat(n);
const pages:Record<string,string>={
 'textarea shallow':'<textarea id="e" autofocus></textarea>',
 'textarea deep':deep('<textarea id="e" autofocus></textarea>',8),
 'chat box (contenteditable) shallow':'<div id="e" role="textbox" aria-multiline="true" contenteditable="true"><p data-placeholder="Reply"><br></p></div>',
 'chat box (contenteditable) deep':deep('<div id="e" role="textbox" aria-multiline="true" contenteditable="true"><p data-placeholder="Reply"><br></p></div>',8),
 'plain contenteditable':'<main><div id="e" contenteditable="true"><p><br></p></div></main>',
};
const roots=[process.env['ProgramFiles(x86)'],process.env.ProgramFiles].filter(Boolean) as string[];
const browsers=[['Edge','Microsoft\\Edge\\Application\\msedge.exe'],['Chrome','Google\\Chrome\\Application\\chrome.exe']].map(([n,p])=>[n,roots.map(r=>path.join(r,p)).find(existsSync)]).filter(b=>b[1]) as string[][];
console.log('browsers',browsers);
for(const [name,exe] of browsers) for(const [label,html] of Object.entries(pages)) {
 console.log(`\n=== ${name}: ${label}`);
 let value='',focused=false;
 const server=http.createServer((q,r)=>{
  if(q.method==='POST'){let b='';q.on('data',d=>b+=d);q.on('end',()=>{const m=JSON.parse(b);value=m.value;focused=m.focused;r.end();});return;}
  r.setHeader('content-type','text/html');r.end(`<!doctype html><title>lab</title><body>${html}<script>const e=document.getElementById('e');e.focus();setInterval(()=>fetch('/',{method:'POST',body:JSON.stringify({value:e.value??e.innerText,focused:document.hasFocus()&&document.activeElement===e})}),100)</script>`);
 });
 await new Promise<void>(r=>server.listen(0,'127.0.0.1',()=>r()));
 const child=spawn(exe,['--user-data-dir='+mkdtempSync(path.join(tmpdir(),'lab-')),'--no-first-run','--no-default-browser-check','--disable-sync','--window-size=900,600','--app=http://127.0.0.1:'+(server.address() as any).port],{stdio:'ignore'});
 for(let i=0;i<150&&!focused;i++)await sleep(100);
 await sleep(1500);
 console.log('page has focus:',focused);
 for(const round of [1,2,3]) {
  const text=`Dictation number ${round}.`;
  const original=run(['focus']);
  await sleep(2500);
  spawnSync('powershell.exe',['-NoProfile','-Command',`Set-Clipboard -Value '${text}'`],{windowsHide:true});
  const current=run(['focus']);
  const verdict=checkPasteTarget(original,current);
  console.log(`#${round} start  `,brief(original));console.log(`#${round} finish `,brief(current),'-> app says',verdict??'paste');
  if(!verdict){const p=run(['paste','',String(original.processIdentifier),original.windowHandle,original.focusToken??'',original.fieldSignature??''],text);console.log(`#${round} paste  `,JSON.stringify(p));}
  await sleep(400);console.log(`#${round} landed:`,value.includes(text));
 }
 spawnSync('taskkill',['/PID',String(child.pid),'/T','/F'],{windowsHide:true});server.close();await sleep(500);
}
process.exit(0);
