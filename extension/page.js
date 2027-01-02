(()=>{
'use strict';
const domain=location.hostname, yt=domain==='www.youtube.com', ig=domain.endsWith('instagram.com'), rd=domain.endsWith('reddit.com'), tt=domain.endsWith('tiktok.com'), threads=/threads\.(net|com)$/.test(domain);
const icon='<svg viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3"/></svg>';
const controls=new Map(), tip='左クリックで保存 ・ 右クリックで詳細設定';
let toast,clear;
function notice(text){
 if(!toast){
   toast=document.createElement('div');
   toast.style.cssText='all:initial;position:fixed;z-index:2147483647;left:50%;bottom:24px;transform:translateX(-50%);padding:10px 16px;border-radius:12px;color:white;background:#202020;pointer-events:none;font:14px system-ui;max-width:75vw;overflow-wrap:anywhere';
   toast.setAttribute('role','status');
 }
 toast.textContent=text;if(!toast.isConnected)document.documentElement.append(toast);
 clearTimeout(clear);clear=setTimeout(()=>toast.remove(),4500);
}
function near(node,re){
 for(let n=node,i=0;n&&i<18;i++,n=n.parentElement||n.getRootNode()?.host){
   const links=new Set();
   for(const a of (n.matches('a[href]')?[n]:n.querySelectorAll('a[href]'))){
     try{const u=new URL(a.href,location.href);if(u.hostname.replace(/^www\./,'')!==domain.replace(/^www\./,''))continue;
     const m=u.pathname.match(re);if(m)links.add(m[0])}catch{}
   }
   if(links.size===1)return [...links][0];
   if(links.size>1||n.matches('article,main,body,shreddit-post,[role=dialog],[data-testid=tweet]'))break;
 }
 return location.pathname.match(re)?.[0];
}
const miniSelector='ytd-miniplayer,.ytp-player-minimized,.ytp-miniplayer-active,#movie_player.ytp-miniplayer-ui';
function miniRoot(node){
 return node.closest('ytd-miniplayer')||node.closest(miniSelector);
}
function miniURL(root){
 for(const link of root.querySelectorAll('a[href*="watch?"],a[href*="/shorts/"]')){
   if(link.closest('ytd-playlist-panel-video-renderer:not([selected]),[role="listitem"]:not([aria-current="true"])'))continue;
   const u=new URL(link.href,location.href);
   if(u.origin!==location.origin)continue;
   const id=u.pathname==='/watch'?u.searchParams.get('v'):u.pathname.split('/')[2];
   if(id&&/^[a-zA-Z0-9_-]{11}$/.test(id))return u.origin+'/watch?v='+id;
 }
 const id=root.querySelector('[data-video-id]')?.dataset.videoId||root.dataset.videoId;
 return id&&/^[a-zA-Z0-9_-]{11}$/.test(id)?location.origin+'/watch?v='+id:'';
}
function source(node){
 const player=node.matches('shreddit-player,reddit-video-player')?node:node.querySelector('shreddit-player,reddit-video-player')||node.shadowRoot?.querySelector('shreddit-player,reddit-video-player');
 const v=node.matches('video')?node:node.querySelector('video')||node.shadowRoot?.querySelector('video')||player?.shadowRoot?.querySelector('video');
 if(yt&&miniRoot(node)){
   const url=miniURL(miniRoot(node));
   if(!url)throw new Error('mini');
   return {url,v};
 }
 if(yt)return {url:location.href,v:v||document.querySelector('#movie_player video')};
 let url,media,fallback;
 if(ig||threads){
   const src=v?.currentSrc||v?.src||v?.querySelector('source')?.src;
   if(/^https:\/\/[\w.-]+\.(cdninstagram\.com|fbcdn\.net|threads\.com)\/[^?#]*\.mp4(?:\?|$)/i.test(src||''))media=src;
   let path=ig?igPath(node):near(node,/\/@[^/]+\/post\/[\w-]+/);
   if(path)url=location.origin+path.replace(/^\/reels\//,'/reel/')+(threads?'':'/');
   if(ig&&media&&url)fallback=media; if(!url&&media)url=location.href;
 }else if(rd){
   const post=node.closest('shreddit-post,[data-testid="post-container"],.thing')||node.getRootNode()?.host?.closest('shreddit-post');
   for(const src of [post?.getAttribute('content-href'),player?.getAttribute('src'),v?.currentSrc,post?.querySelector('a[href^="https://v.redd.it/"]')?.href]){
    const match=src?.match(/^https:\/\/v\.redd\.it\/([a-z0-9]+)(?:\/|$|\?)/i);
    if(match){fallback='https://v.redd.it/'+match[1]+'/DASHPlaylist.mpd';break}
   }
   const path=post?.getAttribute('permalink')||post?.getAttribute('data-permalink')||near(node,/\/(?:r\/[^/]+\/|user\/[^/]+\/)?comments\/[\w]+(?:\/[^/]+)?\/?/);
   const id=(post?.getAttribute('id')||post?.getAttribute('data-fullname')||'').match(/^t3_([a-z0-9]+)$/i);
   if(path&&/^\/(?!\/)|^https:\/\/(?:www\.|old\.)?reddit\.com\//i.test(path))url=new URL(path,'https://www.reddit.com').href;
   else if(id)url='https://www.reddit.com/comments/'+id[1]+'/';
   if(!url&&fallback){url=fallback;fallback=undefined}
 }else if(tt){
   const src=v?.currentSrc||v?.src;
   if(/^https:\/\/[\w.-]+\.(tiktokcdn\.com|tiktokv\.com)\/[^?#\s]+(?:\?[^#\s]*)?$/i.test(src||''))fallback=src;
   const path=near(node,/\/@[^/]+\/video\/\d+/);
   if(path)url='https://www.tiktok.com'+path;
   else{
    const id=node.closest('[data-e2e="recommend-list-item-container"],article')?.getAttribute('data-video-id')?.match(/^\d{12,}$/)?.[0]||node.closest('[id^="xgwrapper-"]')?.id.match(/\d{12,}/)?.[0]||v?.id?.match(/\d{12,}/)?.[0];
    if(id)url='https://www.tiktok.com/@_/video/'+id;else if(fallback)url=location.href;
   }
 }else{
   const time=node.closest('article')?.querySelector('time')?.closest('a')?.href;
   const path=near(node,/\/[\w]+\/status\/\d+/);
   url=time||(path&&location.origin+path);
 }
 return {url,media,v,fallback};
}
const ring='<svg class="ring" viewBox="0 0 32 32" width="28" height="28" fill="none" stroke="currentColor" stroke-width="2.6" aria-hidden="true"><circle cx="16" cy="16" r="13" opacity=".25"/><circle class="arc" cx="16" cy="16" r="13" pathLength="100" stroke-linecap="round" stroke-dasharray="100" transform="rotate(-90 16 16)"/><rect class="stop" x="11" y="11" width="10" height="10" rx="1.5" fill="currentColor" stroke="none"/><path class="tick" d="m10 16 4 4 8-9" stroke-linecap="round" stroke-linejoin="round"/></svg>';
function signal(btn,s,label){
 if(!btn)return;
 btn.dataset.s=s;btn.title=label||tip;
 const caption=btn.querySelector('span');
 if(caption){
   if(s==='busy'&&!btn.style.minWidth)btn.style.minWidth=btn.getBoundingClientRect().width+'px';
   if(s!=='busy')btn.style.minWidth='';
   caption.textContent=s==='busy'?(label==='停止中…'?'停止中…':'停止'):'ダウンロード';
 }
 btn.setAttribute('aria-label',s?label:'動画を保存');
 btn.setAttribute('aria-busy',String(s==='busy'));
 const match=label?.match(/(\d+(?:\.\d+)?)%/);
 const exact=!!match&&s==='busy';
 btn.classList.toggle('meter',exact);
 btn.style.setProperty('--remaining',s==='done'?0:exact?100-Math.min(99,+match[1]):73);
 clearTimeout(btn.resetTimer);
 if(s==='done'||s==='error')btn.resetTimer=setTimeout(()=>signal(btn,''),4200);
}
function showJob(btn,job){
 const text=job.stopping?'停止中…':job.status+' ・ もう一度クリックで停止';
 signal(btn,'busy',text);
 btn.setAttribute('aria-label',text);
 btn.onJobChange?.(job);
}
function begin(btn,port,message){
 const task={status:'保存中…',stopping:false};
 btn.task=task;
 const finish=r=>{
   if(btn.task!==task)return;
   btn.task=null;
   const text=r.cancelled?'保存を中止しました':r.error||'保存しました';
   signal(btn,r.cancelled?'':r.error?'error':'done',r.cancelled?'':text);
   if(!btn.onJobChange)notice(text);
   btn.onJobChange?.(null,r);
   port.disconnect();
 };
 task.cancel=()=>{
   if(btn.task!==task||task.stopping)return;
   task.stopping=true;showJob(btn,task);
   try{port.postMessage({action:'cancel'})}catch{finish({error:'停止指示を送れませんでした'})}
 };
 showJob(btn,task);
 port.onMessage.addListener(r=>{
   if(!r.status){finish(r);return}
   if(btn.task===task&&!task.stopping){task.status=r.status;showJob(btn,task)}
 });
 port.onDisconnect.addListener(()=>{const e=chrome.runtime.lastError;if(btn.task===task)finish({error:e?.message||'接続が切れました'})});
 try{port.postMessage(message)}catch(e){finish({error:e.message})}
}
function quick(btn,data){
 if(btn.task){btn.task.cancel();return}
 if(!data.url){notice('投稿の URL が見つかりません。投稿単体で開いてください。');return}
 begin(btn,chrome.runtime.connect({name:'quick'}),{url:data.url,media:data.media,fallback:data.fallback});
}


const menuDrafts=new Map();
let dismiss,menuPoint=null;
function showMenu(event,initial,video,trigger){
 dismiss?.();
 const el=document.createElement('div');
 el.setAttribute('data-vs-menu','');
 el.style.cssText='all:initial!important;display:block!important;position:fixed!important;z-index:2147483647!important;width:min(440px,96vw)!important;left:'+Math.max(4,Math.min(innerWidth-448,event.clientX>innerWidth/2?event.clientX-440:event.clientX))+'px!important;top:8px!important;';
 const root=el.attachShadow({mode:'closed'});
 root.innerHTML="<style>/*! Astryx Neutral 0.7.36 + Astryx Core spacing\nCopyright (c) Meta Platforms, Inc. and affiliates.\nPermission is hereby granted, free of charge, to any person obtaining a copy\nof this software and associated documentation files (the \"Software\"), to deal\nin the Software without restriction, including without limitation the rights\nto use, copy, modify, merge, publish, distribute, sublicense, and/or sell\ncopies of the Software, and to permit persons to whom the Software is\nfurnished to do so, subject to the following conditions:\nThe above copyright notice and this permission notice shall be included in all\ncopies or substantial portions of the Software.\nTHE SOFTWARE IS PROVIDED \"AS IS\", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR\nIMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,\nFITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE\nAUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER\nLIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,\nOUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE\nSOFTWARE. *//*\n * @generated by `astryx theme build` — do not edit manually.\n * Source: src/neutralTheme.ts\n * Command: astryx theme build src/neutralTheme.ts --out dist/theme.css\n * CLI: @astryxdesign/cli@0.7.36\n * Core: @astryxdesign/core@0.7.36\n */\n\n@layer reset, astryx-base, astryx-theme;\n\n@layer reset {\n@scope ([data-astryx-theme=\"neutral\"]) to ([data-astryx-theme]) {\n  :where(h1, h2, h3, h4, h5, h6) {\n    font-family: var(--font-family-heading);\n    color: var(--color-text-primary);\n  }\n\n  :where(h1) {\n    font-size: var(--text-heading-1-size);\n    font-weight: var(--text-heading-1-weight);\n    line-height: var(--text-heading-1-leading);\n  }\n\n  :where(h2) {\n    font-size: var(--text-heading-2-size);\n    font-weight: var(--text-heading-2-weight);\n    line-height: var(--text-heading-2-leading);\n  }\n\n  :where(h3) {\n    font-size: var(--text-heading-3-size);\n    font-weight: var(--text-heading-3-weight);\n    line-height: var(--text-heading-3-leading);\n  }\n\n  :where(h4) {\n    font-size: var(--text-heading-4-size);\n    font-weight: var(--text-heading-4-weight);\n    line-height: var(--text-heading-4-leading);\n  }\n\n  :where(h5) {\n    font-size: var(--text-heading-5-size);\n    font-weight: var(--text-heading-5-weight);\n    line-height: var(--text-heading-5-leading);\n  }\n\n  :where(h6) {\n    font-size: var(--text-heading-6-size);\n    font-weight: var(--text-heading-6-weight);\n    line-height: var(--text-heading-6-leading);\n  }\n\n  :where(p) {\n    font-family: var(--font-family-body);\n    font-size: var(--text-body-size);\n    font-weight: var(--text-body-weight);\n    line-height: var(--text-body-leading);\n    color: var(--color-text-primary);\n  }\n\n  :where(small) {\n    font-size: var(--text-supporting-size);\n    font-weight: var(--text-supporting-weight);\n    line-height: var(--text-supporting-leading);\n    color: var(--color-text-secondary);\n  }\n\n  :where(code, pre) {\n    font-family: var(--font-family-code);\n    font-size: var(--text-code-size);\n    line-height: var(--text-code-leading);\n  }\n\n  :where(hr) {\n    border: none;\n    border-top: 1px solid var(--color-border);\n  }\n}\n}\n\n@layer reset {\n  :root { color-scheme: light dark; }\n}\n\n@layer astryx-theme {\n  html[data-theme=\"light\"] { color-scheme: light; }\n  html[data-theme=\"dark\"] { color-scheme: dark; }\n\n@scope ([data-astryx-theme=\"neutral\"]) to ([data-astryx-theme]) {\n  :scope {\n    --_scaled-font-size-4xs: min(calc(6px * var(--_dynamic-type-caption2, 1)), var(--_scaled-font-size-3xs));\n    --font-size-4xs: var(--_scaled-font-size-4xs);\n    --_scaled-font-size-3xs: min(calc(7px * var(--_dynamic-type-caption2, 1)), var(--_scaled-font-size-2xs));\n    --font-size-3xs: var(--_scaled-font-size-3xs);\n    --_scaled-font-size-2xs: min(calc(8px * var(--_dynamic-type-caption2, 1)), var(--_scaled-font-size-xs));\n    --font-size-2xs: var(--_scaled-font-size-2xs);\n    --_scaled-font-size-xs: min(calc(10px * var(--_dynamic-type-caption1, 1)), var(--_scaled-font-size-sm));\n    --font-size-xs: var(--_scaled-font-size-xs);\n    --_scaled-font-size-sm: min(calc(12px * var(--_dynamic-type-footnote, 1)), var(--_scaled-font-size-base));\n    --font-size-sm: var(--_scaled-font-size-sm);\n    --_scaled-font-size-base: min(calc(14px * var(--_dynamic-type-body, 1)), var(--_scaled-font-size-lg));\n    --font-size-base: var(--_scaled-font-size-base);\n    --_scaled-font-size-lg: min(calc(17px * var(--_dynamic-type-title3, 1)), var(--_scaled-font-size-xl));\n    --font-size-lg: var(--_scaled-font-size-lg);\n    --_scaled-font-size-xl: min(calc(20px * var(--_dynamic-type-title2, 1)), var(--_scaled-font-size-2xl));\n    --font-size-xl: var(--_scaled-font-size-xl);\n    --_scaled-font-size-2xl: min(calc(24px * var(--_dynamic-type-title1, 1)), var(--_scaled-font-size-3xl));\n    --font-size-2xl: var(--_scaled-font-size-2xl);\n    --_scaled-font-size-3xl: min(calc(29px * var(--_dynamic-type-title1, 1)), var(--_scaled-font-size-4xl));\n    --font-size-3xl: var(--_scaled-font-size-3xl);\n    --_scaled-font-size-4xl: min(calc(35px * var(--_dynamic-type-large-title, 1)), var(--_scaled-font-size-5xl));\n    --font-size-4xl: var(--_scaled-font-size-4xl);\n    --_scaled-font-size-5xl: calc(42px * var(--_dynamic-type-large-title, 1));\n    --font-size-5xl: var(--_scaled-font-size-5xl);\n    --text-heading-1-size: var(--font-size-2xl);\n    --text-heading-1-weight: var(--font-weight-semibold);\n    --text-heading-1-leading: 1.3333;\n    --text-heading-2-size: var(--font-size-xl);\n    --text-heading-2-weight: var(--font-weight-semibold);\n    --text-heading-2-leading: 1.4;\n    --text-heading-3-size: var(--font-size-lg);\n    --text-heading-3-weight: var(--font-weight-bold);\n    --text-heading-3-leading: 1.4118;\n    --text-heading-4-size: var(--font-size-base);\n    --text-heading-4-weight: var(--font-weight-bold);\n    --text-heading-4-leading: 1.4286;\n    --text-heading-5-size: var(--font-size-sm);\n    --text-heading-5-weight: var(--font-weight-semibold);\n    --text-heading-5-leading: 1.6667;\n    --text-heading-6-size: var(--font-size-xs);\n    --text-heading-6-weight: var(--font-weight-semibold);\n    --text-heading-6-leading: 1.6;\n    --text-body-size: var(--font-size-base);\n    --text-body-weight: var(--font-weight-normal);\n    --text-body-leading: 1.4286;\n    --text-large-size: var(--font-size-lg);\n    --text-large-weight: var(--font-weight-semibold);\n    --text-large-leading: 1.4118;\n    --text-label-size: var(--font-size-base);\n    --text-label-weight: var(--font-weight-medium);\n    --text-label-leading: 1.4286;\n    --text-code-size: var(--font-size-base);\n    --text-code-weight: var(--font-weight-normal);\n    --text-code-leading: 1.4286;\n    --text-supporting-size: var(--font-size-sm);\n    --text-supporting-weight: var(--font-weight-normal);\n    --text-supporting-leading: 1.6667;\n    --text-display-1-size: var(--font-size-5xl);\n    --text-display-1-weight: var(--font-weight-normal);\n    --text-display-1-leading: 1.2381;\n    --text-display-2-size: var(--font-size-4xl);\n    --text-display-2-weight: var(--font-weight-normal);\n    --text-display-2-leading: 1.2571;\n    --text-display-3-size: var(--font-size-3xl);\n    --text-display-3-weight: var(--font-weight-normal);\n    --text-display-3-leading: 1.3793;\n    --duration-fast-min: 95ms;\n    --duration-fast: 125ms;\n    --duration-fast-max: 165ms;\n    --duration-medium-min: 225ms;\n    --duration-medium: 300ms;\n    --duration-medium-max: 400ms;\n    --duration-slow-min: 525ms;\n    --duration-slow: 700ms;\n    --duration-slow-max: 935ms;\n    --_astryx-pre-tempo-duration-fast-min: 95ms;\n    --_astryx-pre-tempo-duration-fast: 125ms;\n    --_astryx-pre-tempo-duration-fast-max: 165ms;\n    --_astryx-pre-tempo-duration-medium-min: 225ms;\n    --_astryx-pre-tempo-duration-medium: 300ms;\n    --_astryx-pre-tempo-duration-medium-max: 400ms;\n    --_astryx-pre-tempo-duration-slow-min: 525ms;\n    --_astryx-pre-tempo-duration-slow: 700ms;\n    --_astryx-pre-tempo-duration-slow-max: 935ms;\n    --_astryx-motion-tempo: 1;\n    --font-family-body: Figtree, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, Helvetica, Arial, sans-serif;\n    --font-family-heading: Figtree, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, Helvetica, Arial, sans-serif;\n    --font-family-code: ui-monospace, \"SF Mono\", Monaco, Consolas, \"Liberation Mono\", \"Courier New\", monospace;\n    --color-syntax-keyword: light-dark(#6b187c, #efa8ff);\n    --color-syntax-string: light-dark(#0b5615, #a4d6a3);\n    --color-syntax-comment: light-dark(#525252, #b9b9b9);\n    --color-syntax-number: light-dark(#733100, #ffb37e);\n    --color-syntax-function: light-dark(#00458c, #a1caff);\n    --color-syntax-type: light-dark(#6b187c, #efa8ff);\n    --color-syntax-variable: light-dark(#111111, #e2e2e2);\n    --color-syntax-operator: light-dark(#525252, #b9b9b9);\n    --color-syntax-constant: light-dark(#733100, #ffb37e);\n    --color-syntax-tag: light-dark(#8a0011, #ffaea7);\n    --color-syntax-attribute: light-dark(#584400, #eec448);\n    --color-syntax-property: light-dark(#005348, #90d7c8);\n    --color-syntax-punctuation: light-dark(#525252, #b9b9b9);\n    --color-syntax-background: light-dark(#ffffff, #111111);\n    --color-syntax-added: color-mix(in srgb, var(--color-success-muted) 25%, transparent);\n    --color-syntax-removed: color-mix(in srgb, var(--color-error-muted) 25%, transparent);\n    --color-syntax-diff-header: transparent;\n    --color-syntax-added-marker: var(--color-syntax-punctuation);\n    --color-syntax-removed-marker: var(--color-syntax-punctuation);\n    --color-data-categorical-blue: light-dark(#1e81f0, #5aa0f8);\n    --color-data-categorical-orange: light-dark(#d97000, #eb9352);\n    --color-data-categorical-purple: light-dark(#9f3cb5, #b870c9);\n    --color-data-categorical-green: light-dark(#4a984c, #85bb85);\n    --color-data-categorical-pink: light-dark(#e25796, #fd92bd);\n    --color-data-categorical-cyan: light-dark(#00859d, #35a0b7);\n    --color-data-categorical-red: light-dark(#ed5753, #ee736c);\n    --color-data-categorical-teal: light-dark(#009986, #4fb1a0);\n    --color-data-categorical-brown: light-dark(#9e5500, #c67e35);\n    --color-data-categorical-indigo: light-dark(#7b80fa, #a8b2ff);\n    --color-data-neutral: light-dark(#848484, #9e9e9e);\n    --color-data-blue-1: light-dark(#d0e5ff, #d0e5ff);\n    --color-data-blue-2: light-dark(#88bcff, #88bcff);\n    --color-data-blue-3: light-dark(#348ffd, #4a92eb);\n    --color-data-blue-4: light-dark(#0067ce, #346bb1);\n    --color-data-blue-5: light-dark(#00458c, #2b486c);\n    --color-data-shamrock-1: light-dark(#cbeeca, #ceecce);\n    --color-data-shamrock-2: light-dark(#90ca90, #97c897);\n    --color-data-shamrock-3: light-dark(#59a55b, #65a266);\n    --color-data-shamrock-4: light-dark(#2f7d33, #497849);\n    --color-data-shamrock-5: light-dark(#0b5615, #344e34);\n    --color-data-orange-1: light-dark(#ffdac2, #ffdac2);\n    --color-data-orange-2: light-dark(#ff9e55, #f7a266);\n    --color-data-orange-3: light-dark(#d97000, #d1762b);\n    --color-data-orange-4: light-dark(#a54f00, #9b5627);\n    --color-data-orange-5: light-dark(#733100, #603d2a);\n    --color-data-pink-1: light-dark(#ffd5e4, #ffd5e4);\n    --color-data-pink-2: light-dark(#ff90bd, #fd92bd);\n    --color-data-pink-3: light-dark(#e25796, #d76395);\n    --color-data-pink-4: light-dark(#b52970, #a1476e);\n    --color-data-pink-5: light-dark(#83004b, #663449);\n    --color-data-purple-1: light-dark(#f7d5ff, #f7d5ff);\n    --color-data-purple-2: light-dark(#e496f6, #de9ced);\n    --color-data-purple-3: light-dark(#bb5fd1, #b870c9);\n    --color-data-purple-4: light-dark(#9130a7, #895196);\n    --color-data-purple-5: light-dark(#6b187c, #58395f);\n    --color-data-red-1: light-dark(#ffd8d4, #ffd8d4);\n    --color-data-red-2: light-dark(#ff9890, #ff9890);\n    --color-data-red-3: light-dark(#ed5753, #e1645e);\n    --color-data-red-4: light-dark(#c0262c, #a84743);\n    --color-data-red-5: light-dark(#8a0011, #6b3431);\n    --color-data-teal-1: light-dark(#c1eee4, #c6ece3);\n    --color-data-teal-2: light-dark(#74ccbb, #81c9bb);\n    --color-data-teal-3: light-dark(#01a894, #39a593);\n    --color-data-teal-4: light-dark(#007c6d, #2d796c);\n    --color-data-teal-5: light-dark(#005348, #2f4e48);\n    --color-data-yellow-1: light-dark(#ffe193, #fae19e);\n    --color-data-yellow-2: light-dark(#e2b623, #d7b554);\n    --color-data-yellow-3: light-dark(#b18c00, #b18c00);\n    --color-data-yellow-4: light-dark(#836700, #80681f);\n    --color-data-yellow-5: light-dark(#584400, #524521);\n    --color-data-gray-1: light-dark(#e2e2e2, #e2e2e2);\n    --color-data-gray-2: light-dark(#b9b9b9, #b9b9b9);\n    --color-data-gray-3: light-dark(#919191, #919191);\n    --color-data-gray-4: light-dark(#6a6a6a, #6a6a6a);\n    --color-data-gray-5: light-dark(#474747, #474747);\n    --color-background-surface: light-dark(#ffffff, #262626);\n    --color-background-body: light-dark(#f1f1f1, #1b1b1b);\n    --color-background-card: light-dark(#ffffff, #1b1b1b);\n    --color-background-popover: light-dark(#ffffff, #1b1b1b);\n    --color-background-muted: light-dark(#f1f1f1, #1b1b1b);\n    --color-background-inverted: light-dark(#1b1b1b, #ffffff);\n    --color-background-error-inverted: light-dark(#af1320, #be4e49);\n    --color-accent: light-dark(#1b1b1b, #f1f1f1);\n    --color-accent-muted: light-dark(#0000000e, #ffffff0c);\n    --color-neutral: light-dark(#0000000F, #ffffff1A);\n    --color-overlay: light-dark(#00000080, #000000CC);\n    --color-overlay-hover: light-dark(#0000000D, #ffffff0D);\n    --color-overlay-pressed: light-dark(#0000001A, #ffffff1A);\n    --color-text-primary: light-dark(#000000, #ffffff);\n    --color-text-secondary: light-dark(#474747, #9e9e9e);\n    --color-text-disabled: light-dark(#919191, #525252);\n    --color-text-accent: light-dark(#1b1b1b, #f1f1f1);\n    --color-on-dark: #ffffff;\n    --color-on-light: #111111;\n    --color-on-accent: light-dark(#ffffff, #111111);\n    --color-on-success: light-dark(#ffffff, #111111);\n    --color-on-error: light-dark(#ffffff, #111111);\n    --color-on-warning: #111111;\n    --color-info: light-dark(#0074e2, #6d9cfe);\n    --color-info-muted: light-dark(#b9d7ff, #88bcff3D);\n    --color-on-info: light-dark(#ffffff, #111111);\n    --color-text-info: light-dark(#0067ce, #a1caff);\n    --color-text-success: light-dark(#2f7d33, #90ca90);\n    --color-text-warning: light-dark(#836700, #eec448);\n    --color-text-error: light-dark(#c0262c, #ffaea7);\n    --color-on-info-muted: light-dark(#003978, #a1caff);\n    --color-on-success-muted: light-dark(#00490b, #90ca90);\n    --color-on-warning-muted: light-dark(#4b3900, #eec448);\n    --color-on-error-muted: light-dark(#76000c, #ffaea7);\n    --color-icon-accent: light-dark(#1b1b1b, #f1f1f1);\n    --color-icon-primary: light-dark(#000000, #ffffff);\n    --color-icon-secondary: light-dark(#6a6a6a, #9e9e9e);\n    --color-icon-disabled: light-dark(#919191, #525252);\n    --color-success: light-dark(#198100, #64af4c);\n    --color-warning: #ffce2f;\n    --color-error: light-dark(#c9303a, #ff705d);\n    --color-success-muted: light-dark(#bce0bb, #90ca903D);\n    --color-error-muted: light-dark(#ffc4be, #ff98903D);\n    --color-warning-muted: light-dark(#fae19e, #e2b6233D);\n    --color-border: light-dark(#00000014, #ffffff1A);\n    --color-border-emphasized: light-dark(#d4d4d4, #525252);\n    --color-border-control: light-dark(#d4d4d4, #525252);\n    --color-skeleton: light-dark(#d4d4d4, #525252);\n    --color-track: light-dark(#c6c6c6, #5e5e5e);\n    --color-shadow: light-dark(#0000001A, #0000004D);\n    --color-tint-hover: light-dark(#000000, #ffffff);\n    --color-background-red: light-dark(#ffc4be, #5b2b28);\n    --color-border-red: light-dark(#ffaea7, #fa6762);\n    --color-icon-red: light-dark(#76000c, #ff9890);\n    --color-text-red: light-dark(#76000c, #ffaea7);\n    --color-background-orange: light-dark(#ffc7a1, #503424);\n    --color-border-orange: light-dark(#ffc7a1, #df843f);\n    --color-icon-orange: light-dark(#622700, #ff9e55);\n    --color-text-orange: light-dark(#622700, #ffb37e);\n    --color-background-yellow: light-dark(#fae19e, #453a1c);\n    --color-border-yellow: light-dark(#e3c36c, #c29900);\n    --color-icon-yellow: light-dark(#4b3900, #e2b623);\n    --color-text-yellow: light-dark(#4b3900, #eec448);\n    --color-background-green: light-dark(#bce0bb, #2b422b);\n    --color-border-green: light-dark(#aad4a9, #6ab26b);\n    --color-icon-green: light-dark(#00490b, #90ca90);\n    --color-text-green: light-dark(#00490b, #90ca90);\n    --color-background-teal: light-dark(#a9e2d6, #28413c);\n    --color-border-teal: light-dark(#90d7c8, #4fb1a0);\n    --color-icon-teal: light-dark(#00463d, #81c9bb);\n    --color-text-teal: light-dark(#00463d, #90d7c8);\n    --color-background-cyan: light-dark(#9ae2f4, #274046);\n    --color-border-cyan: light-dark(#85d5e9, #49adc4);\n    --color-icon-cyan: light-dark(#004351, #71c7dd);\n    --color-text-cyan: light-dark(#004351, #85d5e9);\n    --color-background-blue: light-dark(#b9d7ff, #253c5a);\n    --color-border-blue: light-dark(#a1caff, #5aa0f8);\n    --color-icon-blue: light-dark(#003978, #88bcff);\n    --color-text-blue: light-dark(#003978, #a1caff);\n    --color-background-purple: light-dark(#f7d5ff, #4a2f51);\n    --color-border-purple: light-dark(#f3bfff, #d885eb);\n    --color-icon-purple: light-dark(#5c0e6c, #e496f6);\n    --color-text-purple: light-dark(#5c0e6c, #eaacf8);\n    --color-background-pink: light-dark(#ffc0d7, #572b3d);\n    --color-border-pink: light-dark(#ffc0d7, #fc78b1);\n    --color-icon-pink: light-dark(#70003f, #fd92bd);\n    --color-text-pink: light-dark(#70003f, #ffa9ca);\n    --color-background-gray: light-dark(#e2e2e2, #303030);\n    --color-border-gray: light-dark(#d4d4d4, #262626);\n    --color-icon-gray: light-dark(#474747, #9e9e9e);\n    --color-text-gray: light-dark(#1b1b1b, #d4d4d4);\n    --radius-none: 0px;\n    --radius-inner: 6px;\n    --radius-element: 10px;\n    --radius-container: 12px;\n    --radius-page: 28px;\n    --radius-chat: 28px;\n    --radius-full: 9999px;\n    --shadow-low: 0 2px 4px light-dark(oklch(0 0 0 / 5%), oklch(0 0 0 / 25%)), 0 4px 8px light-dark(oklch(0 0 0 / 10%), oklch(0 0 0 / 40%)), inset 0 0 0 1px light-dark(transparent, oklch(1 0 0 / 8%));\n    --shadow-med: 0 2px 4px light-dark(oklch(0 0 0 / 5%), oklch(0 0 0 / 35%)), 0 4px 12px light-dark(oklch(0 0 0 / 10%), oklch(0 0 0 / 50%)), inset 0 0 0 1px light-dark(transparent, oklch(1 0 0 / 12%));\n    --shadow-high: 0 4px 6px light-dark(oklch(0 0 0 / 10%), oklch(0 0 0 / 50%)), 0 12px 24px light-dark(oklch(0 0 0 / 15%), oklch(0 0 0 / 70%)), inset 0 0 0 1px light-dark(transparent, oklch(1 0 0 / 15%));\n    --shadow-inset-hover: inset 0px 0px 0px 2px #0074e24D;\n    --shadow-inset-selected: inset 0px 0px 0px 2px #0074e280;\n    --shadow-inset-success: inset 0px 0px 0px 2px #2f7d334D;\n    --shadow-inset-warning: inset 0px 0px 0px 2px #f8d36a4D;\n    --shadow-inset-error: inset 0px 0px 0px 2px #de47454D;\n    --color-icon-info: var(--color-text-info);\n    --color-icon-success: var(--color-text-success);\n    --color-icon-warning: var(--color-text-warning);\n    --color-icon-error: var(--color-text-error);\n    --color-border-info: var(--color-text-info);\n    --color-border-success: var(--color-text-success);\n    --color-border-warning: var(--color-text-warning);\n    --color-border-error: var(--color-text-error);\n    --duration-exit: var(--duration-fast);\n    --astryx-theme-neutral-color-status-fill-accent: light-dark(#0074e2, #6d9cfe);\n  }\n\n  :scope {\n    font-family: var(--font-family-body);\n  }\n\n  .astryx-heading[data-level=\"1\"] {\n    font-family: var(--font-family-heading);\n    font-size: var(--text-heading-1-size);\n    font-weight: var(--text-heading-1-weight);\n    line-height: var(--text-heading-1-leading);\n  }\n\n  .astryx-heading[data-level=\"2\"] {\n    font-family: var(--font-family-heading);\n    font-size: var(--text-heading-2-size);\n    font-weight: var(--text-heading-2-weight);\n    line-height: var(--text-heading-2-leading);\n  }\n\n  .astryx-heading[data-level=\"3\"] {\n    font-family: var(--font-family-heading);\n    font-size: var(--text-heading-3-size);\n    font-weight: var(--text-heading-3-weight);\n    line-height: var(--text-heading-3-leading);\n  }\n\n  .astryx-heading[data-level=\"4\"] {\n    font-family: var(--font-family-heading);\n    font-size: var(--text-heading-4-size);\n    font-weight: var(--text-heading-4-weight);\n    line-height: var(--text-heading-4-leading);\n  }\n\n  .astryx-heading[data-level=\"5\"] {\n    font-family: var(--font-family-heading);\n    font-size: var(--text-heading-5-size);\n    font-weight: var(--text-heading-5-weight);\n    line-height: var(--text-heading-5-leading);\n  }\n\n  .astryx-heading[data-level=\"6\"] {\n    font-family: var(--font-family-heading);\n    font-size: var(--text-heading-6-size);\n    font-weight: var(--text-heading-6-weight);\n    line-height: var(--text-heading-6-leading);\n  }\n\n  .astryx-heading[data-type=\"display-1\"] {\n    font-family: var(--font-family-heading);\n    font-size: var(--text-display-1-size);\n    line-height: var(--text-display-1-leading);\n  }\n\n  .astryx-heading[data-type=\"display-2\"] {\n    font-family: var(--font-family-heading);\n    font-size: var(--text-display-2-size);\n    line-height: var(--text-display-2-leading);\n  }\n\n  .astryx-heading[data-type=\"display-3\"] {\n    font-family: var(--font-family-heading);\n    font-size: var(--text-display-3-size);\n    line-height: var(--text-display-3-leading);\n  }\n\n  .astryx-text[data-type=\"body\"] {\n    font-family: var(--font-family-body);\n    font-size: var(--text-body-size);\n    line-height: var(--text-body-leading);\n  }\n\n  .astryx-text[data-type=\"large\"] {\n    font-family: var(--font-family-body);\n    font-size: var(--text-large-size);\n    line-height: var(--text-large-leading);\n  }\n\n  .astryx-text[data-type=\"label\"] {\n    font-family: var(--font-family-body);\n    font-size: var(--text-label-size);\n    line-height: var(--text-label-leading);\n  }\n\n  .astryx-text[data-type=\"code\"] {\n    font-family: var(--font-family-code);\n    font-size: var(--text-code-size);\n    line-height: var(--text-code-leading);\n  }\n\n  .astryx-text[data-type=\"supporting\"] {\n    font-family: var(--font-family-body);\n    font-size: var(--text-supporting-size);\n    line-height: var(--text-supporting-leading);\n  }\n\n  .astryx-text[data-type=\"display-1\"] {\n    font-family: var(--font-family-heading);\n    font-size: var(--text-display-1-size);\n    line-height: var(--text-display-1-leading);\n  }\n\n  .astryx-text[data-type=\"display-2\"] {\n    font-family: var(--font-family-heading);\n    font-size: var(--text-display-2-size);\n    line-height: var(--text-display-2-leading);\n  }\n\n  .astryx-text[data-type=\"display-3\"] {\n    font-family: var(--font-family-heading);\n    font-size: var(--text-display-3-size);\n    line-height: var(--text-display-3-leading);\n  }\n\n  .astryx-item[data-selected=\"selected\"] {\n    --color-text-secondary: light-dark(#474747, #c6c6c6);\n  }\n\n  .astryx-item[data-selected=\"selected\"]:where(:not(.astryx-checkbox-list-item, .astryx-radio-list-item)) {\n    font-weight: var(--font-weight-semibold);\n  }\n\n  .astryx-command-palette-item[data-selected=\"selected\"] {\n    font-weight: var(--font-weight-semibold);\n  }\n\n  .astryx-tree-list-item-label[data-selected=\"selected\"] {\n    font-weight: var(--font-weight-semibold);\n  }\n\n  .astryx-tree-list-item[data-selected=\"selected\"] {\n    --color-text-secondary: light-dark(#474747, #c6c6c6);\n  }\n\n  .astryx-file-input[data-mode=\"dropzone\"] {\n    --color-text-secondary: light-dark(#474747, #c6c6c6);\n  }\n\n  .astryx-citation[data-variant=\"number\"] {\n    --color-text-secondary: light-dark(#474747, #c6c6c6);\n  }\n\n  .astryx-button[data-variant=\"destructive\"] {\n    background-color: var(--color-error-muted);\n    color: var(--color-on-error-muted);\n  }\n\n  .astryx-badge[data-variant=\"neutral\"] {\n    background-color: var(--color-background-gray);\n    color: var(--color-text-gray);\n  }\n\n  .astryx-badge[data-variant=\"red\"] {\n    background-color: var(--color-background-red);\n    color: var(--color-text-red);\n  }\n\n  .astryx-badge[data-variant=\"orange\"] {\n    background-color: var(--color-background-orange);\n    color: var(--color-text-orange);\n  }\n\n  .astryx-badge[data-variant=\"yellow\"] {\n    background-color: var(--color-background-yellow);\n    color: var(--color-text-yellow);\n  }\n\n  .astryx-badge[data-variant=\"green\"] {\n    background-color: var(--color-background-green);\n    color: var(--color-text-green);\n  }\n\n  .astryx-badge[data-variant=\"teal\"] {\n    background-color: var(--color-background-teal);\n    color: var(--color-text-teal);\n  }\n\n  .astryx-badge[data-variant=\"cyan\"] {\n    background-color: var(--color-background-cyan);\n    color: var(--color-text-cyan);\n  }\n\n  .astryx-badge[data-variant=\"blue\"] {\n    background-color: var(--color-background-blue);\n    color: var(--color-text-blue);\n  }\n\n  .astryx-badge[data-variant=\"purple\"] {\n    background-color: var(--color-background-purple);\n    color: var(--color-text-purple);\n  }\n\n  .astryx-badge[data-variant=\"pink\"] {\n    background-color: var(--color-background-pink);\n    color: var(--color-text-pink);\n  }\n\n  .astryx-badge[data-variant=\"gray\"] {\n    background-color: var(--color-background-gray);\n    color: var(--color-text-gray);\n  }\n\n  .astryx-segmented-control {\n    padding: var(--spacing-1);\n    --_segmented-control-padding: var(--spacing-1);\n  }\n\n  .astryx-segmented-control-item {\n    --color-text-secondary: light-dark(#474747, #c6c6c6);\n  }\n\n  .astryx-segmented-control-item[data-size=\"sm\"] {\n    height: max(calc(var(--size-element-sm) - 8px), 1lh);\n  }\n\n  .astryx-segmented-control-item[data-size=\"md\"] {\n    height: max(calc(var(--size-element-md) - 8px), 1lh);\n  }\n\n  .astryx-segmented-control-item[data-size=\"lg\"] {\n    height: max(calc(var(--size-element-lg) - 8px), 1lh);\n  }\n\n  .astryx-segmented-control-item[data-selected=\"selected\"] {\n    box-shadow: none;\n  }\n\n  .astryx-pagination-item[data-selected=\"selected\"] {\n    font-weight: var(--font-weight-semibold);\n  }\n\n  .astryx-switch {\n    --color-background-gray: var(--color-border-emphasized);\n  }\n\n  .astryx-progress-bar {\n    --color-background-muted: var(--color-border-emphasized);\n  }\n\n  .astryx-progress-bar-fill[data-variant=\"neutral\"] {\n    background-color: light-dark(var(--color-text-secondary), #b9b9b9);\n  }\n\n  .astryx-progress-bar-fill[data-variant=\"disabled\"] {\n    background-color: light-dark(var(--color-text-secondary), #b9b9b9);\n  }\n\n  .astryx-card {\n    --astryx-card-padding: var(--spacing-3);\n  }\n\n  .astryx-card[data-variant=\"blue\"] {\n    --color-text-secondary: light-dark(#474747, #b9b9b9);\n  }\n\n  .astryx-card[data-variant=\"cyan\"] {\n    --color-text-secondary: light-dark(#474747, #b9b9b9);\n  }\n\n  .astryx-card[data-variant=\"green\"] {\n    --color-text-secondary: light-dark(#474747, #b9b9b9);\n  }\n\n  .astryx-card[data-variant=\"orange\"] {\n    --color-text-secondary: light-dark(#474747, #b9b9b9);\n  }\n\n  .astryx-card[data-variant=\"pink\"] {\n    --color-text-secondary: light-dark(#474747, #b9b9b9);\n  }\n\n  .astryx-card[data-variant=\"purple\"] {\n    --color-text-secondary: light-dark(#474747, #b9b9b9);\n  }\n\n  .astryx-card[data-variant=\"red\"] {\n    --color-text-secondary: light-dark(#474747, #b9b9b9);\n  }\n\n  .astryx-card[data-variant=\"teal\"] {\n    --color-text-secondary: light-dark(#474747, #b9b9b9);\n  }\n\n  .astryx-card[data-variant=\"yellow\"] {\n    --color-text-secondary: light-dark(#474747, #b9b9b9);\n  }\n\n  .astryx-calendar-day:where(:not(:disabled, [aria-disabled=\"true\"], [data-in-range=\"in-range\"], [data-selected=\"selected\"])) {\n    color: var(--color-text-secondary);\n  }\n\n  @media (hover: hover) {\n  .astryx-calendar-day:hover:where(:not([data-selected=\"selected\"])):where(:not(:disabled,[aria-disabled=\"true\"])) {\n    color: var(--color-text-primary);\n    font-weight: var(--font-weight-semibold);\n  }\n  }\n\n  .astryx-calendar-day[data-in-range=\"in-range\"]:where(:not(:disabled, [aria-disabled=\"true\"])) {\n    font-weight: var(--font-weight-semibold);\n  }\n\n  .astryx-calendar-day[data-selected=\"selected\"]:where(:not(:disabled, [aria-disabled=\"true\"])) {\n    font-weight: var(--font-weight-semibold);\n  }\n\n  .astryx-date-range-input-preset {\n    font-weight: var(--font-weight-normal);\n  }\n\n  @media (hover: hover) {\n  .astryx-date-range-input-preset:hover:where(:not(:disabled,[aria-disabled=\"true\"])) {\n    color: var(--color-text-primary);\n    text-shadow: -0.017em 0 currentColor, 0.017em 0 currentColor;\n  }\n  }\n\n  .astryx-date-range-input-preset[data-selected=\"selected\"]:where(:not(:disabled, [aria-disabled=\"true\"])) {\n    text-shadow: -0.017em 0 currentColor, 0.017em 0 currentColor;\n  }\n\n  .astryx-section {\n    --astryx-section-padding: var(--spacing-3);\n  }\n\n  .astryx-text[data-color=\"primary\"] { color: var(--color-text-primary); }\n\n  .astryx-heading[data-color=\"primary\"] { color: var(--color-text-primary); }\n\n  .astryx-text[data-color=\"secondary\"] { color: var(--color-text-secondary); }\n\n  .astryx-heading[data-color=\"secondary\"] { color: var(--color-text-secondary); }\n\n  .astryx-text[data-color=\"disabled\"] { color: var(--color-text-disabled); }\n\n  .astryx-heading[data-color=\"disabled\"] { color: var(--color-text-disabled); }\n\n  .astryx-text[data-color=\"placeholder\"] { color: var(--color-text-secondary); }\n\n  .astryx-heading[data-color=\"placeholder\"] { color: var(--color-text-secondary); }\n\n  .astryx-text[data-color=\"accent\"] { color: var(--color-text-accent); }\n\n  .astryx-heading[data-color=\"accent\"] { color: var(--color-text-accent); }\n\n  .astryx-text[data-color=\"inherit\"] { color: inherit; }\n\n  .astryx-heading[data-color=\"inherit\"] { color: inherit; }\n\n  .astryx-text[data-size=\"4xs\"] { font-size: var(--font-size-4xs); }\n\n  .astryx-text[data-size=\"3xs\"] { font-size: var(--font-size-3xs); }\n\n  .astryx-text[data-size=\"2xs\"] { font-size: var(--font-size-2xs); }\n\n  .astryx-text[data-size=\"xsm\"] { font-size: var(--font-size-xs); }\n\n  .astryx-text[data-size=\"sm\"] { font-size: var(--font-size-sm); }\n\n  .astryx-text[data-size=\"base\"] { font-size: var(--font-size-base); }\n\n  .astryx-text[data-size=\"lg\"] { font-size: var(--font-size-lg); }\n\n  .astryx-text[data-size=\"xl\"] { font-size: var(--font-size-xl); }\n\n  .astryx-text[data-size=\"2xl\"] { font-size: var(--font-size-2xl); }\n\n  .astryx-text[data-size=\"3xl\"] { font-size: var(--font-size-3xl); }\n\n  .astryx-text[data-size=\"4xl\"] { font-size: var(--font-size-4xl); }\n\n  .astryx-heading[data-weight=\"normal\"] { font-weight: var(--font-weight-normal); }\n\n  .astryx-heading[data-weight=\"medium\"] { font-weight: var(--font-weight-medium); }\n\n  .astryx-heading[data-weight=\"semibold\"] { font-weight: var(--font-weight-semibold); }\n\n  .astryx-heading[data-weight=\"bold\"] { font-weight: var(--font-weight-bold); }\n}\n}\n\n@layer astryx-theme {\n@media (width < 1024px) and (pointer: coarse) {\n  @scope ([data-astryx-theme=\"neutral\"]) to ([data-astryx-theme]) {\n    :scope:where([data-astryx-theme]) {\n    --_scaled-font-size-4xs: min(calc(7px * var(--_dynamic-type-caption2, 1)), var(--_scaled-font-size-3xs));\n    --font-size-4xs: var(--_scaled-font-size-4xs);\n    --_scaled-font-size-3xs: min(calc(8px * var(--_dynamic-type-caption2, 1)), var(--_scaled-font-size-2xs));\n    --font-size-3xs: var(--_scaled-font-size-3xs);\n    --_scaled-font-size-2xs: min(calc(10px * var(--_dynamic-type-caption2, 1)), var(--_scaled-font-size-xs));\n    --font-size-2xs: var(--_scaled-font-size-2xs);\n    --_scaled-font-size-xs: min(calc(12px * var(--_dynamic-type-caption1, 1)), var(--_scaled-font-size-sm));\n    --font-size-xs: var(--_scaled-font-size-xs);\n    --_scaled-font-size-sm: min(calc(14px * var(--_dynamic-type-footnote, 1)), var(--_scaled-font-size-base));\n    --font-size-sm: var(--_scaled-font-size-sm);\n    --_scaled-font-size-base: min(calc(16px * var(--_dynamic-type-body, 1)), var(--_scaled-font-size-lg));\n    --font-size-base: var(--_scaled-font-size-base);\n    --_scaled-font-size-lg: min(calc(19px * var(--_dynamic-type-title3, 1)), var(--_scaled-font-size-xl));\n    --font-size-lg: var(--_scaled-font-size-lg);\n    --_scaled-font-size-xl: min(calc(22px * var(--_dynamic-type-title2, 1)), var(--_scaled-font-size-2xl));\n    --font-size-xl: var(--_scaled-font-size-xl);\n    --_scaled-font-size-2xl: min(calc(26px * var(--_dynamic-type-title1, 1)), var(--_scaled-font-size-3xl));\n    --font-size-2xl: var(--_scaled-font-size-2xl);\n    --_scaled-font-size-3xl: min(calc(30px * var(--_dynamic-type-title1, 1)), var(--_scaled-font-size-4xl));\n    --font-size-3xl: var(--_scaled-font-size-3xl);\n    --_scaled-font-size-4xl: min(calc(36px * var(--_dynamic-type-large-title, 1)), var(--_scaled-font-size-5xl));\n    --font-size-4xl: var(--_scaled-font-size-4xl);\n    --_scaled-font-size-5xl: calc(42px * var(--_dynamic-type-large-title, 1));\n    --font-size-5xl: var(--_scaled-font-size-5xl);\n    --text-heading-1-size: var(--font-size-2xl);\n    --text-heading-1-weight: var(--font-weight-semibold);\n    --text-heading-1-leading: 1.3846;\n    --text-heading-2-size: var(--font-size-xl);\n    --text-heading-2-weight: var(--font-weight-semibold);\n    --text-heading-2-leading: 1.4545;\n    --text-heading-3-size: var(--font-size-lg);\n    --text-heading-3-weight: var(--font-weight-bold);\n    --text-heading-3-leading: 1.4737;\n    --text-heading-4-size: var(--font-size-base);\n    --text-heading-4-weight: var(--font-weight-bold);\n    --text-heading-4-leading: 1.5;\n    --text-heading-5-size: var(--font-size-sm);\n    --text-heading-5-weight: var(--font-weight-semibold);\n    --text-heading-5-leading: 1.4286;\n    --text-heading-6-size: var(--font-size-xs);\n    --text-heading-6-weight: var(--font-weight-semibold);\n    --text-heading-6-leading: 1.6667;\n    --text-body-size: var(--font-size-base);\n    --text-body-weight: var(--font-weight-normal);\n    --text-body-leading: 1.5;\n    --text-large-size: var(--font-size-lg);\n    --text-large-weight: var(--font-weight-semibold);\n    --text-large-leading: 1.4737;\n    --text-label-size: var(--font-size-base);\n    --text-label-weight: var(--font-weight-medium);\n    --text-label-leading: 1.5;\n    --text-code-size: var(--font-size-base);\n    --text-code-weight: var(--font-weight-normal);\n    --text-code-leading: 1.5;\n    --text-supporting-size: var(--font-size-sm);\n    --text-supporting-weight: var(--font-weight-normal);\n    --text-supporting-leading: 1.4286;\n    --text-display-1-size: var(--font-size-5xl);\n    --text-display-1-weight: var(--font-weight-normal);\n    --text-display-1-leading: 1.2381;\n    --text-display-2-size: var(--font-size-4xl);\n    --text-display-2-weight: var(--font-weight-normal);\n    --text-display-2-leading: 1.2222;\n    --text-display-3-size: var(--font-size-3xl);\n    --text-display-3-weight: var(--font-weight-normal);\n    --text-display-3-leading: 1.4667;\n    --font-family-body: Figtree, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, Helvetica, Arial, sans-serif;\n    --font-family-heading: Figtree, -apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, Helvetica, Arial, sans-serif;\n    --font-family-code: ui-monospace, \"SF Mono\", Monaco, Consolas, \"Liberation Mono\", \"Courier New\", monospace;\n  }\n  }\n}\n}\n\n@layer astryx-theme {\n@scope ([data-astryx-theme=\"neutral\"]) to ([data-astryx-theme]) {\n  [data-astryx-media=\"dark\"], [data-astryx-media=\"light\"] {\n    --color-syntax-keyword: light-dark(#6b187c, #efa8ff);\n    --color-syntax-string: light-dark(#0b5615, #a4d6a3);\n    --color-syntax-comment: light-dark(#525252, #b9b9b9);\n    --color-syntax-number: light-dark(#733100, #ffb37e);\n    --color-syntax-function: light-dark(#00458c, #a1caff);\n    --color-syntax-type: light-dark(#6b187c, #efa8ff);\n    --color-syntax-variable: light-dark(#111111, #e2e2e2);\n    --color-syntax-operator: light-dark(#525252, #b9b9b9);\n    --color-syntax-constant: light-dark(#733100, #ffb37e);\n    --color-syntax-tag: light-dark(#8a0011, #ffaea7);\n    --color-syntax-attribute: light-dark(#584400, #eec448);\n    --color-syntax-property: light-dark(#005348, #90d7c8);\n    --color-syntax-punctuation: light-dark(#525252, #b9b9b9);\n    --color-syntax-background: light-dark(#ffffff, #111111);\n    --color-syntax-added: color-mix(in srgb, var(--color-success-muted) 25%, transparent);\n    --color-syntax-removed: color-mix(in srgb, var(--color-error-muted) 25%, transparent);\n    --color-syntax-added-marker: var(--color-syntax-punctuation);\n    --color-syntax-removed-marker: var(--color-syntax-punctuation);\n    --color-data-categorical-blue: light-dark(#1e81f0, #5aa0f8);\n    --color-data-categorical-orange: light-dark(#d97000, #eb9352);\n    --color-data-categorical-purple: light-dark(#9f3cb5, #b870c9);\n    --color-data-categorical-green: light-dark(#4a984c, #85bb85);\n    --color-data-categorical-pink: light-dark(#e25796, #fd92bd);\n    --color-data-categorical-cyan: light-dark(#00859d, #35a0b7);\n    --color-data-categorical-red: light-dark(#ed5753, #ee736c);\n    --color-data-categorical-teal: light-dark(#009986, #4fb1a0);\n    --color-data-categorical-brown: light-dark(#9e5500, #c67e35);\n    --color-data-categorical-indigo: light-dark(#7b80fa, #a8b2ff);\n    --color-data-neutral: light-dark(#848484, #9e9e9e);\n    --color-data-blue-1: light-dark(#d0e5ff, #d0e5ff);\n    --color-data-blue-2: light-dark(#88bcff, #88bcff);\n    --color-data-blue-3: light-dark(#348ffd, #4a92eb);\n    --color-data-blue-4: light-dark(#0067ce, #346bb1);\n    --color-data-blue-5: light-dark(#00458c, #2b486c);\n    --color-data-shamrock-1: light-dark(#cbeeca, #ceecce);\n    --color-data-shamrock-2: light-dark(#90ca90, #97c897);\n    --color-data-shamrock-3: light-dark(#59a55b, #65a266);\n    --color-data-shamrock-4: light-dark(#2f7d33, #497849);\n    --color-data-shamrock-5: light-dark(#0b5615, #344e34);\n    --color-data-orange-1: light-dark(#ffdac2, #ffdac2);\n    --color-data-orange-2: light-dark(#ff9e55, #f7a266);\n    --color-data-orange-3: light-dark(#d97000, #d1762b);\n    --color-data-orange-4: light-dark(#a54f00, #9b5627);\n    --color-data-orange-5: light-dark(#733100, #603d2a);\n    --color-data-pink-1: light-dark(#ffd5e4, #ffd5e4);\n    --color-data-pink-2: light-dark(#ff90bd, #fd92bd);\n    --color-data-pink-3: light-dark(#e25796, #d76395);\n    --color-data-pink-4: light-dark(#b52970, #a1476e);\n    --color-data-pink-5: light-dark(#83004b, #663449);\n    --color-data-purple-1: light-dark(#f7d5ff, #f7d5ff);\n    --color-data-purple-2: light-dark(#e496f6, #de9ced);\n    --color-data-purple-3: light-dark(#bb5fd1, #b870c9);\n    --color-data-purple-4: light-dark(#9130a7, #895196);\n    --color-data-purple-5: light-dark(#6b187c, #58395f);\n    --color-data-red-1: light-dark(#ffd8d4, #ffd8d4);\n    --color-data-red-2: light-dark(#ff9890, #ff9890);\n    --color-data-red-3: light-dark(#ed5753, #e1645e);\n    --color-data-red-4: light-dark(#c0262c, #a84743);\n    --color-data-red-5: light-dark(#8a0011, #6b3431);\n    --color-data-teal-1: light-dark(#c1eee4, #c6ece3);\n    --color-data-teal-2: light-dark(#74ccbb, #81c9bb);\n    --color-data-teal-3: light-dark(#01a894, #39a593);\n    --color-data-teal-4: light-dark(#007c6d, #2d796c);\n    --color-data-teal-5: light-dark(#005348, #2f4e48);\n    --color-data-yellow-1: light-dark(#ffe193, #fae19e);\n    --color-data-yellow-2: light-dark(#e2b623, #d7b554);\n    --color-data-yellow-3: light-dark(#b18c00, #b18c00);\n    --color-data-yellow-4: light-dark(#836700, #80681f);\n    --color-data-yellow-5: light-dark(#584400, #524521);\n    --color-data-gray-1: light-dark(#e2e2e2, #e2e2e2);\n    --color-data-gray-2: light-dark(#b9b9b9, #b9b9b9);\n    --color-data-gray-3: light-dark(#919191, #919191);\n    --color-data-gray-4: light-dark(#6a6a6a, #6a6a6a);\n    --color-data-gray-5: light-dark(#474747, #474747);\n    --color-background-surface: light-dark(#ffffff, #262626);\n    --color-background-body: light-dark(#f1f1f1, #1b1b1b);\n    --color-background-card: light-dark(#ffffff, #1b1b1b);\n    --color-background-popover: light-dark(#ffffff, #1b1b1b);\n    --color-background-muted: light-dark(#f1f1f1, #1b1b1b);\n    --color-background-inverted: light-dark(#1b1b1b, #ffffff);\n    --color-background-error-inverted: light-dark(#af1320, #be4e49);\n    --color-accent-muted: light-dark(#0000000e, #ffffff0c);\n    --color-neutral: light-dark(#0000000F, #ffffff1A);\n    --color-overlay: light-dark(#00000080, #000000CC);\n    --color-overlay-hover: light-dark(#0000000D, #ffffff0D);\n    --color-overlay-pressed: light-dark(#0000001A, #ffffff1A);\n    --color-text-secondary: light-dark(#474747, #9e9e9e);\n    --color-text-disabled: light-dark(#919191, #525252);\n    --color-text-accent: light-dark(#1b1b1b, #f1f1f1);\n    --color-on-accent: light-dark(#ffffff, #111111);\n    --color-on-success: light-dark(#ffffff, #111111);\n    --color-on-error: light-dark(#ffffff, #111111);\n    --color-info: light-dark(#0074e2, #6d9cfe);\n    --color-info-muted: light-dark(#b9d7ff, #88bcff3D);\n    --color-on-info: light-dark(#ffffff, #111111);\n    --color-text-info: light-dark(#0067ce, #a1caff);\n    --color-text-success: light-dark(#2f7d33, #90ca90);\n    --color-text-warning: light-dark(#836700, #eec448);\n    --color-text-error: light-dark(#c0262c, #ffaea7);\n    --color-on-info-muted: light-dark(#003978, #a1caff);\n    --color-on-success-muted: light-dark(#00490b, #90ca90);\n    --color-on-warning-muted: light-dark(#4b3900, #eec448);\n    --color-on-error-muted: light-dark(#76000c, #ffaea7);\n    --color-icon-accent: light-dark(#1b1b1b, #f1f1f1);\n    --color-icon-secondary: light-dark(#6a6a6a, #9e9e9e);\n    --color-icon-disabled: light-dark(#919191, #525252);\n    --color-success: light-dark(#198100, #64af4c);\n    --color-error: light-dark(#c9303a, #ff705d);\n    --color-success-muted: light-dark(#bce0bb, #90ca903D);\n    --color-error-muted: light-dark(#ffc4be, #ff98903D);\n    --color-warning-muted: light-dark(#fae19e, #e2b6233D);\n    --color-border: light-dark(#00000014, #ffffff1A);\n    --color-border-emphasized: light-dark(#d4d4d4, #525252);\n    --color-border-control: light-dark(#d4d4d4, #525252);\n    --color-skeleton: light-dark(#d4d4d4, #525252);\n    --color-track: light-dark(#c6c6c6, #5e5e5e);\n    --color-shadow: light-dark(#0000001A, #0000004D);\n    --color-tint-hover: light-dark(#000000, #ffffff);\n    --color-background-red: light-dark(#ffc4be, #5b2b28);\n    --color-border-red: light-dark(#ffaea7, #fa6762);\n    --color-icon-red: light-dark(#76000c, #ff9890);\n    --color-text-red: light-dark(#76000c, #ffaea7);\n    --color-background-orange: light-dark(#ffc7a1, #503424);\n    --color-border-orange: light-dark(#ffc7a1, #df843f);\n    --color-icon-orange: light-dark(#622700, #ff9e55);\n    --color-text-orange: light-dark(#622700, #ffb37e);\n    --color-background-yellow: light-dark(#fae19e, #453a1c);\n    --color-border-yellow: light-dark(#e3c36c, #c29900);\n    --color-icon-yellow: light-dark(#4b3900, #e2b623);\n    --color-text-yellow: light-dark(#4b3900, #eec448);\n    --color-background-green: light-dark(#bce0bb, #2b422b);\n    --color-border-green: light-dark(#aad4a9, #6ab26b);\n    --color-icon-green: light-dark(#00490b, #90ca90);\n    --color-text-green: light-dark(#00490b, #90ca90);\n    --color-background-teal: light-dark(#a9e2d6, #28413c);\n    --color-border-teal: light-dark(#90d7c8, #4fb1a0);\n    --color-icon-teal: light-dark(#00463d, #81c9bb);\n    --color-text-teal: light-dark(#00463d, #90d7c8);\n    --color-background-cyan: light-dark(#9ae2f4, #274046);\n    --color-border-cyan: light-dark(#85d5e9, #49adc4);\n    --color-icon-cyan: light-dark(#004351, #71c7dd);\n    --color-text-cyan: light-dark(#004351, #85d5e9);\n    --color-background-blue: light-dark(#b9d7ff, #253c5a);\n    --color-border-blue: light-dark(#a1caff, #5aa0f8);\n    --color-icon-blue: light-dark(#003978, #88bcff);\n    --color-text-blue: light-dark(#003978, #a1caff);\n    --color-background-purple: light-dark(#f7d5ff, #4a2f51);\n    --color-border-purple: light-dark(#f3bfff, #d885eb);\n    --color-icon-purple: light-dark(#5c0e6c, #e496f6);\n    --color-text-purple: light-dark(#5c0e6c, #eaacf8);\n    --color-background-pink: light-dark(#ffc0d7, #572b3d);\n    --color-border-pink: light-dark(#ffc0d7, #fc78b1);\n    --color-icon-pink: light-dark(#70003f, #fd92bd);\n    --color-text-pink: light-dark(#70003f, #ffa9ca);\n    --color-background-gray: light-dark(#e2e2e2, #303030);\n    --color-border-gray: light-dark(#d4d4d4, #262626);\n    --color-icon-gray: light-dark(#474747, #9e9e9e);\n    --color-text-gray: light-dark(#1b1b1b, #d4d4d4);\n    --shadow-low: 0 2px 4px light-dark(oklch(0 0 0 / 5%), oklch(0 0 0 / 25%)), 0 4px 8px light-dark(oklch(0 0 0 / 10%), oklch(0 0 0 / 40%)), inset 0 0 0 1px light-dark(transparent, oklch(1 0 0 / 8%));\n    --shadow-med: 0 2px 4px light-dark(oklch(0 0 0 / 5%), oklch(0 0 0 / 35%)), 0 4px 12px light-dark(oklch(0 0 0 / 10%), oklch(0 0 0 / 50%)), inset 0 0 0 1px light-dark(transparent, oklch(1 0 0 / 12%));\n    --shadow-high: 0 4px 6px light-dark(oklch(0 0 0 / 10%), oklch(0 0 0 / 50%)), 0 12px 24px light-dark(oklch(0 0 0 / 15%), oklch(0 0 0 / 70%)), inset 0 0 0 1px light-dark(transparent, oklch(1 0 0 / 15%));\n    --color-icon-info: var(--color-text-info);\n    --color-icon-success: var(--color-text-success);\n    --color-icon-warning: var(--color-text-warning);\n    --color-icon-error: var(--color-text-error);\n    --color-border-info: var(--color-text-info);\n    --color-border-success: var(--color-text-success);\n    --color-border-warning: var(--color-text-warning);\n    --color-border-error: var(--color-text-error);\n    --astryx-theme-neutral-color-status-fill-accent: light-dark(#0074e2, #6d9cfe);\n  }\n\n  [data-astryx-media=\"dark\"] {\n    color-scheme: dark;\n    --color-text-primary: var(--color-on-dark);\n    --color-icon-primary: var(--color-on-dark);\n    --color-accent: var(--color-on-dark);\n  }\n\n  [data-astryx-media=\"light\"] {\n    color-scheme: light;\n    --color-text-primary: var(--color-on-light);\n    --color-icon-primary: var(--color-on-light);\n    --color-accent: var(--color-on-light);\n  }\n\n  :where(:scope[data-theme=\"dark\"]) [data-astryx-media-dark-page=\"light\"], :where(:scope:not([data-theme=\"light\"], [data-theme=\"dark\"]):not(:is([data-theme=\"light\"], [data-theme=\"dark\"]) *):where(html[data-astryx-scheme=\"dark\"] *)) [data-astryx-media-dark-page=\"light\"] {\n    color-scheme: light;\n    --color-text-primary: var(--color-on-light);\n    --color-icon-primary: var(--color-on-light);\n    --color-accent: var(--color-on-light);\n  }\n\n  @media (prefers-color-scheme: dark) {\n  :where(:scope:not([data-theme=\"light\"], [data-theme=\"dark\"]):not(:is([data-theme=\"light\"], [data-theme=\"dark\"]) *):where(html:not([data-astryx-scheme]) *)) [data-astryx-media-dark-page=\"light\"], :where(:is([data-theme=\"light\"], [data-theme=\"dark\"]) :scope:not([data-theme=\"light\"], [data-theme=\"dark\"])) [data-astryx-media-dark-page=\"light\"] {\n    color-scheme: light;\n    --color-text-primary: var(--color-on-light);\n    --color-icon-primary: var(--color-on-light);\n    --color-accent: var(--color-on-light);\n  }\n  }\n}\n}\nmain{--spacing-1:4px;--spacing-2:8px;--spacing-3:12px;--spacing-4:16px;--spacing-5:20px;}*{box-sizing:border-box}\n[hidden]{display:none!important}\nbody{margin:0;width:424px;background:#1b1b1b}\nmain{color-scheme:dark;direction:ltr;text-align:left;background:var(--color-background-popover);color:var(--color-text-primary);font:14px/1.45 var(--font-family-body);padding:0 var(--spacing-4) var(--spacing-4);scrollbar-width:thin;scrollbar-gutter:auto;overscroll-behavior:contain}\nmain.embedded{max-height:calc(100vh - 20px);overflow:auto;border-radius:var(--radius-container);box-shadow:var(--shadow-high)}\nheader,.line,summary,#save{display:flex;align-items:center;gap:var(--spacing-2)}\nheader{height:56px;font-size:17px;font-weight:600;letter-spacing:-.35px}\nheader span{flex:1}\nheader svg,summary svg,#save svg,#path svg{flex:none;display:block}\nheader #close{width:30px;height:30px;background:transparent;padding:0;font-size:20px;line-height:1}\nlabel{display:block;color:var(--color-text-secondary);font-size:13px;min-width:0}\nsmall{font-size:12px;color:var(--color-text-secondary);font-weight:400}\ninput,button,select{font:inherit;font-size:14px;color:var(--color-text-primary);background:var(--color-background-surface);border-radius:var(--radius-element);min-width:0;height:36px;border:1px solid var(--color-border-control);padding:0 var(--spacing-3)}\ninput,select{width:100%;margin-top:var(--spacing-1)}\nbutton,select,summary{cursor:pointer}\nbutton{font-weight:600;border:0;transition:background .12s}\nbutton:hover,header #close:hover{background:var(--color-background-gray)}\nbutton:disabled{cursor:default;opacity:.5}\n:focus-visible{outline:2px solid var(--color-accent);outline-offset:1px}\n.grid{display:grid;grid-template-columns:1fr 1fr;gap:var(--spacing-3);margin:var(--spacing-3) 0}\n.line label{flex:1}\n.line button{flex:none}\n#path{margin:var(--spacing-3) 0}\n#dir{overflow:hidden;white-space:nowrap;text-overflow:ellipsis;flex:1;font-size:13px;color:var(--color-text-gray)}\n#scope{margin-top:var(--spacing-2)}\n#url{font-size:13px}\n.mini{height:30px;font-size:12px;padding:0 var(--spacing-2);border-radius:var(--radius-inner)}\ndetails{border-top:1px solid var(--color-border)}\nsummary{height:44px;list-style:none;font-weight:500}\nsummary::after{content:\"\";margin:0 6px 3px auto;width:6px;height:6px;border:solid currentColor;border-width:0 1.5px 1.5px 0;transform:rotate(45deg)}\ndetails[open] summary::after{transform:rotate(225deg);margin-bottom:-3px}\ndetails[open]{padding-bottom:var(--spacing-3)}\ndetails .grid{margin-top:var(--spacing-1)}\n#variants{gap:2px;padding:3px;background:var(--color-background-surface);border-radius:var(--radius-element)}\n#variants button{flex:1;padding:0;height:28px;font-weight:500}\n#variants button[aria-pressed=true],#save{color:var(--color-on-accent);background:var(--color-accent)}\n#board{position:relative;overflow:hidden;touch-action:none;user-select:none;cursor:crosshair;margin:var(--spacing-3) auto var(--spacing-2);border-radius:var(--radius-inner);background-color:#363636;background-image:radial-gradient(#555 1px,transparent 1px);background-size:10px 10px}\n#preview{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}\n#box{position:absolute;outline:1.5px solid white;outline-offset:-1.5px;box-shadow:0 0 0 600px #0009;background:linear-gradient(90deg,transparent 33%,#fff5 33%,transparent 33.5%,transparent 66%,#fff5 66%,transparent 66.5%),linear-gradient(transparent 33%,#fff5 33%,transparent 33.5%,transparent 66%,#fff5 66%,transparent 66.5%)}\n#box i{position:absolute;width:12px;height:12px;border-radius:100%;background:white;box-shadow:0 1px 4px #0008}\n#values{display:grid;grid-template-columns:1fr 1fr;gap:10px 16px;margin-top:var(--spacing-3)}\n#values label{display:grid;grid-template-columns:1fr 84px;align-items:center;color:var(--color-text-gray)}\n#values input{margin:0}\n#values input[type=number]{appearance:textfield;cursor:ew-resize;touch-action:none;font-variant-numeric:tabular-nums;text-align:right;height:28px;font-size:13px;border-radius:var(--radius-inner);padding:0 8px}\n#values input::-webkit-inner-spin-button{display:none}\ninput[type=range]{grid-column:1/-1;accent-color:var(--color-accent);height:20px;cursor:ew-resize;padding:0;touch-action:none}\nfooter{padding-top:var(--spacing-3);border-top:1px solid var(--color-border)}\n#status{max-height:70px;overflow:auto;overflow-wrap:anywhere;font-size:13px}\n#status:not(:empty){margin-bottom:var(--spacing-2)}\n#status.bad{color:var(--color-text-error)}\n#save{width:100%;justify-content:center;height:40px}\n#save:hover{opacity:.87}\n@media(max-width:400px){#values label{grid-template-columns:1fr 64px}.line{flex-wrap:wrap}}\n\n#trim{font-variant-numeric:tabular-nums}\n#monitor{background:#080808;position:relative;overflow:hidden;border-radius:var(--radius-inner);height:clamp(125px,29vh,225px);display:grid;place-items:center}\n#cutFrame{width:100%;height:100%;object-fit:contain;position:absolute;inset:0}\n#waiting,#cutNow{position:absolute;color:white;background:#000b;border-radius:5px;padding:3px 7px;font:12px/1.4 \"Consolas\",monospace}\n#cutNow{bottom:7px;left:8px}\n#waiting{font-family:inherit}\n#cutBar{margin-top:9px;gap:5px;flex-wrap:wrap}\n#cutBar .mini{height:29px;padding:0 7px}\n#magnify{gap:8px;margin:8px 0 0;color:var(--color-text-secondary)}\n#magnify input{flex:1;min-width:0;margin:0}\n#magnify output{font:12px Consolas,monospace;text-align:right;min-width:42px}\n#magnify button{height:25px}\n#resetSettings{background:transparent;color:var(--color-text-secondary);font-weight:500}\n#resetSettings:hover{background:var(--color-background-gray);color:var(--color-text-primary)}\n#cutBar #audition{min-width:94px;color:var(--color-on-accent);background:var(--color-accent)}\n.spacer{flex:1}\n#timeTrack{margin:7px 16px 0;touch-action:none;user-select:none;cursor:pointer;position:relative;padding-bottom:5px}\n#trim #timeScroll{display:block;appearance:none;height:17px;padding:0;margin:0 0 2px;background:transparent;border:0;box-shadow:none;cursor:ew-resize}\n#timeScroll::-webkit-slider-runnable-track{height:6px;background:#ffffff18;border-radius:5px}\n#timeScroll::-webkit-slider-thumb{appearance:none;height:6px;width:var(--window-width);border-radius:5px;background:#aaa}\n#timeScroll:hover::-webkit-slider-thumb,#timeScroll:focus-visible::-webkit-slider-thumb{background:#eee}\n#timeScroll:active::-webkit-slider-thumb{background:white}\n#ruler{position:relative;font:12px/22px Consolas,monospace;color:var(--color-text-gray);height:24px}\n#ruler span{position:absolute;pointer-events:none;white-space:nowrap}\n#ruler.pan{cursor:grab}\n#ruler.pan:active{cursor:grabbing}\n#cutRail{height:38px;position:relative;border-radius:4px;background:var(--color-background-surface);isolation:isolate}\n#cutRail:before{content:\"\";position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,#fffb 1px,transparent 1px) var(--shift) 0/var(--major) 15px repeat-x,linear-gradient(90deg,#fff5 1px,transparent 1px) var(--shift) 0/var(--minor) 7px repeat-x}\n#cutBand{position:absolute;inset-block:0;background:#ffffff38;border-block:2px solid var(--color-accent);cursor:grab}\n#cutBand:after{content:\"\";position:absolute;top:54%;left:50%;transform:translate(-50%,-50%);width:min(14px,65%);height:10px;background:repeating-linear-gradient(90deg,#fff9 0 2px,transparent 2px 6px)}\n#cutBand:active{cursor:grabbing}\n#cutRail .grip{background:var(--color-accent);position:absolute;top:-1px;width:16px;height:40px;padding:0;cursor:ew-resize;touch-action:none;border-radius:0 6px 6px 0;z-index:2}\n#cutRail #cutIn{transform:translateX(-100%);border-radius:6px 0 0 6px}\n#cutRail .grip:after{content:\"\";position:absolute;inset:12px 7px;border-radius:2px;background:var(--color-on-accent)}\n#cutHead{position:absolute;top:-4px;height:46px;width:2px;transform:translateX(-1px);background:#fff;box-shadow:0 0 2px #000;cursor:ew-resize;z-index:1;touch-action:none}\n#cutHead:before{content:\"\";position:absolute;width:12px;height:11px;background:#fff;left:-5px;top:0;clip-path:polygon(0 0,100% 0,100% 50%,50% 100%,0 50%)}\n#cutHead:after{content:\"\";position:absolute;inset:0 -5px}\n#cutFields input{font:14px Consolas,monospace;height:33px;cursor:ew-resize;touch-action:none}\n#cutFields input[data-scrub]{caret-color:transparent;user-select:none;border-color:var(--color-accent)}\n#cutFields{margin:5px 0 8px;gap:10px}\n#cutActions{gap:5px}\n#cutError{display:block;margin-top:6px;color:var(--color-text-error)}\n#duration{font-variant-numeric:tabular-nums}\n#noCut{padding:2px 0 7px}\n#loadCut{margin:4px 0}\n\n\n</style><main class=\"embedded\" data-astryx-theme=\"neutral\" data-theme=\"dark\"><header><span>ダウンロード設定</span><button id=\"resetSettings\" class=\"mini\" title=\"この動画の編集と形式を初期状態に戻す\">リセット</button><button id=\"close\" aria-label=\"閉じる\">×</button></header>\n<label>動画・投稿の URL<input id=\"url\" type=\"url\" placeholder=\"https://…\" autocomplete=\"off\"></label>\n<select aria-label=\"対象\" id=\"scope\" hidden><option value=\"0\">この動画のみ</option><option value=\"1\">プレイリストを保存</option></select>\n<div class=\"grid\" id=\"range\" hidden><label>先頭の番号<input id=\"first\" type=\"number\" min=\"1\" value=\"1\"></label><label>最後の番号<input id=\"last\" type=\"number\" min=\"1\" placeholder=\"最後まで\"></label></div>\n<div class=\"grid\"><label>形式<select id=\"format\"><optgroup label=\"動画\"><option>MP4</option><option>MKV</option><option>WebM</option><option>MOV</option></optgroup><optgroup label=\"音声\"><option>MP3</option><option>M4A</option><option>WAV</option><option>FLAC</option><option>Opus</option></optgroup><optgroup label=\"アニメーション\"><option>GIF</option></optgroup></select></label>\n<label id=\"qualityRow\">画質の上限<select id=\"quality\"><option value=\"max\">最高画質</option><option value=\"1080\">1080p</option><option value=\"2160\">2160p</option><option value=\"1440\">1440p</option><option value=\"720\">720p</option><option value=\"480\">480p</option><option value=\"360\">360p</option></select></label>\n<label id=\"audioRow\" hidden>音声の品質<select id=\"bitrate\"><option value=\"192\">192 kbps</option><option value=\"128\">128 kbps</option><option value=\"256\">256 kbps</option><option value=\"320\">320 kbps</option></select></label>\n<label id=\"gifRow\" hidden>GIF の幅<select id=\"gifwidth\"><option value=\"480\">480 px</option><option value=\"320\">320 px</option><option value=\"640\">640 px</option><option value=\"960\">960 px</option><option value=\"original\">元のサイズ</option></select></label></div>\n<div class=\"line\" id=\"path\"><svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\" aria-hidden=\"true\"><path d=\"M3 6a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z M3 10h18\"/></svg><span id=\"dir\">保存先を確認中…</span><button id=\"choose\" class=\"mini\">保存先を変更</button></div>\n<details id=\"trim\"><summary><svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\" aria-hidden=\"true\"><path d=\"M8 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Zm0 10a3 3 0 1 1-6 0 3 3 0 0 1 6 0ZM7 9l14 11M7 15 21 4\"/></svg>切り抜き <small id=\"duration\"></small></summary>\n<div id=\"trimmer\" hidden>\n <div id=\"monitor\"><canvas id=\"cutFrame\" width=\"640\" height=\"360\" aria-label=\"切り抜きプレビュー\"></canvas><span id=\"waiting\" hidden>読み込み中…</span><output id=\"cutNow\"></output></div>\n <div class=\"line\" id=\"cutBar\">\n  <button type=\"button\" id=\"audition\" class=\"mini\">▶ 区間再生</button>\n  <button type=\"button\" id=\"fromHere\" class=\"mini\" title=\"再生位置から選択範囲の終わりまで\">▶ ここから再生</button>\n  <span class=\"spacer\"></span>\n  <button class=\"mini\" id=\"earlier\" title=\"0.1秒戻る\">−0.1秒</button><button class=\"mini\" id=\"later\" title=\"0.1秒進む\">＋0.1秒</button>\n </div>\n <div class=\"line\" id=\"magnify\">\n  <svg viewBox=\"0 0 20 20\" width=\"17\" height=\"17\" fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.8\" aria-hidden=\"true\"><circle cx=\"8\" cy=\"8\" r=\"5.7\"/><path d=\"m12 12 5.4 5.4\"/></svg>\n  <input id=\"zoom\" type=\"range\" min=\"0\" max=\"1000\" step=\"1\" value=\"0\" aria-label=\"タイムラインのズーム\" title=\"Alt＋ホイールで拡大・縮小\">\n  <output id=\"factor\" for=\"zoom\"></output>\n  <button class=\"mini\" id=\"fit\" title=\"動画全体を表示\">全体</button>\n </div>\n <div id=\"timeTrack\">\n  <div id=\"ruler\" aria-hidden=\"true\" title=\"Alt＋ホイールで拡大・縮小 · 左右ドラッグで移動\"></div>\n  <div id=\"cutRail\">\n   <div id=\"cutBand\" title=\"左右にドラッグで区間を移動\"></div>\n   <div id=\"cutHead\" role=\"slider\" aria-label=\"再生位置\" tabindex=\"0\"></div>\n   <button class=\"grip\" id=\"cutIn\" role=\"slider\" aria-label=\"開始位置\" title=\"開始位置\"></button>\n   <button class=\"grip\" id=\"cutOut\" role=\"slider\" aria-label=\"終了位置\" title=\"終了位置\"></button>\n  </div>\n </div>\n <input type=\"range\" id=\"timeScroll\" hidden min=\"0\" max=\"1\" value=\"0\" step=\"1\" aria-label=\"タイムラインの横スクロール\" aria-controls=\"timeTrack\" title=\"左右にドラッグ、または Shift＋ホイールで移動\">\n</div>\n<div id=\"noCut\" hidden><small id=\"noCutText\"></small><button class=\"mini\" id=\"loadCut\" hidden>プレビューを読み込む</button></div>\n<div class=\"grid\" id=\"cutFields\"><label>開始<input id=\"start\" placeholder=\"00:00.000\" autocomplete=\"off\"></label><label>終了<input id=\"end\" placeholder=\"最後まで\" autocomplete=\"off\"></label></div>\n<div class=\"line\" id=\"cutActions\"><button id=\"in\" class=\"mini\">現在位置を開始に</button><button id=\"out\" class=\"mini\">現在位置を終了に</button><span class=\"spacer\"></span><button id=\"clear\" class=\"mini\">解除</button></div>\n<small id=\"cutError\" role=\"status\" hidden></small>\n\n\n</details>\n<details id=\"crop\"><summary><svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\" aria-hidden=\"true\"><path d=\"M6 3v13a2 2 0 0 0 2 2h13M3 6h13a2 2 0 0 1 2 2v13\"/></svg>クロップ <small id=\"size\"></small></summary>\n<div class=\"line\" id=\"variants\"><button class=\"mini\">全体</button><button class=\"mini\">自由</button><button class=\"mini\">16:9</button><button class=\"mini\">9:16</button><button class=\"mini\">1:1</button><button class=\"mini\">4:5</button></div>\n<div id=\"board\"><canvas id=\"preview\" hidden></canvas><div id=\"box\"></div></div><button class=\"mini\" id=\"refreshFrame\">映像更新</button> <small id=\"caption\">枠をドラッグして範囲を指定</small>\n<div class=\"line\" id=\"values\"><label for=\"x\">左 %<input id=\"x\" type=\"number\" min=\"0\" max=\"99\" step=\"any\" title=\"左右ドラッグで調整 ・ Shift で微調整\" value=\"0\"><input id=\"xRange\" type=\"range\" aria-label=\"左 %\" min=\"0\" max=\"100\" step=\"0.1\"></label><label for=\"y\">上 %<input id=\"y\" type=\"number\" min=\"0\" max=\"99\" step=\"any\" title=\"左右ドラッグで調整 ・ Shift で微調整\" value=\"0\"><input id=\"yRange\" type=\"range\" aria-label=\"上 %\" min=\"0\" max=\"100\" step=\"0.1\"></label><label for=\"w\">幅 %<input id=\"w\" type=\"number\" min=\"1\" max=\"100\" step=\"any\" title=\"左右ドラッグで調整 ・ Shift で微調整\" value=\"100\"><input id=\"wRange\" type=\"range\" aria-label=\"幅 %\" min=\"1\" max=\"100\" step=\"0.1\"></label><label for=\"h\">高さ %<input id=\"h\" type=\"number\" min=\"1\" max=\"100\" step=\"any\" title=\"左右ドラッグで調整 ・ Shift で微調整\" value=\"100\"><input id=\"hRange\" type=\"range\" aria-label=\"高さ %\" min=\"1\" max=\"100\" step=\"0.1\"></label></div></details>\n<details id=\"advanced\"><summary><svg width=\"18\" height=\"18\" viewBox=\"0 0 24 24\" stroke=\"currentColor\" stroke-width=\"1.75\" stroke-linecap=\"round\" stroke-linejoin=\"round\" fill=\"none\" aria-hidden=\"true\"><path d=\"M3 7h4m4 0h10M3 17h10m4 0h4M11 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm6 10a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z\"/></svg>詳細設定</summary><div class=\"grid\">\n<label id=\"fpsRow\">出力 fps<input id=\"fps\" list=\"rates\" placeholder=\"元のまま\" inputmode=\"decimal\"><datalist id=\"rates\"></datalist></label>\n<label>ファイル名<select id=\"naming\"><option value=\"title\">タイトル ＋ ID</option><option value=\"date\">日付 ＋ タイトル</option><option value=\"channel\">投稿者 ＋ タイトル</option><option value=\"id\">ID のみ</option></select></label>\n<label id=\"subRow\">字幕ファイル<select id=\"subs\"><option value=\"none\">なし</option><option value=\"ja\">日本語</option><option value=\"en\">英語</option><option value=\"both\">日本語・英語</option></select></label></div>\n<button class=\"mini\" id=\"remember\">形式と詳細設定を記憶</button></details>\n<footer><div id=\"status\" role=\"status\"></div><button id=\"save\" disabled>ダウンロード</button></footer>\n</main>";
 document.documentElement.append(el);
 const grip=root.querySelector('header');
 const title='ドラッグで移動 ・ ダブルクリックで位置を戻す';
 grip.title=title;
 grip.querySelector('#close').title='閉じる';
 grip.insertAdjacentHTML('afterbegin','<svg width="14" height="18" viewBox="0 0 14 18" fill="currentColor" aria-hidden="true"><circle cx="4" cy="3" r="1.45"/><circle cx="10" cy="3" r="1.45"/><circle cx="4" cy="9" r="1.45"/><circle cx="10" cy="9" r="1.45"/><circle cx="4" cy="15" r="1.45"/><circle cx="10" cy="15" r="1.45"/></svg>');
 const style=document.createElement('style');
 style.textContent='main.embedded{scroll-padding-top:60px}main.embedded header{position:sticky;top:0;z-index:5;touch-action:none;user-select:none;cursor:grab;background:var(--color-background-popover);margin-inline:calc(-1 * var(--spacing-4));padding-inline:var(--spacing-4)}header>svg{color:var(--color-icon-secondary)}header[data-drag]{cursor:grabbing}';
 root.append(style);
 let grab=null;
 function align(){
  const {width,height}=el.getBoundingClientRect();
  const x=menuPoint?.x??(event.clientX>innerWidth/2?event.clientX-width:event.clientX);
  const y=menuPoint?.y??(event.clientY-24);
  const px=Math.min(8,Math.max(0,(innerWidth-width)/2));
  el.style.setProperty('left',Math.max(px,Math.min(x,innerWidth-width-px))+'px','important');
  el.style.setProperty('top',Math.max(8,Math.min(y,innerHeight-height-8))+'px','important');
 }
 grip.addEventListener('pointerdown',e=>{
  if(e.button!==0||!e.isPrimary||e.target.closest('button'))return;
  e.preventDefault();
  const b=el.getBoundingClientRect();
  grab={id:e.pointerId,dx:e.clientX-b.left,dy:e.clientY-b.top};
  grip.setPointerCapture(e.pointerId);grip.toggleAttribute('data-drag',true);
 });
 grip.addEventListener('pointermove',e=>{
  if(grab?.id!==e.pointerId)return;
  menuPoint={x:e.clientX-grab.dx,y:e.clientY-grab.dy};
  align();
 });
 const release=e=>{
  if(grab?.id!==e.pointerId)return;
  grab=null;grip.removeAttribute('data-drag');
 };
 for(const name of ['pointerup','pointercancel','lostpointercapture'])grip.addEventListener(name,release);
 grip.addEventListener('dblclick',e=>{if(!e.target.closest('button')){menuPoint=null;align()}});
 window.addEventListener('resize',align);

 const observer=new ResizeObserver(align);observer.observe(el);align();
 const cropSection=root.querySelector('#crop'),sheet=root.querySelector('main');
 const reveal=new ResizeObserver(()=>{
   if(cropSection.open&&cropSection.offsetHeight>90&&sheet.scrollHeight>sheet.clientHeight){
    sheet.scrollTop=Math.max(0,cropSection.offsetTop-62);
   }
 });
 reveal.observe(cropSection);
 function outside(e){if(!e.composedPath().includes(el))dismiss()}
 function key(e){if(e.key==='Escape'){e.stopPropagation();dismiss()}}
 dismiss=()=>{saveDraft();cut.release();trigger.onJobChange=null;window.removeEventListener('resize',align);observer.disconnect();reveal.disconnect();el.remove();document.removeEventListener('pointerdown',outside,true);document.removeEventListener('keydown',key,true);document.removeEventListener('yt-navigate-start',dismiss);dismiss=null};
 document.addEventListener('pointerdown',outside,true);document.addEventListener('keydown',key,true);document.addEventListener('yt-navigate-start',dismiss);
 root.querySelector('#close').onclick=dismiss;
 for(const type of ['click','keydown','keyup','contextmenu','pointerdown','pointerup','mousedown','mouseup'])el.addEventListener(type,e=>e.stopPropagation());
 'use strict';
const $=id=>root.querySelector('#'+id), host='jp.videosave.bridge';
let data={}, ready=false, running=false, stopping=false, ratio=16/9, drag;
const keys=['format','quality','fps','naming','subs','gifwidth','bitrate'];
const coords=['x','y','w','h'];
const vals=keys=>Object.fromEntries(keys.map(k=>[k,$(k).value.trim()]));
function status(s,bad=false){$('status').textContent=s;$('status').classList.toggle('bad',bad)}
function refresh(){
 const fmt=$('format').value, audio=['MP3','M4A','WAV','FLAC','Opus'].includes(fmt),gif=fmt==='GIF';
 $('audioRow').hidden=!audio||['WAV','FLAC'].includes(fmt);$('gifRow').hidden=!gif;
 $('fpsRow').hidden=$('crop').hidden=audio;$('qualityRow').hidden=gif||audio;
 $('subRow').hidden=audio||gif||!!$('start').value||!!$('end').value;
 $('fps').placeholder=gif?'12':'元のまま';
 $('duration').textContent=$('start').value||$('end').value?($('start').value||'0')+' – '+($('end').value||'最後'):'';
 $('range').hidden=$('scope').hidden||$('scope').value!=='1';
 $('save').disabled=stopping||(!ready&&!running);
 $('save').innerHTML='<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="M12 3v12m-5-5 5 5 5-5M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3"/></svg>' +($('range').hidden?'ダウンロード':'リストをダウンロード');
 if(running)$('save').textContent=stopping?'停止中…':'■　停止';
}
let lock=0;
const clamp=(n,min,max)=>Math.max(min,Math.min(n,max));
const read=()=>coords.map(k=>+$(k).value);
function paint(values){
 const a=values.map(n=>+n.toFixed(3));
 a[0]=clamp(a[0],0,99);a[1]=clamp(a[1],0,99);
 a[2]=clamp(a[2],1,100-a[0]);a[3]=clamp(a[3],1,100-a[1]);
 coords.forEach((k,i)=>{$(k).value=+a[i].toFixed(3);$(k+'Range').value=$(k).value});
 const [x,y,w,h]=read();
 Object.assign($('box').style,{left:x+'%',top:y+'%',width:w+'%',height:h+'%',cursor:w===100&&h===100&&!lock?'crosshair':'move'});
 $('size').textContent=x||y||w!==100||h!==100?w.toFixed(1)+' × '+h.toFixed(1)+'%':'';
 $('xRange').max=100-w;$('yRange').max=100-h;
 $('wRange').max=lock?Math.min(100,100*lock):100;
 $('hRange').max=lock?Math.min(100,100/lock):100;
 coords.forEach(k=>{$(k+'Range').value=$(k).value});
}
function preset(button){
 for(const b of $('variants').children)b.setAttribute('aria-pressed',String(b===button));
 const [a,b]=button.textContent.split(':').map(Number);
 lock=b?a/b/ratio:0;
 const w=lock?Math.min(100,100*lock):100,h=lock?w/lock:100;
 if(button.textContent==='自由')paint(read());else paint([(100-w)/2,(100-h)/2,w,h]);
}
$('variants').onclick=e=>{const b=e.target.closest('button');if(b)preset(b)};
function adjust(k,n,initial){
 let [x,y,w,h]=initial;
 if(k==='x')x=clamp(n,0,100-w);
 if(k==='y')y=clamp(n,0,100-h);
 if(k==='w'||k==='h'){
   if(lock){w=clamp(k==='w'?n:n*lock,Math.max(1,lock),Math.min(100,100*lock));h=w/lock}
   else if(k==='w')w=clamp(n,1,100);else h=clamp(n,1,100);
   x=Math.min(x,100-w);y=Math.min(y,100-h);
 }
 paint([x,y,w,h]);
}
coords.forEach((k,i)=>{
 const field=$(k), slider=$(k+'Range');
 let start,edit;
 field.onfocus=()=>edit=read();
 field.onchange=()=>{adjust(k,field.value===''?edit[i]:+field.value,edit||read());edit=read()};
 field.onkeydown=e=>{if(e.key==='Enter')field.blur()};
 field.onpointerdown=e=>{
  if(e.button!==0)return;
  start={x:e.clientX,values:read()};field.setPointerCapture(e.pointerId);
 };
 field.onpointermove=e=>{
  if(!start||!e.buttons)return;
  const dx=e.clientX-start.x;
  if(!start.moved&&Math.abs(dx)<3)return;
  start.moved=true;
  adjust(k,start.values[i]+dx*(e.shiftKey?.05:.25),start.values);
  edit=read();
 };
 field.onlostpointercapture=()=>{start=null};
 slider.oninput=()=>adjust(k,+slider.value,read());
});

function source(){
 let u;try{u=new URL($('url').value.trim())}catch{}
 const list=u&&/(^|\.)youtube\.com$|^youtu\.be$/.test(u.hostname)&&u.searchParams.has('list');
 $('scope').hidden=!list;$('scope').disabled=!!list&&u.pathname==='/playlist';
 $('scope').value=$('scope').disabled?'1':'0';
 const same=$('url').value===data.url;
 ratio=(same&&data.ratio)||16/9;
 $('board').style.aspectRatio=String(ratio);
 $('board').style.width='min(100%,'+Math.round(Math.min(366,innerHeight*.39)*ratio)+'px)';
 $('board').style.backgroundImage=same&&data.thumb?'url('+data.thumb+')':'';
 $('caption').textContent=same&&data.thumb?'ドラッグで範囲指定':'模式図 ・ ドラッグで範囲指定';
 $('in').hidden=$('out').hidden=!same||!Number.isFinite(data.time);
 $('start').value=$('end').value='';preset($('variants').firstElementChild);preview();refresh();
}
function point(e){
 const r=$('board').getBoundingClientRect();
 return [Math.min(100,Math.max(0,(e.clientX-r.left)*100/r.width)),Math.min(100,Math.max(0,(e.clientY-r.top)*100/r.height))];
}
const board=$('board'),box=$('box');
for(const d of ['nw','ne','sw','se','n','s','w','e']){
 const h=document.createElement('i');h.dataset.edge=d;
 h.style.cssText='cursor:'+d+'-resize;'+(d.includes('w')?'left:0':d.includes('e')?'right:0':'left:calc(50% - 6px)')+';'+(d.includes('n')?'top:0':d.includes('s')?'bottom:0':'top:calc(50% - 6px)');
 box.append(h);
}
board.onpointerdown=e=>{
 if(e.button!==0)return;
 e.preventDefault();
 const [x,y,w,h]=read(),[a,b]=point(e);
 const mode=e.target.dataset.edge||((lock||w<100||h<100)&&a>=x&&a<=x+w&&b>=y&&b<=y+h?'move':'draw');
 drag={x,y,w,h,a,b,mode};board.setPointerCapture(e.pointerId)
};
board.onpointermove=e=>{
 if(!drag)return;
 const [u,v]=point(e),{x,y,w,h,a,b,mode}=drag;
 if(mode==='move'){paint([clamp(x+u-a,0,100-w),clamp(y+v-b,0,100-h),w,h]);return}
 if(lock){
  const draw=mode==='draw';
  const sx=draw?(u>=a?1:-1):mode.includes('w')?-1:mode.includes('e')?1:0;
  const sy=draw?(v>=b?1:-1):mode.includes('n')?-1:mode.includes('s')?1:0;
  const cx=draw?a:x+(1-sx)*w/2,cy=draw?b:y+(1-sy)*h/2;
  const span=(c,s)=>s<0?c:s>0?100-c:2*Math.min(c,100-c);
  const m=Math.min(span(cx,sx),span(cy,sy)*lock);
  if(m<Math.max(1,lock))return;
  const dx=sx*(u-a),dy=sy*(v-b)*lock;
  const desired=draw?Math.max(dx,dy):w+(Math.abs(dx)>Math.abs(dy)?dx:dy);
  const W=clamp(desired,Math.max(1,lock),m),H=W/lock;
  paint([cx-(1-sx)*W/2,cy-(1-sy)*H/2,W,H]);return;
 }
 if(mode==='draw'){
  const l=Math.min(u,a,99),t=Math.min(v,b,99);
  paint([l,t,Math.max(1,Math.max(a,u)-l),Math.max(1,Math.max(b,v)-t)]);return;
 }
 const l=mode.includes('w')?clamp(x+u-a,0,x+w-1):x,t=mode.includes('n')?clamp(y+v-b,0,y+h-1):y;
 const r=mode.includes('e')?clamp(x+w+u-a,x+1,100):x+w,bottom=mode.includes('s')?clamp(y+h+v-b,y+1,100):y+h;
 paint([l,t,r-l,bottom-t]);
};
board.onlostpointercapture=()=>drag=null;

$('crop').addEventListener('toggle',()=>{
 if(!$('crop').open)return;
 preview();
 requestAnimationFrame(()=>{
  const section=$('crop'),container=section.closest('main');
  if(container.classList.contains('embedded'))container.scrollTop+=section.getBoundingClientRect().top-container.getBoundingClientRect().top-62;
  else section.scrollIntoView({block:'start'});
 });
});
function preview(){
 const canvas=$('preview');
 canvas.hidden=true;
 if(typeof video!=='undefined'&&video?.videoWidth&&data.url===$('url').value){
  try{
   const actual=video.videoWidth/video.videoHeight;
   if(actual>0&&Number.isFinite(actual)&&Math.abs(ratio-actual)>.0001){
    ratio=actual;
    board.style.aspectRatio=String(ratio);
    board.style.width='min(100%,'+Math.round(Math.min(366,innerHeight*.39)*ratio)+'px)';
    if(lock)preset($('variants').querySelector('[aria-pressed=true]'));
   }
   canvas.width=Math.min(video.videoWidth,1100);canvas.height=Math.round(canvas.width/ratio);
   canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);canvas.hidden=false;
  }catch{}
 }
 $('caption').textContent=(canvas.hidden?'模式図 ・ ':'')+'枠内で移動 · 端で伸縮 · 数値を左右にドラッグ';
}
$('refreshFrame').onclick=preview;
$('refreshFrame').hidden=typeof video==='undefined'||!video;



// Edit in integer milliseconds. The save request uses the same start and end fields.
const cut=(()=>{
 const section=$('trim'),rail=$('cutRail'),frame=$('cutFrame'),ctx=frame.getContext('2d');
 const pageVideo=typeof video!=='undefined'?video:null;
 const left=$('cutIn'),right=$('cutOut'),head=$('cutHead'),band=$('cutBand');
 const fields=[$('start'),$('end')];
 const tailSeconds=2;
 let media,owned=false,controller,original,src,dragging,playing=false,raf=0,pending=0;
 let waitTimer=0,endTimer=0,playId=0,manualPan=false,restoreLoop=false;
 let tail=false,resume=null,rulerKey='';
 const ruler=$('ruler'),zoomSlider=$('zoom');
 const scroll=$('timeScroll');
 function panTo(ms){
  if(!len||span>=len)return;
  manualPan=true;
  base=clamp(Math.round(ms),0,len-span);
  paintTrack();
 }
 scroll.oninput=()=>panTo(Number(scroll.value));
 scroll.onkeydown=e=>{
  const delta={ArrowLeft:-.1,ArrowRight:.1,PageDown:.9,PageUp:-.9,Home:-Infinity,End:Infinity}[e.key];
  if(delta===undefined)return;
  e.preventDefault();e.stopPropagation();panTo(base+span*delta);
 };
 function scrollTime(e){
  if(e.ctrlKey||!len||dragging)return;
  if(e.altKey){
   const delta=e.deltaY||e.deltaX;
   if(!delta)return;
   e.preventDefault();e.stopPropagation();
   const rect=rail.getBoundingClientRect();
   const fraction=clamp((e.clientX-rect.left)/Math.max(1,rect.width),0,1);
   const steps=clamp(delta/(e.deltaMode===1?3:e.deltaMode===2?1:100),-4,4);
   zoom(span*Math.pow(1.25,steps),base+fraction*span,fraction);
   return;
  }
  if(span>=len)return;
  const dx=e.deltaX||(e.shiftKey?e.deltaY:0);
  if(!dx)return;
  e.preventDefault();e.stopPropagation();
  const width=Math.max(1,rail.clientWidth);
  panTo(base+dx*span/width*(e.deltaMode===1?18:e.deltaMode===2?width:1));
 }
 for(const el of [$('timeTrack'),scroll])el.addEventListener('wheel',scrollTime,{passive:false});
 $('magnify').addEventListener('wheel',e=>{if(e.altKey)scrollTime(e)},{passive:false});
 function playbackButtons(){
  $('audition').textContent=playing?'Ⅱ 一時停止':tail?'▶ 末尾'+tailSeconds+'秒':'▶ 区間再生';
  $('fromHere').disabled=playing||!valid;
  $('audition').disabled=!valid;
 }
 function scaleMarks(){
  const width=rail.clientWidth;
  const key=[width,base,span,len].join('/');
  if(!width||key===rulerKey)return;
  rulerKey=key;
  const factor=len/span;
  const factorText=Number(factor.toFixed(factor<10?2:1))+'×';
  $('factor').textContent=factorText;zoomSlider.setAttribute('aria-valuetext',factorText);
  zoomSlider.disabled=len<=1000;
  zoomSlider.value=len<=1000?0:Math.round(1000*Math.log(factor)/Math.log(len/1000));
  $('fit').disabled=span>=len;ruler.classList.toggle('pan',span<len);
  scroll.hidden=span>=len;
  if(!scroll.hidden){
   scroll.max=len-span;scroll.value=base;
   scroll.style.setProperty('--window-width','max(24px,'+(100*span/len)+'%)');
   scroll.setAttribute('aria-valuetext',clock(base)+' 〜 '+clock(base+span));
  }
  const limit=span*(span<10000?92:70)/width;
  const step=[100,200,250,500,1000,2000,5000,10000,15000,30000,60000,120000,300000,600000,900000,1800000,3600000,7200000,14400000,28800000,43200000,86400000].find(n=>n>=limit)||Math.ceil(limit/86400000)*86400000;
  const unit=width/span,major=step*unit;
  rail.style.setProperty('--major',major+'px');
  rail.style.setProperty('--minor',major/(major>=110?10:5)+'px');
  rail.style.setProperty('--shift',-(base%step)*unit+'px');
  ruler.replaceChildren();
  let next=-16;
  for(let t=Math.ceil(base/step)*step;t<=base+span;t+=step){
   const label=document.createElement('span');
   label.textContent=clock(t,step<1000);
   const w=label.textContent.length*7;
   const x=clamp((t-base)*unit-w/2,-12,width+12-w);
   if(x<next)continue;
   label.style.left=x+'px';ruler.append(label);next=x+w+6;
  }
 }
 let len=0,a=0,b=0,at=0,base=0,span=0,valid=true,changed=false,seekTarget=null;
 const pad=(v,n=2)=>String(v).padStart(n,'0');
 function clock(ms,exact=true){
  const s=Math.floor(ms/1000),h=Math.floor(s/3600);
  return (h?h+':':'')+pad(Math.floor(s/60)%60)+':'+pad(s%60)+(exact?'.'+pad(ms%1000,3):'');
 }
 function issue(t=''){$('cutError').textContent=t;$('cutError').hidden=!t}
 function hint(t,load=false){
  $('noCut').hidden=!t;$('noCutText').textContent=t;$('loadCut').hidden=!load;
  $('trimmer').hidden=!!t;
 }
 function reveal(){
  requestAnimationFrame(()=>{
   if(!section.open||!section.isConnected)return;
   const parent=section.closest('main');
   if(parent.classList.contains('embedded'))parent.scrollTop=Math.max(0,section.offsetTop-62);
   else section.scrollIntoView({block:'start'});
  });
 }
 function slider(el,v,lo,hi){
  el.style.left=(100*(v-base)/span)+'%';
  el.hidden=v<base||v>base+span;
  el.setAttribute('aria-valuenow',v/1000);el.setAttribute('aria-valuetext',clock(v));
  el.setAttribute('aria-valuemin',lo/1000);el.setAttribute('aria-valuemax',hi/1000);
 }
 function position(){
  slider(head,at,0,len);
  $('cutNow').textContent=clock(at)+' / '+clock(len,false);
 }
 function paintTrack(){
  if(!len||!span)return;
  const x=clamp((a-base)/span,0,1),y=clamp((b-base)/span,0,1);
  band.style.left=x*100+'%';band.style.width=(y-x)*100+'%';
  slider(left,a,0,b-1);slider(right,b,a+1,len);position();
  scaleMarks();
  $('duration').textContent='選択 '+clock(b-a);
  playbackButtons();
 }
 function waiting(){
  if(waitTimer)return;
  waitTimer=setTimeout(()=>{
   waitTimer=0;
   if(media&&(media.seeking||media.readyState<2)){
    $('waiting').textContent='読み込み中…';$('waiting').hidden=false;
   }
  },160);
 }
 function draw(){
  if(!media||media.readyState<2||!media.videoWidth||media.seeking)return;
  clearTimeout(waitTimer);waitTimer=0;
  if(!playing&&changed&&Math.abs(media.currentTime*1000-at)>250){
   $('waiting').textContent='この位置の映像を取得できません';$('waiting').hidden=false;
   ctx.clearRect(0,0,frame.width,frame.height);return;
  }
  const [x,y,w,h]=$('crop').hidden||!$('size').textContent?[0,0,100,100]:read();
  const sw=w*media.videoWidth/100,sh=h*media.videoHeight/100;
  if(!(sw>0&&sh>0))return;
  const scale=Math.min(930/sw,560/sh,1);
  const fw=Math.max(1,Math.round(sw*scale)),fh=Math.max(1,Math.round(sh*scale));
  if(frame.width!==fw||frame.height!==fh){frame.width=fw;frame.height=fh}
  try{
   ctx.drawImage(media,x*media.videoWidth/100,y*media.videoHeight/100,sw,sh,0,0,fw,fh);
   $('waiting').hidden=true;
  }catch{$('waiting').textContent='映像を表示できません';$('waiting').hidden=false}
 }
 function stop(){
  clearTimeout(endTimer);endTimer=0;playId++;
  if(playing&&media)media.pause();
  if(restoreLoop&&media&&(!src||media.currentSrc===src))media.loop=true;
  restoreLoop=false;
  playing=false;cancelAnimationFrame(raf);raf=0;
  playbackButtons();
 }
 function finishPreview(){
  if(!playing||!media)return;
  stop();
  at=b;focusTime();position();
  // Pin the player immediately, even if the next paint is throttled.
  try{
   media.currentTime=Math.min(b/1000,Math.max(0,media.duration-.001));
   if(media.seeking)waiting();else draw();
  }catch{issue('終了位置に移動できません。')}
 }
 function checkEnd(){
  clearTimeout(endTimer);endTimer=0;
  if(!playing||!media||media.seeking||media.paused||media.readyState<2)return;
  const remaining=b-media.currentTime*1000;
  if(remaining<=(b===len?12:1)){finishPreview();return}
  if(media.playbackRate>0)endTimer=setTimeout(checkEnd,clamp((remaining-8)/media.playbackRate,6,1500));
 }
 function focusTime(){
  if(at<base||at>base+span){base=clamp(at-Math.round(span/2),0,len-span);paintTrack()}
 }
 function seek(ms,keepWindow=false){
  if(!len||!media)return;
  stop();manualPan=false;
  at=clamp(Math.round(ms),0,len);if(!keepWindow)focusTime();position();
  seekTarget=at;
  if(pending)return;
  pending=requestAnimationFrame(()=>{
   pending=0;if(!media||seekTarget===null)return;
   const t=seekTarget;seekTarget=null;
   try{
    changed=true;
    media.currentTime=Math.min(t/1000,Math.max(0,media.duration-.001));
    if(media.seeking||media.readyState<2)waiting();
    else draw();
   }catch{issue('この動画は再生位置を変更できません。')}
  });
 }
 function update(){
  if(!playing||!media)return;
  if(!media.seeking){
   at=clamp(Math.round(media.currentTime*1000),0,len);
   if(at>=b||media.ended){finishPreview();return}
   if(!manualPan)focusTime();
   position();draw();
  }
  raf=requestAnimationFrame(update);
 }
 function audition(here=false){
  if(!media||!valid||!len)return;
  if(playing){stop();return}
  issue();cancelAnimationFrame(pending);pending=0;seekTarget=null;
  const v=media,id=++playId;
  try{
   changed=true;manualPan=false;
   at=here?(at>=a&&at<b?at:a):tail?Math.max(a,b-tailSeconds*1000):a;
   focusTime();position();v.currentTime=at/1000;
   startWatching();
   v.play().catch(()=>{if(v===media&&playing&&id===playId){stop();issue('動画ページで一度再生してからお試しください。')}});
   update();
  }catch{stop();issue('この動画は区間再生できません。')}
 }
 function startWatching(){
  playing=true;
  if(media.loop){restoreLoop=true;media.loop=false}
  playbackButtons();
 }
 function reviewEnd(previous){
  if(!media||previous===b||!valid||!section.open||!section.isConnected)return;
  tail=true;
  if(playing)stop();
  audition();
 }
 function sync(){
  fields[0].value=a===0?'':clock(a);fields[1].value=b===len?'':clock(b);
  valid=true;issue();refresh();paintTrack();
 }
 function parse(){
  if(!len)return true;
  try{
   const lo=Math.round(seconds('start')*1000),hi=fields[1].value.trim()?Math.round(seconds('end')*1000):len;
   if(lo>=hi||hi>len)throw Error('開始と終了を動画の長さの範囲内で指定してください。');
   a=lo;b=hi;valid=true;issue();
  }catch(e){valid=false;issue(e.message)}
  paintTrack();return valid;
 }
 function setEdge(first,value){
  tail=!first;
  if(first)a=clamp(Math.round(value),0,b-1);else b=clamp(Math.round(value),a+1,len);
  sync();seek(first?a:b);
 }
 function zoom(n,anchor=at,fraction=.5){
  span=Math.min(len,Math.max(1000,Math.round(n)));
  base=clamp(Math.round(anchor-span*fraction),0,len-span);paintTrack();
 }
 function moveTo(e){
  if(!dragging||e.pointerId!==dragging.id)return;
  const d=dragging,delta=Math.round((e.clientX-d.x)*d.scale*(e.shiftKey?.1:1));
  if(d.part===left)setEdge(true,d.a+delta);
  else if(d.part===right)setEdge(false,d.b+delta);
  else if(d.part===band){
   if(!d.moved&&Math.abs(e.clientX-d.x)<3)return;
   d.moved=true;
   a=clamp(d.a+delta,0,len-(d.b-d.a));b=a+d.b-d.a;sync();seek(a);
  }else if(d.pan){
   if(!d.moved&&Math.abs(e.clientX-d.x)<3)return;
   d.moved=true;panTo(d.base-delta);
  }else seek(d.at+delta);
 }
 $('timeTrack').onpointerdown=e=>{
  if(e.button!==0||!len||dragging)return;
  tail=e.target===right;stop();e.preventDefault();
  const r=rail.getBoundingClientRect(),scale=span/r.width;
  const part=e.target;
  const point=clamp(Math.round(base+(e.clientX-r.left)*scale),0,len);
  dragging={id:e.pointerId,x:e.clientX,a,b,at:part===head?at:point,scale,part,base,pan:part===ruler&&span<len};
  $('timeTrack').setPointerCapture(e.pointerId);
  if(part===left||part===right){part.focus({preventScroll:true});seek(part===left?a:b)}
  else if(part!==band&&!dragging.pan)seek(dragging.at);
 };
 $('timeTrack').onpointermove=moveTo;
 $('timeTrack').onpointerup=e=>{
  if(!dragging||e.pointerId!==dragging.id)return;
  const d=dragging;
  if((dragging.part===band||dragging.pan)&&!dragging.moved)seek(dragging.at);else moveTo(e);
  dragging=null;
  if(d.part===right)reviewEnd(d.b);
 };
 $('timeTrack').onlostpointercapture=()=>dragging=null;
 let keyboardEnd=null;
 function endKeyUp(e){
  if(keyboardEnd===null||!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Home','End'].includes(e.key))return;
  const old=keyboardEnd;keyboardEnd=null;reviewEnd(old);
 }
 right.onkeyup=fields[1].onkeyup=endKeyUp;
 right.onblur=()=>keyboardEnd=null;
 for(const item of [left,right,head])item.onkeydown=e=>{
  if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
  e.preventDefault();e.stopPropagation();
  const offset=(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?10:100);
  const t=e.key==='Home'?0:e.key==='End'?len:(item===left?a:item===right?b:at)+offset;
  if(item===right&&keyboardEnd===null)keyboardEnd=b;
  if(item===head)seek(t);else setEdge(item===left,t);
 };
 $('earlier').onclick=()=>seek(at-100);$('later').onclick=()=>seek(at+100);
 zoomSlider.oninput=()=>{if(len>1000)zoom(len/Math.pow(len/1000,Number(zoomSlider.value)/1000))};
 $('fit').onclick=()=>zoom(len);
 $('audition').onclick=()=>audition();
 $('fromHere').onclick=()=>audition(true);
 fields.forEach((field,i)=>{
  let typedEnd=null;
  field.oninput=()=>{
   if(i&&typedEnd===null)typedEnd=b;
   tail=!!i;stop();refresh();if(len&&parse())seek(i?b:a);
  };
  field.title='左右ドラッグで調整 ・ Shift で微調整 ・ クリックで入力';
  let scrub;
  field.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary)return;
   let value;
   try{
    value=len?(i?b:a):Math.round(seconds(field.id)*1000);
    if(!len&&i&&!field.value.trim())value=Math.round(seconds('start')*1000);
   }catch{return}
   scrub={id:e.pointerId,x:e.clientX,value,step:e.shiftKey?10:100};
   field.setPointerCapture(e.pointerId);
  };
  field.onpointermove=e=>{
   if(!scrub||scrub.id!==e.pointerId||!e.buttons)return;
   const dx=e.clientX-scrub.x;
   if(!scrub.moved&&Math.abs(dx)<3)return;
   scrub.moved=true;field.setAttribute('data-scrub','');
   const t=scrub.value+Math.round(dx/4)*scrub.step;
   if(len)setEdge(!i,t);
   else{
    try{
     const lo=i?Math.round(seconds('start')*1000)+1:0;
     const hi=!i&&fields[1].value.trim()?Math.round(seconds('end')*1000)-1:359999999;
     field.value=clock(clamp(t,lo,Math.max(lo,hi)));refresh();
    }catch(err){issue(err.message)}
   }
   field.setSelectionRange(0,0);
  };
  field.onpointerup=e=>{
   if(i&&scrub?.id===e.pointerId&&scrub.moved){typedEnd=null;reviewEnd(scrub.value)}
  };
  field.onlostpointercapture=()=>{
   if(scrub?.moved)field.blur();
   scrub=null;field.removeAttribute('data-scrub');
  };
  field.onchange=()=>{
   const old=typedEnd;typedEnd=null;
   if(len&&parse()){sync();if(i&&old!==null&&!scrub?.moved)reviewEnd(old)}
  };
  field.onblur=()=>{typedEnd=null;keyboardEnd=null};
  field.onkeydown=e=>{
   if(e.key==='Enter'){field.blur();return}
   if(!len||!['ArrowUp','ArrowDown'].includes(e.key))return;
   if(i&&keyboardEnd===null){keyboardEnd=typedEnd??b;typedEnd=null}
   e.preventDefault();setEdge(i===0,(i?b:a)+(e.key==='ArrowUp'?1:-1)*(e.shiftKey?10:100));
  };
 });
 $('in').onclick=()=>{if(len)setEdge(true,at)};
 $('out').onclick=()=>{if(len){const old=b;setEdge(false,at);reviewEnd(old)}};
 $('clear').onclick=()=>{
  tail=false;
  if(len){a=0;b=len;zoom(len);sync();seek(0)}
  else{fields.forEach(f=>f.value='');issue();refresh()}
 };
 function release(){
  keyboardEnd=null;manualPan=false;
  controller?.abort();controller=null;
  clearTimeout(waitTimer);waitTimer=0;
  $('in').hidden=$('out').hidden=true;
  const v=media,restore=original;
  const same=v&&restore&&v.isConnected&&(!src||src===v.currentSrc);
  if(!same&&!owned)playing=false;
  stop();cancelAnimationFrame(pending);pending=0;seekTarget=null;
  if(same){
   try{
    if(changed)v.currentTime=restore.time;
    if(!restore.paused&&v.paused)v.play().catch(()=>{});
   }catch{}
  }
  if(owned&&v){v.pause();v.removeAttribute('src');v.load()}
  media=null;original=null;owned=false;changed=false;dragging=null;len=0;valid=true;rulerKey='';
  frame.width=frame.width;
 }
 function connect(v,external){
  media=v;owned=external;src=v.currentSrc;
  controller=new AbortController();
  const on=(ev,fn)=>v.addEventListener(ev,fn,{signal:controller.signal});
  function metadata(){
   if(!Number.isFinite(v.duration)||v.duration<=0){hint('再生時間を取得できません。開始と終了を直接入力できます。');return}
   if(len)return;
   len=Math.round(v.duration*1000);span=len;base=a=0;b=len;
   src=v.currentSrc;at=clamp(Math.round(v.currentTime*1000),0,len);
   if(!external)original={time:v.currentTime,paused:v.paused||v.ended};
   v.pause();
   $('in').hidden=$('out').hidden=false;
   fields[0].placeholder='00:00.000';fields[1].placeholder=clock(len);
   $('waiting').textContent='読み込み中…';$('waiting').hidden=false;
   hint('');parse();draw();reveal();
   if(resume&&resume.len===len){
    tail=resume.tail;span=resume.span;base=resume.base;paintTrack();seek(resume.at,true);
   }else if(valid&&a>0)seek(a);
   resume=null;
  }
  on('loadedmetadata',metadata);on('durationchange',metadata);
  on('loadeddata',draw);on('seeked',draw);on('canplay',draw);on('waiting',waiting);on('seeking',waiting);
  on('error',()=>{release();hint('動画を読み込めません。開始と終了を直接入力できます。')});
  on('emptied',()=>{if(len){original=null;release();hint('動画が切り替わりました。対象の動画で設定を開き直してください。')}});
  on('ended',finishPreview);
  on('play',()=>{
   if(!len||playing||v.paused||!section.open||!valid)return;
   changed=true;manualPan=false;startWatching();update();
  });
  for(const name of ['playing','timeupdate','ratechange','seeked'])on(name,checkEnd);
  on('pause',()=>{if(playing&&v.paused&&!v.ended){stop();draw()}});
  if(v.readyState>=1)metadata();
 }
 function open(){
  release();issue();fields[1].placeholder='最後まで';
  $('in').hidden=$('out').hidden=true;
  if(!section.open||!section.isConnected)return;
  const same=data.url===$('url').value;
  if(same&&pageVideo?.isConnected){
   hint('映像を準備中…');connect(pageVideo,false);
  }else{
   const direct=/^https:\/\/[^/?#]+\/[^?#]*\.(mp4|webm|mov|m4v)(?:[?#]|$)/i.test($('url').value.trim());
   hint(direct?'':'動画上の保存ボタンを右クリックすると、映像を見ながら区間を選べます。',direct);
   if(direct){$('noCut').hidden=false;$('trimmer').hidden=true}
  }
  reveal();
 }
 $('loadCut').onclick=()=>{
  const v=document.createElement('video');v.preload='auto';v.playsInline=true;v.referrerPolicy='no-referrer';
  hint('映像を準備中…');connect(v,true);v.src=$('url').value.trim();
 };
 function snapshot(){return len?{len,base,span,at,tail}:resume}
 section.addEventListener('toggle',()=>{if(section.open){$('crop').open=false;open()}else{resume=snapshot();release()}});
 $('crop').addEventListener('toggle',()=>{if($('crop').open)section.open=false});
 $('format').addEventListener('input',draw);
 return {release,open,validate:parse,stop,snapshot,restore(s){resume=s;tail=!!s?.tail}};
})();
$('url').oninput=()=>{cut.restore(null);source();cut.open()};
['format','scope'].forEach(k=>$(k).oninput=refresh);


const controls=[...keys,'scope','first','last','start','end'];
const factory=Object.fromEntries(controls.map(k=>[k,$(k).value]));
const embedded=typeof initial!=='undefined';
const sections=['trim','crop','advanced'];
let initialized=false;
function draftKey(){
 if(!embedded)return '';
 try{
  const url=new URL(initial.url);
  url.hash='';
  if(url.hostname.endsWith('.youtube.com'))for(const k of ['t','start','time_continue'])url.searchParams.delete(k);
  return url.href+(initial.media?'|'+initial.media.split('?')[0]:'');
 }catch{return video||trigger}
}
const keyForMenu=draftKey();
function saveDraft(){
 if(!initialized||!embedded)return;
 const state={fields:vals(controls),url:$('url').value===data.url?null:$('url').value,
  rect:read(),preset:[...$('variants').children].findIndex(el=>el.getAttribute('aria-pressed')==='true'),
  open:sections.filter(k=>$(k).open),timeline:cut.snapshot()};
 menuDrafts.delete(keyForMenu);
 menuDrafts.set(keyForMenu,state);
 if(menuDrafts.size>40)menuDrafts.delete(menuDrafts.keys().next().value);
}
function setupEditor(){
 initialized=true;
 const d=embedded&&menuDrafts.get(keyForMenu);
 if(!d)return;
 if(d.url!==null){$('url').value=d.url;source()}
 for(const k of controls)$(k).value=d.fields[k];
 preset($('variants').children[Math.max(0,d.preset)]);
 paint(d.rect);cut.restore(d.timeline);refresh();
 for(const k of sections)$(k).open=d.open.includes(k);
}
$('resetSettings').onclick=()=>{
 if(!initialized)return;
 cut.release();cut.restore(null);
 for(const k of sections)$(k).open=false;
 for(const k of controls)$(k).value=factory[k];
 source();
 if(embedded)menuDrafts.delete(keyForMenu);
 $('trim').closest('main').scrollTop=0;
 if(!running)status('この動画の設定をリセットしました');
};

[1,5,8,10,12,15,20,23.976,24,25,29.97,30,48,50,59.94,60,90,120,144,240].forEach(n=>$('rates').append(new Option(n,n)));
$('remember').onclick=async()=>{await chrome.storage.local.set({defaults:vals(keys)});status('設定を記憶しました')};
function seconds(k){
 const s=$(k).value.trim();if(!s)return 0;
 if(!/^(?:\d+:){0,2}\d+(?:\.\d{1,3})?$/.test(s))throw Error('時刻は秒数または 00:00:00.000 で指定してください');
 return s.split(':').reduce((v,n)=>60*v+Number(n),0)
}
$('choose').onclick=async()=>{
 try{const r=await chrome.runtime.sendMessage({action:'choose'});if(r.error)throw Error(r.error);$('dir').textContent=$('dir').title=r.destination}
 catch(e){status(e.message,true)}
};
trigger.onJobChange=(task,result)=>{
 running=!!task;stopping=!!task?.stopping;
 refresh();
 if(task)status(stopping?'停止中…':task.status);
 else status(result.cancelled?'保存を中止しました':result.error||result.details+'  ·  '+result.path,!!result.error);
};
if(trigger.task)trigger.onJobChange(trigger.task);

$('save').onclick=async()=>{
 try{
 if(trigger.task){trigger.task.cancel();return}
 const u=new URL($('url').value.trim());
 if(u.protocol!=='https:')throw Error('HTTPS の動画 URL を入力してください');
 let url=u.href;
 if(/(^|\.)threads\.(com|net)$/.test(u.hostname)||(/instagram\.com$/.test(u.hostname)&&!/^\/(p|reel|reels|tv)\//.test(u.pathname))){
   if(data.media&&data.url===$('url').value)url=data.media;
 }
 if(!cut.validate())throw Error('切り抜きの開始と終了を確認してください。');
 const settings={...vals(keys),...vals(coords),...vals(['first','last']),batch:$('range').hidden?'0':'1',format:$('format').value.toLowerCase(),crop:!$('crop').hidden&&$('size').textContent?'1':'0',start:String(seconds('start')),end:String(seconds('end'))};
 if($('end').value&&Number(settings.end)<=Number(settings.start))throw Error('終了時刻は開始より後にしてください');
 if($('fpsRow').hidden)settings.fps='';
 if(settings.fps&&(!/^\d{1,3}(\.\d{1,3})?$/.test(settings.fps)||+settings.fps<1||+settings.fps>240))throw Error('fps は 1〜240 で指定してください');
 if(settings.crop==='1'&&(coords.some(k=>!$(k).checkValidity()||!$(k).value)||+settings.x+ +settings.w>100.001||+settings.y+ +settings.h>100.001))throw Error('クロップの範囲を確認してください');
 if(settings.batch==='1'&&!confirm('公開リストの対象動画を順番に保存します。編集設定は全件に適用されます。'))return;
 cut.stop();
 const message={action:'save',url,fallback:url===data.url?data.fallback:undefined,confirmed:true,settings};
 begin(trigger,chrome.runtime.connect({name:'job'}),message);
 }catch(e){running=stopping=false;refresh();status(e.message,true)}
};
(async()=>{
 data=initial;
 const prefs=(await chrome.storage.local.get('defaults')).defaults||{};
 keys.forEach(k=>{if(prefs[k])$(k).value=prefs[k]});
 $('url').value=data.url||'';$('advanced').open=false;
 source();setupEditor();
 if(!data.url)$('url').focus();
 try{const r=await chrome.runtime.sendMessage({action:'probe'});if(r.error)throw Error(r.error);if(!r.ready||r.api!==4)throw Error('保存ツールを更新してください');
 $('dir').textContent=$('dir').title=r.destination;ready=true;refresh();}
 catch(e){$('dir').textContent='未接続';status(e.message,true)}
})();

}


function make(node,inline,short){
 const host=document.createElement('span');
 host.setAttribute('data-vs-control',inline?'watch':short?'short':'post');
 host.style.cssText=inline?'display:inline-flex;align-items:center;flex:0 0 auto;margin-inline-end:8px;vertical-align:middle':'all:initial;display:block;position:fixed;z-index:2147483645;width:36px;height:36px;pointer-events:auto;';
 const root=host.attachShadow({mode:'closed'});
 root.innerHTML='<style>button{display:inline-flex;align-items:center;justify-content:center;white-space:nowrap;cursor:pointer;gap:8px;height:36px;border:0;border-radius:22px;font:600 14px system-ui;color:var(--yt-spec-text-primary,currentColor);background:var(--yt-spec-badge-chip-background,rgba(130,130,130,.18));padding:0 13px}button:hover{background:var(--yt-spec-button-chip-background-hover,rgba(130,130,130,.35))}button.small{width:36px;padding:0;background:rgba(20,20,20,.76);color:white;box-shadow:0 0 0 1px #ffffff33}button.small:hover{background:#111}button:focus-visible{outline:2px solid currentColor}button .ring,button .stop,button .tick,button:is([data-s=busy],[data-s=done],[data-s=error]) svg:not(.ring){display:none}button:is([data-s=busy],[data-s=done]) .ring,button[data-s=done] .tick,button[data-s=busy] .stop{display:block}button .arc{stroke-dashoffset:var(--remaining);transition:stroke-dashoffset .24s ease-out}button[data-s=busy]:not(.meter) .arc{stroke-dasharray:27 73;stroke-dashoffset:0;transition:none;animation:vs-orbit .95s linear infinite}@keyframes vs-orbit{from{stroke-dashoffset:0}to{stroke-dashoffset:-100}}button[data-s=error]:before{content:"!";font-size:19px}@media(prefers-reduced-motion:reduce){button[data-s=busy]:not(.meter) .arc{animation:none}button .arc{transition:none}}@media(max-width:1200px){span{display:none}button{padding:0 8px}}</style><button aria-label="動画を保存" class="'+(inline?'':'small')+'">'+icon+ring+(inline?'<span>ダウンロード</span>':'')+'</button>';
 const btn=root.querySelector('button');btn.title=tip;
 const run=e=>{
   e.stopPropagation();e.preventDefault();if(!e.isTrusted)return;
   try{
     if(e.type==='click'&&btn.task){btn.task.cancel();return}
     const {v,...data}=source(node);
     if(e.type==='click'){quick(btn,data);return}
     data.url=data.url||'';data.advanced=true;
     if(v?.videoWidth){
       data.time=v.currentTime;data.ratio=v.videoWidth/v.videoHeight;
     }
     showMenu(e,data,v,btn);
   }catch(err){notice(err.message==='mini'?'ミニプレイヤーの動画を特定できません。通常表示で開いてください。':'ページを再読み込みしてください。')}
 };
 btn.onclick=run;btn.oncontextmenu=run;
 for(const t of ['pointerdown','pointerup','mousedown','mouseup','dblclick'])host.addEventListener(t,e=>e.stopPropagation());
 if(inline)node.prepend(host);else document.documentElement.append(host);
 return host;
}
function redditNodes(){
 const candidates=[];
 const selector='shreddit-player,shreddit-embed,reddit-video-player,shreddit-async-loader[bundlename*=player],video,iframe[src*="redditmedia.com"],iframe[src*="v.redd.it"]';
 for(const p of document.querySelectorAll('shreddit-post,article[data-testid="post-container"],.thing[data-fullname]')){
   const media=p.querySelector(selector)||p.shadowRoot?.querySelector(selector);
   if(media)candidates.push([p,media]);
   else if(/video|videogif/i.test(p.getAttribute('post-type')||'')||/v\.redd\.it/.test(p.getAttribute('content-href')||'')||p.hasAttribute('is-video'))
     candidates.push([p,p.querySelector('[slot="post-media-container"],[slot="post-media"],[data-testid="post-media-container"]')||p]);
 }
 for(const v of document.querySelectorAll(selector))if(!v.closest('shreddit-post,article[data-testid="post-container"],.thing[data-fullname]')&&!v.parentElement?.closest('shreddit-player,shreddit-embed,reddit-video-player'))candidates.push([v,v]);
 return candidates;
}
const parked=new WeakMap();
function frontDialog(){
 const list=[...document.querySelectorAll('dialog[open],[role="dialog"],[aria-modal="true"]')];
 return list.reverse().find(d=>{
   const r=d.getBoundingClientRect();
   return r.width>100&&r.height>100&&r.bottom>0&&r.top<innerHeight&&d.checkVisibility({opacityProperty:true,visibilityProperty:true});
 });
}
function miniSpot(root,r){
 if(!overVideo(r)||!root.contains(igHit(mouse.x,mouse.y)))return;
 const close=[...root.querySelectorAll('.ytp-miniplayer-close-button,.ytp-miniplayer-close-button-modern,button[aria-label*="閉じる"],button[aria-label^="Close" i],[role="button"][aria-label*="閉じる"]')].find(el=>{
   const b=el.getBoundingClientRect();
   return b.width&&b.left>r.right-100&&Math.abs(b.top-r.top)<52;
 });
 const b=close?.getBoundingClientRect();
 const right=Math.min(innerWidth,r.right);
 const x=b?.width&&b.left>right-100?b.left-42:right-78;
 const y=b?.height?Math.max(r.top+2,b.top+(b.height-36)/2):r.top+4;
 if(x>=r.left+8&&x+36<=right&&y>=0&&y+36<=Math.min(r.bottom,innerHeight)&&root.contains(igHit(x+18,y+18)))return {x,y};
}
function shortsSpot(media,r){
 if(!mouse||mouse.x<r.left||mouse.x>=r.right||mouse.y<r.top||mouse.y>=r.bottom)return;
 const reel=media.closest('ytd-reel-video-renderer')||media.closest('#shorts-player')||media.parentElement;
 const buttons=[];
 for(const el of reel.querySelectorAll('button,[role="button"],yt-icon-button')){
   const b=el.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2;
   if(b.width>=20&&b.width<=72&&b.height>=20&&b.height<=72&&x>r.right-125&&x<r.right&&y>r.top&&y<r.top+70)
     buttons.push({x,y});
 }
 buttons.sort((a,b)=>b.x-a.x);
 const menu=buttons[0],star=buttons.find(b=>menu.x-b.x>=36&&Math.abs(menu.y-b.y)<16);
 // Keep two slots free even while YouTube is fading its controls in.
 const step=star?Math.min(60,Math.max(44,menu.x-star.x)):48;
 const y=(menu?.y??r.top+40)-18;
 let x=(star?.x??(menu?.x??r.right-40)-step)-step-18;
 for(;x>=r.left+6;x-=step){
   if(buttons.some(b=>Math.abs(x+18-b.x)<41))continue;
   return {x,y};
 }
}
function onVideo(node,media,r,modal,x,y,short){
 if(y+36>r.bottom)return false;
 if(r.width<96||r.height<60||x<0||y<0||x+36>innerWidth||y+36>innerHeight)return false;
 const parent=media.getRootNode().host||media;
 if(modal&&!modal.contains(parent)&&!modal.contains(node))return false;
 if(parent.closest('[hidden],[inert],[aria-hidden="true"]')||!media.checkVisibility({opacityProperty:true,visibilityProperty:true}))return false;
 // Accept a player's own transparent controls, but never a fixed header or a covering post.
 for(const [dx,dy] of [[2,2],[34,2],[18,18],[2,34],[34,34]]){
   const hit=document.elementsFromPoint(x+dx,y+dy).find(el=>!el.hasAttribute('data-vs-control')&&!el.hasAttribute('data-vs-menu'));
   if(!hit)return false;
   if(short&&hit.closest('button,[role="button"],yt-icon-button,ytd-menu-renderer'))return false;
   if(parent===hit||parent.contains(hit))continue;
   if(hit.closest('header,nav,[role="banner"],[role="search"],[role="navigation"],[role="searchbox"]'))return false;
   let valid=false;
   for(let p=parent.parentElement,i=0;p&&i<7&&p!==document.body;p=p.parentElement,i++){
     if(p.contains(hit)){
       const b=p.getBoundingClientRect();
       valid=b.width<=r.width+100&&b.height<=r.height+120;
       break;
     }
   }
   if(!valid)return false;
 }
 return true;
}
// Instagram's player, controls and video can sit in different branches.
const igPost=/\/(?:reels?|p|tv)\/(?!audio(?:\/|$)|create(?:\/|$)|explore(?:\/|$))[\w-]+(?=\/|$)/i;
const igSearch=/^\/(?:explore|search)(?:\/|$)/;
const igPanel='[role="search"],[role="listbox"],[aria-label="検索結果"],[aria-label="Search results"]';
const igLayer='[role="dialog"],[aria-modal="true"],dialog[open]';
let mouse=null;
const hoverFeed=rd||tt||/(^|\.)(x|twitter)\.com$/.test(domain);
function overVideo(r){
 return mouse&&mouse.x>=r.left&&mouse.x<r.right&&mouse.y>=r.top&&mouse.y<r.bottom;
}
if(ig||yt||hoverFeed){
 const move=e=>{
  if(yt&&!location.pathname.startsWith('/shorts/')&&!e.target.closest?.(miniSelector)&&!e.target.matches?.('[data-vs-control=mini]')){if(mouse)leave();return}
  if(e.pointerType==='touch')return;

  mouse={x:e.clientX,y:e.clientY,target:e.target};
  schedule();
 };
 const leave=()=>{mouse=null;schedule()};
 document.addEventListener('pointermove',move,{capture:true,passive:true});
 document.addEventListener('pointerover',move,{capture:true,passive:true});
 document.addEventListener('pointerout',e=>{if(!e.relatedTarget)leave()},{capture:true,passive:true});
 window.addEventListener('blur',leave);
 window.addEventListener('popstate',schedule);
}
function igLink(a){
 if(!a)return '';
 try{
  const u=new URL(a.href,location.href);
  if(!/(^|\.)instagram\.com$/.test(u.hostname))return '';
  return u.pathname.match(igPost)?.[0]||'';
 }catch{return ''}
}
function igPath(node){
 const direct=igLink(node.closest('a[href]')),page=location.pathname.match(igPost)?.[0];
 if(page)return page;
 if(direct)return direct;
 const article=node.closest('article');
 const time=igLink(article?.querySelector('time')?.closest('a[href]'));
 return time||near(node,igPost);
}
function igHit(x,y){
 return document.elementsFromPoint(x,y).find(t=>!t.matches('[data-vs-control],[data-vs-menu]'));
}
function igVisible(el){
 return !el.closest('[hidden],[inert]')&&el.checkVisibility({opacityProperty:true,visibilityProperty:true});
}
function igClip(el){
 const r=el.getBoundingClientRect();
 let l=Math.max(0,r.left),t=Math.max(0,r.top),b=Math.min(innerHeight,r.bottom),right=Math.min(innerWidth,r.right);
 if(right-l<76||b-t<60||!igVisible(el))return;
 for(let p=el.parentElement;p&&p!==document.body;p=p.parentElement){
  const s=getComputedStyle(p);
  if(s.overflowX==='visible'&&s.overflowY==='visible')continue;
  const a=p.getBoundingClientRect();
  if(!a.width||!a.height)continue;
  if(s.overflowX!=='visible'){l=Math.max(l,a.left);right=Math.min(right,a.right)}
  if(s.overflowY!=='visible'){t=Math.max(t,a.top);b=Math.min(b,a.bottom)}
 }
 if(right-l>=76&&b-t>=60)return {left:l,top:t,right,bottom:b,width:right-l,height:b-t};
}
function igOwns(el,hit,r){
 if(!hit)return false;
 if(el===hit||el.contains(hit))return true;
 if(hit.closest('header,nav,[role="banner"],[role="navigation"],input,[role="searchbox"]'))return false;
 const layer=hit.closest(igLayer);
 if(layer&&!layer.contains(el))return false;
 const article=hit.closest('article');
 if(article&&!article.contains(el))return false;
 if(hit.contains(el))return true;
 const shared=el.closest('article,a[href]');
 if(shared?.contains(hit))return true;
 // A sibling overlay often covers the entire player and may be much taller than the video.
 for(let p=hit;p&&p!==document.body;p=p.parentElement){
  if(p.contains(el))return true;
  const pos=getComputedStyle(p).position;
  if(pos==='fixed'||pos==='sticky')return false;
  const a=p.getBoundingClientRect();
  if(a.width>=r.width*.8&&a.height>=r.height*.75&&a.width<=r.width+70&&a.left<=r.left+16&&a.right>=r.right-16)return true;
 }
 return false;
}
function igSpot(el,r,feed){
 // The feed can paint its overflow menu outside the video link, or only on hover.
 // Reserve its slot even when the menu has no accessible button or is not mounted yet.
 const limit=r.right-(feed?72:30);
 if(limit<r.left+22)return;
 // Include overlay buttons that have opacity zero until Instagram finishes fading in.
 const scope=el.closest('article')||el.closest('a[href],'+igLayer)||el.parentElement?.parentElement||el.parentElement;
 const options=scope.querySelectorAll('button,[role="button"],svg[aria-label],[aria-haspopup="menu"]');
 for(const option of options){
   const b=option.getBoundingClientRect(),cx=b.left+b.width/2,cy=b.top+b.height/2;
   if(!b.width||b.width>72||b.height>72||cx<r.right-62||cx>=r.right||cy<r.top||cy>r.top+64)continue;
   const x=Math.min(limit,cx-Math.max(48,b.width/2+26)),y=Math.max(r.top+20,cy);
   if(x-18>=r.left+4&&y+18<=r.bottom&&[-17,0,17].every(dx=>igOwns(el,igHit(x+dx,y),r)))
     return {right:x+30,top:y-30};
 }

 const right=limit+30;
 let top=r.top;
 for(let i=0;i<4&&top+52<=r.bottom;i++){
  const hit=igHit(limit,top+13);
  if(!igOwns(el,hit,r)){
   const cover=hit?.closest('header,nav,[role="banner"],[role="navigation"]')||hit;
   const end=cover?.getBoundingClientRect().bottom;
   if(end>top&&end<r.bottom-52){top=end;continue}
   return;
  }
  if([[-47,14],[-13,14],[-30,30],[-14,46],[-46,46]].every(([x,y])=>igOwns(el,igHit(right+x,top+y),r)))return {top,right};
  top+=40;
 }
}
function instagram(place){
 const page=location.pathname.match(igPost)?.[0];
 const searching=igSearch.test(location.pathname);
 const reel=!!page||/^\/reels?\/?$/.test(location.pathname);
 const pointer=mouse&&igHit(mouse.x,mouse.y);
 const hoveredLink=pointer?.closest('a[href]');
 const hoveredPath=igLink(hoveredLink);
 const target=hoveredPath&&hoveredLink;
 const hoverResult=searching||pointer?.closest(igPanel);
 const layers=[...document.querySelectorAll(igLayer)].reverse();
 const modal=layers.find(d=>{
  const r=d.getBoundingClientRect();
  return igVisible(d)&&r.height>innerHeight*.52&&r.width>innerWidth*.46&&r.top<innerHeight*.5&&r.bottom>innerHeight*.5&&
    r.left<innerWidth*.5&&r.right>innerWidth*.5&&d.contains(igHit(innerWidth*.5,innerHeight*.5));
 });
 const root=modal||document;
 const list=[];
 // A reel tile can be a poster until the pointer enters. Do not create controls for photos.
 if(hoverResult&&target&&root.contains(target)&&!target.querySelector('video')&&
  (/^\/reels?\//.test(hoveredPath)||target.querySelector('svg[aria-label*="リール"],svg[aria-label*="Reel"],svg[aria-label*="動画"],svg[aria-label*="Video"]'))){
  list.push([target,target.querySelector('img')||target]);
 }
 for(const v of root.querySelectorAll('video')){
  const tile=v.closest('a[href]');
  const path=igLink(tile);
  if(page&&path&&page.split('/').pop()!==path.split('/').pop())continue;
  if(reel&&!modal&&path&&!page&&!v.closest('article')&&v.paused&&v.closest('[role="grid"]'))continue;
  list.push([(searching||v.closest(igPanel))&&path?tile:v,v]);
 }
 const seen=new Set();let best,score=-1;
 for(const [node,media] of list){
  const r=igClip(media);
  if(!r||!overVideo(r)||!igOwns(node,pointer,r))continue;
  const hover=searching||node.closest(igPanel);
  if(hover){
    if(target&&node!==target&&!target.contains(node))continue;
  }
  const spot=igSpot(media,r,!reel&&!hover);
  if(!spot)continue;
  const key=Math.round(spot.right)+':'+Math.round(spot.top);
  if(reel||modal||hover){
    const rank=r.width*r.height*(media.paused===false?1.4:1)/(1+Math.abs((r.top+r.bottom)/2-innerHeight/2)/innerHeight);
    if(rank>score){best=[node,spot];score=rank}
  }else if(!seen.has(key)){seen.add(key);place(node,false,spot)}
 }
 if(best)place(best[0],false,best[1]);
}


// Keep the same host during a reversal so the CSS transition resumes from its current opacity.
const fading=new Map();
function reveal(h){
 const pending=fading.get(h);
 if(pending){clearTimeout(pending);fading.delete(h)}
 if(h.style.transitionProperty!=='opacity'){
   h.style.opacity='0';
   h.style.transition='opacity 120ms ease-in-out';
   void h.offsetWidth;
 }
 h.style.pointerEvents='auto';
 h.style.opacity='1';
}
function retire(n,h){
 const detach=()=>{
   fading.delete(h);
   h.remove();controls.delete(n);
   if(h.dataset.vsControl!=='watch')parked.set(n,h);
 };
 if(h.dataset.vsControl==='watch'||threads||!n.isConnected||h.style.visibility==='hidden'){
   clearTimeout(fading.get(h));detach();return;
 }
 if(fading.has(h))return;
 h.style.pointerEvents='none';
 h.style.opacity='0';
 fading.set(h,setTimeout(detach,150));
}
function scan(){
 const keep=new Set(),short=yt&&location.pathname.startsWith('/shorts/');
 function place(node,inline,rect){
   if(!node||keep.has(node))return;
   keep.add(node);
   let h=controls.get(node);
   if(!h?.isConnected){
    h=parked.get(node);
    if(!h||inline)h=make(node,inline,short);else document.documentElement.append(h);
    controls.set(node,h);
    if(!inline&&!threads)h.style.transition='none';
   }
   if(yt&&!inline)h.dataset.vsControl=rect.mini?'mini':'short';
   if(!inline&&!threads&&h.style.opacity!=='1')reveal(h);
   if(!inline){h.style.visibility='visible';h.style.left=(yt?rect.x:rect.right-48)+'px';h.style.top=(yt?rect.y:rect.top+12)+'px'}
 }
 let miniHover=false;
 if(yt&&mouse){
   for(const v of document.querySelectorAll('video')){
     const root=miniRoot(v);
     if(!root||!v.checkVisibility({visibilityProperty:true}))continue;
     const spot=miniSpot(root,v.getBoundingClientRect());
     if(spot){place(v,false,{...spot,mini:true});miniHover=true;break}
   }
 }
 if(ig){instagram(place)}else if(yt&&!short){
   if(location.pathname==='/watch'||location.pathname==='/playlist'){
    const q=location.pathname==='/watch'?'ytd-watch-metadata #top-level-buttons-computed, #above-the-fold #top-level-buttons-computed':'ytd-playlist-header-renderer #buttons,yt-page-header-renderer #page-header,ytd-browse[page-subtype="playlist"] #header';
    const visible=q=>Array.from(document.querySelectorAll(q)).find(n=>n.getClientRects().length);
    place(visible(q)||visible(location.pathname==='/watch'?'ytd-watch-metadata #menu-container, ytd-watch-metadata #actions-inner':'ytd-playlist-header-renderer'),true);
   }
 }else{

   const entries=rd?redditNodes():Array.from(document.querySelectorAll('video'),n=>[n,n]);
   if(short&&!entries.some(([n])=>!miniRoot(n))){const n=document.querySelector('ytd-reel-video-renderer[is-active],ytd-shorts #shorts-player');if(n)entries.push([n,n])}
   const modal=frontDialog();
   const single=short;
   let best=-1,active;const seen=new Set();
   for(const [node,media] of entries){
     if(short&&(miniHover||miniRoot(node)||!node.closest("ytd-reel-video-renderer,ytd-shorts,#shorts-player")))continue;
     let r=media.getBoundingClientRect();
     if(rd&&(r.width<80||r.height<60))r=node.getBoundingClientRect();
     if(hoverFeed&&!overVideo(r))continue;
     const spot=short?shortsSpot(media,r):{x:r.right-48,y:r.top+12};
     if(!spot||!onVideo(node,media,r,modal,spot.x,spot.y,short))continue;
     if(single){
       const visible=Math.min(innerHeight,r.bottom)-Math.max(0,r.top);
       const score=visible*r.width*(node.closest('ytd-reel-video-renderer[is-active]')||node.paused===false?3:1);
       if(score>best){best=score;active=[node,spot]}continue;
     }
     const key=Math.round(r.right)+':'+Math.round(r.top);
     if(seen.has(key))continue;
     seen.add(key);place(node,false,r);
   }
   if(active)place(active[0],false,active[1]);
 }
 for(const [n,h] of controls)if(!keep.has(n))retire(n,h);
}

let raf=0;
function schedule(){if(!raf)raf=requestAnimationFrame(()=>{raf=0;scan()})}
const obs=new MutationObserver(schedule);
obs.observe(document.documentElement,{subtree:true,childList:true,attributes:true,attributeFilter:["aria-hidden","aria-modal","hidden","inert","open","src"]});
addEventListener('scroll',e=>{
 if(e.target?.hasAttribute?.('data-vs-menu'))return;
 for(const h of controls.values())if(h.dataset.vsControl!=='watch')h.style.visibility='hidden';
 schedule();
},{passive:true,capture:true});addEventListener('resize',schedule);document.addEventListener('playing',schedule,true);document.addEventListener('loadedmetadata',schedule,true);document.addEventListener('yt-navigate-finish',schedule);
setInterval(()=>{if(!document.hidden)schedule()},750);schedule();
})();
