import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import path from 'node:path';
import {spawn, spawnSync, type SpawnOptions} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import type {AddressInfo} from 'node:net';
import {buildNative, nativeBuildPlan} from '../scripts/build-native.mjs';
import {checkPasteTarget} from '../src/shared/paste-target.ts';
import type {FocusInfo} from '../src/shared/types.ts';

// Real windows, so these tests share one file: files run at the same time and would take focus from each other.
const root=fileURLToPath(new URL('..',import.meta.url));
const helper=path.join(root,'build','native','undertone-helper.exe');
const skip=process.platform!=='win32'&&'Windows only';
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
if(!skip)assert.equal(buildNative('win32',root),0);

// Stands in for Ollama: "serve" starts a graphics-card check without asking Windows to hide it, and the check
// reports whether the console it was given is a visible window.
const FAKE_SERVER = `
using System; using System.IO; using System.Diagnostics; using System.Reflection; using System.Runtime.InteropServices;
class FakeServer {
 [DllImport("kernel32.dll")] static extern IntPtr GetConsoleWindow();
 [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr window);
 static void Main(string[] args) {
  if (args[0]=="serve") { Process.Start(new ProcessStartInfo(Assembly.GetExecutingAssembly().Location, "check") {UseShellExecute=false}).WaitForExit(); return; }
  var file = Environment.GetEnvironmentVariable("FAKE_SERVER_RESULT");
  File.WriteAllText(file + ".tmp", IsWindowVisible(GetConsoleWindow()) ? "visible" : "hidden");
  File.Move(file + ".tmp", file);
 }
}`;

test('programs started by the background server never open a visible window',{skip,timeout:60000},async(t)=>{
 const folder=mkdtempSync(path.join(tmpdir(),'undertone server '));
 t.after(()=>rmSync(folder,{recursive:true,force:true,maxRetries:10,retryDelay:200}));
 const source=path.join(folder,'FakeServer.cs'), server=path.join(folder,'fake server.exe');
 writeFileSync(source,FAKE_SERVER);
 assert.equal(spawnSync(nativeBuildPlan('win32',root,process.env.WINDIR)!.compiler,['/nologo','/target:exe','/out:'+server,source],{stdio:'inherit'}).status,0);
 const result=async(name:string,command:string,args:string[],options:SpawnOptions)=>{
  const file=path.join(folder,name);
  spawn(command,args,{...options,stdio:'ignore',windowsHide:true,env:{...process.env,FAKE_SERVER_RESULT:file}}).unref();
  for(let i=0;i<200&&!existsSync(file);i++)await pause(100);
  return existsSync(file)?readFileSync(file,'utf8'):'no answer';
 };
 // Recorded, not asserted: how the previous detached start behaves on this machine.
 t.diagnostic('detached start: '+await result('detached.txt',server,['serve'],{detached:true}));
 assert.equal(await result('helper.txt',helper,['serve',server],{}),'hidden');
});

// Boxes near the top level of a page: the page itself is read-only, which must not be mistaken for the box.
const PAGE=`<!doctype html><title>Undertone test</title><body>
<textarea id="plain"></textarea><div id="rich" contenteditable="true"><p><br></p></div><textarea id="locked" readonly></textarea>
<script>setInterval(async()=>{
 const text=id=>{const e=document.getElementById(id);return e.value??e.innerText;};
 const reply=await fetch('/',{method:'POST',body:JSON.stringify({focused:document.hasFocus()?document.activeElement.id:'',plain:text('plain'),rich:text('rich')})});
 const want=await reply.text();if(document.activeElement.id!==want)document.getElementById(want).focus();
},80)</script>`;
const EDGE=path.join(process.env['ProgramFiles(x86)']??'','Microsoft','Edge','Application','msedge.exe');

test('dictation lands in web page text boxes, and never in a read-only one',{skip:skip||(!existsSync(EDGE)&&'Edge is not installed'),timeout:60000},async(t)=>{
 const page:Record<string,string>={};
 let want='plain';
 const server=http.createServer((request,response)=>{
  if(request.method!=='POST'){response.setHeader('content-type','text/html');response.end(PAGE);return;}
  let body='';request.on('data',part=>body+=part);request.on('end',()=>{Object.assign(page,JSON.parse(body));response.end(want);});
 });
 await new Promise<void>(resolve=>server.listen(0,'127.0.0.1',resolve));
 const profile=mkdtempSync(path.join(tmpdir(),'undertone-edge-'));
 const browser=spawn(EDGE,['--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--app=http://127.0.0.1:'+(server.address() as AddressInfo).port],{stdio:'ignore'});
 t.after(()=>{
  spawnSync('taskkill',['/PID',String(browser.pid),'/T','/F'],{windowsHide:true});
  server.closeAllConnections();server.close();
  try{rmSync(profile,{recursive:true,force:true,maxRetries:5,retryDelay:200});}catch{/* Edge can hold its profile a moment longer; the folder is temporary. */}
 });
 const ask=<T,>(args:string[],input='')=>JSON.parse(spawnSync(helper,args,{input,encoding:'utf8',windowsHide:true}).stdout) as T;
 const focus=async(id:string)=>{want=id;for(let i=0;i<150&&page.focused!==id;i++)await pause(100);await pause(500);return page.focused===id;};
 if(!await focus('plain')){t.skip('This session did not let the browser take focus.');return;}
 for(const id of ['plain','rich']) {
  assert.ok(await focus(id),id+' did not take focus');
  const text='Dictated into the '+id+' box.';
  const start=ask<FocusInfo>(['focus']);
  spawnSync('powershell.exe',['-NoProfile','-Command',`Set-Clipboard -Value '${text}'`],{windowsHide:true});
  assert.equal(checkPasteTarget(start,ask<FocusInfo>(['focus'])),null,id);
  const result=ask<{ok:boolean;verified?:string}>(['paste','',String(start.processIdentifier),start.windowHandle??'',start.focusToken??'',start.fieldSignature??''],text);
  await pause(300);
  assert.equal(result.ok,true,id);
  assert.ok(page[id].includes(text),`${id} box contains: ${page[id]}`);
 }
 assert.ok(await focus('locked'));
 const locked=ask<FocusInfo>(['focus']);
 assert.equal(checkPasteTarget(locked,locked),'read_only');
});
