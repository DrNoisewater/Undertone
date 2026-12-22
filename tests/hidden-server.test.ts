import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import {spawn, spawnSync, type SpawnOptions} from 'node:child_process';
import {existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {buildNative, nativeBuildPlan} from '../scripts/build-native.mjs';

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

test('programs started by the background server never open a visible window',{skip:process.platform!=='win32'&&'Windows only',timeout:60000},async(t)=>{
 const root=fileURLToPath(new URL('..',import.meta.url));
 const folder=mkdtempSync(path.join(tmpdir(),'undertone server '));
 t.after(()=>rmSync(folder,{recursive:true,force:true,maxRetries:10,retryDelay:200}));
 assert.equal(buildNative('win32',root),0);
 const source=path.join(folder,'FakeServer.cs'), server=path.join(folder,'fake server.exe');
 writeFileSync(source,FAKE_SERVER);
 assert.equal(spawnSync(nativeBuildPlan('win32',root,process.env.WINDIR)!.compiler,['/nologo','/target:exe','/out:'+server,source],{stdio:'inherit'}).status,0);
 const result=async(name:string,command:string,args:string[],options:SpawnOptions)=>{
  const file=path.join(folder,name);
  spawn(command,args,{...options,stdio:'ignore',windowsHide:true,env:{...process.env,FAKE_SERVER_RESULT:file}}).unref();
  for(let i=0;i<200&&!existsSync(file);i++)await new Promise(r=>setTimeout(r,100));
  return existsSync(file)?readFileSync(file,'utf8'):'no answer';
 };
 // Recorded, not asserted: how the previous detached start behaves on this machine.
 t.diagnostic('detached start: '+await result('detached.txt',server,['serve'],{detached:true}));
 assert.equal(await result('helper.txt',path.join(root,'build','native','undertone-helper.exe'),['serve',server],{}),'hidden');
});
