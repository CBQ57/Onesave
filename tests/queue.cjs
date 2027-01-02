const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),crypto=require('node:crypto');
const event=()=>{const fn=[];return {addListener:f=>fn.push(f),fire:async m=>Promise.all(fn.map(f=>f(m)))}};
const native=[],session={},storage={get:async()=>session,set:async v=>Object.assign(session,structuredClone(v))};
const id='test',getURL=f=>'chrome-extension://test/'+f;
function port(name,url=getURL('panel.html')){
 const messages=[];
 return {name,sender:{id,frameId:0,url,tab:{title:'Sample - YouTube'}},messages,onMessage:event(),onDisconnect:event(),postMessage:m=>messages.push(m),disconnect(){}}
}
const runtime={getURL,id,onMessage:event(),onInstalled:event(),onConnect:event(),connectNative(){const p=port('native');native.push(p);return p}};
function start(){
 runtime.onConnect=event();
 vm.runInNewContext(fs.readFileSync(__dirname+'/../extension/worker.js','utf8'),{chrome:{runtime,storage:{session:storage,local:storage},action:{setBadgeText:async()=>{}}},crypto,URL});
}
(async()=>{
 start();
 let ui=port('downloads');await runtime.onConnect.fire(ui);
 const list=()=>ui.messages.at(-1).list;
 const quick=async i=>{const url='https://www.youtube.com/watch?v=testing000'+i,p=port('quick',url);await runtime.onConnect.fire(p);await p.onMessage.fire({url});return p};
 const first=await quick(1);await quick(2);await quick(3);await quick(4);await quick(5);
 assert.equal(native.length,3);assert.equal(list()[3].state,'waiting');
 await ui.onMessage.fire({action:'stop',id:list()[4].id});assert.equal(list()[4].state,'cancelled');
 await first.onDisconnect.fire();
 await native[0].onMessage.fire({status:'37.3%',info:'2 MiB/s',title:'Example'});
 assert.equal(list()[0].title,'Example');
 await native[0].onMessage.fire({done:true,path:'C:\\out\\movie.mp4'});
 assert.equal(native.length,4);assert.equal(native[3].messages[0].url.slice(-1),'4');
 await ui.onMessage.fire({action:'stop',id:list()[0].id});assert.equal(native[1].messages.at(-1).action,'cancel');
 await native[1].onMessage.fire({cancelled:true});await native[2].onMessage.fire({error:'test'});
 await native[3].onMessage.fire({done:true,path:'clip.mp4'});
 await ui.onMessage.fire({action:'limit',value:1});
 start();ui=port('downloads');await runtime.onConnect.fire(ui);await new Promise(r=>setTimeout(r,10));
 assert.equal(list().length,5);
 await ui.onMessage.fire({action:'retry',id:list().find(j=>j.state==='failed').id});assert.equal(native.length,5);
 await quick(6);assert.equal(native.length,5);
 await ui.onMessage.fire({action:'clear'});assert.equal(list().length,2);
 await native[4].onMessage.fire({done:true});assert.equal(native.length,6);
 const foreign=port('downloads','https://www.youtube.com/');await runtime.onConnect.fire(foreign);assert.equal(foreign.messages.length,0);
 console.log('queue tests passed');
})().catch(e=>{console.error(e);process.exitCode=1});
