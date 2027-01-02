const host='jp.videosave.bridge';
function fromSite(s){
 return s.id===chrome.runtime.id&&s.frameId===0&&s.tab&&/^https:\/\/(?:[\w-]+\.)*(?:youtube\.com|instagram\.com|x\.com|twitter\.com|threads\.(?:net|com)|tiktok\.com|reddit\.com)\//i.test(s.url)
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(!fromSite(s)||!['probe','choose'].includes(m.action))return;
 chrome.runtime.sendNativeMessage(host,{action:m.action}).then(reply,e=>reply({error:e.message}));return true;
});
chrome.runtime.onInstalled.addListener(()=>chrome.runtime.sendNativeMessage(host,{action:'probe'}).catch(()=>{}));

const jobs=new Map(), listeners=new Set(), waiting=[];
const panelURL=chrome.runtime.getURL('panel.html');
let limit=3,active=0,toolbarJob=null;
const loaded=chrome.storage.session.get('downloadLog').then(({downloadLog=[]})=>{
 for(const j of downloadLog)jobs.set(j.id,j);
}).catch(()=>{});
const ready=Promise.all([loaded,chrome.storage.local.get('queueLimit').then(v=>{
 if([1,2,3].includes(v.queueLimit))limit=v.queueLimit;
}).catch(()=>{})]);
const isPanel=s=>s.id===chrome.runtime.id&&s.url?.split('#')[0]===panelURL;
function send(port,data){try{port?.postMessage(data)}catch{}}
function view(j){
 const {id,title,site,format,state,status,path,time,info}=j;
 return {id,title,site,format,state,status,path,time,info};
}
function notify(save=false){
 const rows=Array.from(jobs.values()),finished=rows.filter(j=>j.ended).sort((a,b)=>b.time-a.time);
 for(const j of finished.splice(50))jobs.delete(j.id);
 if(save)chrome.storage.session.set({downloadLog:finished.map(({ui,native,...j})=>j)}).catch(()=>{});
 const count=jobs.size-finished.length;
 chrome.action.setBadgeText({text:count?String(count):''}).catch(()=>{});
 const list=[...rows.filter(j=>!j.ended),...finished].map(view);
 for(const p of listeners)send(p,{list,limit,count});
}
function finish(j,r){
 if(j.ended)return;
 if(j.native)active--;
 j.ended=true;j.time=Date.now();
 j.state=r.cancelled?'cancelled':r.error?'failed':'done';
 j.status=r.cancelled?'停止済み':r.error||r.details||'完了';
 j.status=j.status.slice(0,600);j.path=r.path||'';j.info='';
 if(j.path&&j.msg.settings?.batch!=='1')j.title=j.path.split(/[\\/]/).pop();
 if(j.state==='done'){delete j.msg;delete j.link}
 if(toolbarJob===j)toolbarJob=null;
 send(j.ui,r);j.ui=null;
 const conn=j.native;j.native=null;conn?.disconnect();
 notify(true);pump();
}
function pump(){
 while(waiting.length&&active<limit){
   const j=waiting.shift();
   if(j.ended)continue;
   j.state='running';j.status='準備中…';
   send(j.ui,{status:j.status});
   try{
     const conn=j.native=chrome.runtime.connectNative(host);active++;
     conn.onMessage.addListener(r=>{
       if(j.ended)return;
       if(!r.status){finish(j,r);return}
       if(j.stopping)return;
       j.status=r.status;
       if(r.title)j.title=r.title.slice(0,180);
       j.info=r.info||'';
       send(j.ui,r);notify();
     });
     conn.onDisconnect.addListener(()=>{const e=chrome.runtime.lastError;if(!j.ended)finish(j,{error:e?.message||'保存ツールとの接続が切れました。'})});
     conn.postMessage({...j.msg,cancellable:true});
   }catch(e){finish(j,{error:e.message})}
 }
 notify();
}
function stop(j){
 if(!j||j.ended||j.stopping)return;
 if(!j.native){waiting.splice(waiting.indexOf(j),1);finish(j,{cancelled:true});return}
 j.stopping=true;j.status='停止中…';j.state='stopping';send(j.ui,{status:j.status});notify();
 try{j.native.postMessage({action:'cancel'})}catch{finish(j,{error:'停止指示を送れませんでした'})}
}
function enqueue(msg,link,title,ui){
 const u=new URL(link);
 if([...jobs.values()].some(j=>!j.ended&&j.msg.url===msg.url&&JSON.stringify(j.msg.settings)===JSON.stringify(msg.settings)))throw Error('この動画は同じ設定で受付済みです。');
 const j={id:crypto.randomUUID(),time:Date.now(),msg,link,ui,site:u.hostname.replace(/^www\./,''),title:(title||u.searchParams.get('v')||u.pathname.split('/').filter(Boolean).pop()||u.hostname).slice(0,180),format:(msg.settings?.format||'mp4').toUpperCase(),state:'waiting',status:'順番待ち'};
 jobs.set(j.id,j);waiting.push(j);
 if(active>=limit)send(ui,{status:j.status});
 pump();return j;
}
chrome.runtime.onConnect.addListener(port=>{
 const s=port.sender;
 if(port.name==='downloads'&&isPanel(s)){
   listeners.add(port);port.onDisconnect.addListener(()=>listeners.delete(port));
   ready.then(()=>notify());
   port.onMessage.addListener(async m=>{
     await ready;
     const j=jobs.get(m.id);
     if(m.action==='stop')stop(j);
     if(m.action==='limit'&&[1,2,3].includes(m.value)){
       limit=m.value;chrome.storage.local.set({queueLimit:limit});pump();
     }
     if(m.action==='clear'){
       for(const item of jobs.values())if(item.ended)jobs.delete(item.id);
       notify(true);
     }
     if(m.action==='remove'&&j?.ended){jobs.delete(j.id);notify(true)}
     if(m.action==='retry'&&j?.ended&&j.msg){
       try{enqueue(j.msg,j.link,j.title,null);jobs.delete(j.id);notify(true)}
       catch(e){send(port,{error:e.message})}
     }
   });
   return;
 }
 const quick=port.name==='quick',popup=port.name==='job'&&isPanel(s);
 if(!['quick','job'].includes(port.name)||(!popup&&!fromSite(s)))return;
 let job=null,pending=false,cancelled=false,closed=false;
 port.onDisconnect.addListener(()=>{closed=true;if(job?.ui===port)job.ui=null});
 if(popup&&toolbarJob){
   job=toolbarJob;job.ui=port;
   send(port,{attached:true,url:job.link,status:job.status,stopping:job.stopping});
 }
 port.onMessage.addListener(async data=>{
   if(data.action==='cancel'){cancelled=true;if(job?.ui===port)stop(job);return}
   if(job||pending||(!quick&&(data.action!=='save'||!data.confirmed)))return;
   pending=true;
   try{
     await ready;
     let msg=data;
     if(quick){
     const site=u=>['youtube.com','instagram.com','tiktok.com','reddit.com','threads.com','threads.net','twitter.com','x.com'].find(h=>u.hostname===h||u.hostname.endsWith('.'+h));
     const u=new URL(data.url),h=site(new URL(s.url));
     if(!h||(site(u)!==h&&!(h==='reddit.com'&&/^https:\/\/v\.redd\.it\/[a-z0-9]+\/DASHPlaylist\.mpd$/i.test(u.href)))||u.protocol!=='https:'||u.username||u.password)throw Error('投稿の URL を確認してください。');
     const playlist=h==='youtube.com'&&u.pathname==='/playlist';
     if(h==='youtube.com'&&!playlist&&u.pathname==='/watch')u.searchParams.delete('list');
     const cdn=/^https:\/\/[\w.-]+\.(cdninstagram\.com|fbcdn\.net|threads\.com)\/[^?#]*\.mp4(?:\?|$)/i.test(data.media||'');
     let url=u.href;
     if(cdn&&(h.startsWith('threads.')||(h==='instagram.com'&&!/^\/(?:p|reel|tv)\//.test(u.pathname))))url=data.media;
     const values=(await chrome.storage.local.get('defaults')).defaults||{};
     const settings={format:'mp4',quality:'max',batch:playlist?'1':'0'};
     for(const k of ['format','quality','fps','bitrate','gifwidth','subs','naming'])if(typeof values[k]==='string')settings[k]=values[k];
     settings.format=settings.format.toLowerCase();

       msg={action:'save',url,fallback:data.fallback,confirmed:true,settings};
     }

     if(cancelled){send(port,{cancelled:true});return}
     const title=!popup&&/youtube\.com\/watch/.test(data.url)?s.tab?.title?.replace(/ - YouTube$/,''):'';
     job=enqueue(msg,data.url,title,closed?null:port);
     if(popup&&!job.ended)toolbarJob=job;
   }catch(e){send(port,{error:e.message})}
 });
});
