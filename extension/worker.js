const host='jp.videosave.bridge';
function fromSite(s){
 return s.id===chrome.runtime.id&&s.frameId===0&&s.tab&&/^https:\/\/(?:[\w-]+\.)*(?:youtube\.com|instagram\.com|x\.com|twitter\.com|threads\.(?:net|com)|tiktok\.com|reddit\.com)\//i.test(s.url)
}
chrome.runtime.onMessage.addListener((m,s,reply)=>{
 if(!fromSite(s)||!['probe','choose'].includes(m.action))return;
 chrome.runtime.sendNativeMessage(host,{action:m.action}).then(reply,e=>reply({error:e.message}));return true;
});
chrome.runtime.onInstalled.addListener(()=>chrome.runtime.sendNativeMessage(host,{action:'probe'}).catch(()=>{}));
const saving=new Set();
let toolbarJob=null;
chrome.runtime.onConnect.addListener(port=>{
 const s=port.sender,quick=port.name==='quick',popup=port.name==='job'&&s.url===chrome.runtime.getURL('panel.html');
 if(!['quick','job'].includes(port.name)||(!popup&&!fromSite(s)))return;
 let job=null;
 function bind(j){
   job=j;j.ui=port;
   port.onDisconnect.addListener(()=>{if(j.ui===port)j.ui=null});
 }
 if(popup&&toolbarJob){
    bind(toolbarJob);
    port.postMessage({attached:true,url:job.link,status:job.status,stopping:job.stopping});
 }
 port.onMessage.addListener(async data=>{
   if(job){
     if(data.action==='cancel'&&!job.ended&&!job.stopping&&job.ui===port){
       job.stopping=true;
       job.status='停止中…';
       if(job.native)job.native.postMessage({action:'cancel'});
     }
     return;
   }
   if(!quick&&(data.action!=='save'||!data.confirmed))return;
   const j={status:'準備中…',link:data.url,stopping:false,ended:false,native:null};
   bind(j);
   if(popup)toolbarJob=j;
   let key;
   function tell(r){
     if(j.ended)return;
     if(r.status){
       if(j.stopping)return;
       j.status=r.status;
     }else{
       j.ended=true;
       if(key)saving.delete(key);
       if(toolbarJob===j)toolbarJob=null;
     }
     if(j.ui)j.ui.postMessage(r);
     if(j.ended)j.native?.disconnect();
   }
   try{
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
     if(saving.has(url))throw Error('この動画を保存中です。');
     if(saving.size>=3)throw Error('同時保存は3件までです。');
     key=url;saving.add(key);
     const values=(await chrome.storage.local.get('defaults')).defaults||{};
     const settings={format:'mp4',quality:'max',batch:playlist?'1':'0'};
     for(const k of ['format','quality','fps','bitrate','gifwidth','subs','naming'])if(typeof values[k]==='string')settings[k]=values[k];
     settings.format=settings.format.toLowerCase();

       msg={action:'save',url,fallback:data.fallback,confirmed:true,settings};
     }
     if(j.stopping){tell({cancelled:true});return}
     const conn=j.native=chrome.runtime.connectNative(host);
     conn.onMessage.addListener(tell);
     conn.onDisconnect.addListener(()=>{const e=chrome.runtime.lastError;if(!j.ended)tell({error:e?.message||'保存ツールとの接続が切れました。'})});
     conn.postMessage({...msg,cancellable:true});
   }catch(e){tell({error:e.message})}
 });
});
