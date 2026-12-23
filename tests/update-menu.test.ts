import test from 'node:test';
import assert from 'node:assert/strict';
import {AWAY_SECONDS,canInstallWhileAway,trayCheckAnswer,trayUpdateItem} from '../src/shared/update-menu.ts';
import type {UpdateState,UpdateStatus} from '../src/shared/types.ts';
const update=(state:UpdateState):UpdateStatus=>({state,currentVersion:'1.0.0',version:'1.1.0'});

test('tray offers a check, shows progress, then offers the restart',()=>{
 for(const state of ['idle','up-to-date','error'] as const)assert.deepEqual(trayUpdateItem(update(state)),{label:'Check for updates',action:'check'});
 assert.deepEqual(trayUpdateItem(update('checking')),{label:'Checking for updates…'});
 assert.deepEqual(trayUpdateItem(update('downloading')),{label:'Downloading 1.1.0…'});
 assert.deepEqual(trayUpdateItem(update('ready')),{label:'Restart to update (1.1.0)',action:'restart'});
 assert.equal(trayUpdateItem(update('unsupported')),null);
});
test('a check from the tray is always answered; a ready update has its own toast',()=>{
 assert.match(trayCheckAnswer(update('up-to-date'))!.body,/1\.0\.0/);
 assert.match(trayCheckAnswer(update('downloading'))!.title,/1\.1\.0/);
 assert.match(trayCheckAnswer(update('error'))!.title,/Couldn’t/);
 assert.equal(trayCheckAnswer(update('ready')),null);
});
const away={update:update('ready'),status:{phase:'idle' as const,title:'',detail:''},windowOpen:false,secondsAway:AWAY_SECONDS};
test('a downloaded update installs by itself once the PC is not in use',()=>{
 assert.equal(canInstallWhileAway(away),true);
 assert.equal(canInstallWhileAway({...away,secondsAway:AWAY_SECONDS-1}),false);
 assert.equal(canInstallWhileAway({...away,windowOpen:true}),false);
 for(const state of ['idle','checking','downloading','up-to-date','error','unsupported'] as const)assert.equal(canInstallWhileAway({...away,update:update(state)}),false);
});
test('an update never interrupts dictation or drops a recording that can be retried',()=>{
 for(const phase of ['starting','listening','transcribing','rewriting','pasting'] as const)assert.equal(canInstallWhileAway({...away,status:{...away.status,phase}}),false,phase);
 assert.equal(canInstallWhileAway({...away,status:{phase:'error',title:'',detail:'',canRetry:true}}),false);
});
test('a version that already failed to install by itself is not tried again',()=>{
 assert.equal(canInstallWhileAway({...away,triedVersion:'1.1.0'}),false);
 assert.equal(canInstallWhileAway({...away,triedVersion:'1.0.9'}),true);
});
