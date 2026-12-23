import http from 'node:http';
import path from 'node:path';
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {createReadStream, existsSync, readFileSync, statSync, writeFileSync} from 'node:fs';
const scenario=process.argv[2], began=Date.now();
const say=(text:string)=>console.log(`[${String(Math.round((Date.now()-began)/1000)).padStart(3)}s] ${text}`);
const pause=(ms:number)=>new Promise(r=>setTimeout(r,ms));
type Probe={exe:string;version:string;running:number;visible:string[];idle:number;record:boolean};
const probe=(...args:string[])=>{const r=spawnSync('powershell.exe',['-NoProfile','-ExecutionPolicy','Bypass','-File','rehearsal/probe.ps1',...args],{encoding:'utf8',windowsHide:true});try{return JSON.parse(r.stdout) as Probe;}catch{throw new Error(r.stdout+r.stderr);}};
const until=async(what:string,seconds:number,ok:()=>boolean)=>{const end=Date.now()+seconds*1000;while(Date.now()<end){if(ok()){say('OK: '+what);return;}await pause(1500);}say('LAST: '+JSON.stringify(probe()));throw new Error('Timed out waiting for: '+what);};
console.log('BEGIN',scenario);
let downloaded=false;
http.createServer((q,r)=>{const f=path.join('rel-new',path.basename(q.url!.split('?')[0]));if(!existsSync(f)){r.writeHead(404);r.end();return;}
 say(`updater fetched ${path.basename(f)}`);r.writeHead(200,{'content-length':statSync(f).size});createReadStream(f).pipe(r);r.on('finish',()=>{if(f.endsWith('.exe'))downloaded=true;});}).listen(8123,'127.0.0.1');
assert.equal(spawnSync('rel-old\\Undertone-Setup-9.0.0.exe',['/S']).status,0);
const first=probe();say('installed '+JSON.stringify(first));assert.match(first.version,/^9\.0\.0/);
const config=path.join(path.dirname(first.exe),'resources','app-update.yml');
const cache=/updaterCacheDirName:.*/.exec(readFileSync(config,'utf8'))?.[0]??'';
writeFileSync(config,`provider: generic\nurl: http://127.0.0.1:8123\n${cache}\n`);
const app=spawn(first.exe,scenario==='away'?['--hidden']:[],{stdio:['ignore','pipe','pipe'],detached:false});
for(const s of [app.stdout,app.stderr])s.on('data',d=>{for(const l of String(d).split('\n'))if(/update|error/i.test(l))say('app: '+l.trim().slice(0,200));});
if(scenario==='window') {
 await until('window is open',30,()=>probe().visible.includes('Undertone — Noisewater Labs')||probe().visible.length>0);
 await until('update downloaded',90,()=>downloaded);
 say('waiting 130 s with the window open (two install checks)');await pause(130000);
 const still=probe();say(JSON.stringify(still));assert.match(still.version,/^9\.0\.0/);assert.ok(still.running>0&&!still.record);say('OK: did not update while the window was open');
 probe('close');await pause(1500);assert.deepEqual(probe().visible,[]);say('window closed to the tray');
}
await until('installed 9.0.1 by itself',scenario==='away'?170:120,()=>/^9\.0\.1/.test(probe().version));
await until('new version is running and cleared its record',60,()=>{const p=probe();return p.running>0&&!p.record;});
await pause(6000);
const after=probe();say(JSON.stringify(after));assert.deepEqual(after.visible,[]);say('OK: came back in the tray with no window');
spawn(after.exe,[],{stdio:'ignore'}).unref();
await until('opening Undertone again shows its window',30,()=>probe().visible.length>0);
console.log('REHEARSAL PASSED');process.exit(0);
