'use strict';
const $=id=>document.getElementById(id), host='jp.videosave.bridge';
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
  if(container.classList.contains('embedded'))container.scrollTop+=section.getBoundingClientRect().top-container.getBoundingClientRect().top-4;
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
 try{const r=await chrome.runtime.sendNativeMessage(host,{action:'choose'});if(r.error)throw Error(r.error);$('dir').textContent=$('dir').title=r.destination}
 catch(e){status(e.message,true)}
};
let jobPort;
function openControl(){
 const p=jobPort=chrome.runtime.connect({name:'job'});
 p.onMessage.addListener(r=>{
   if(r.attached){$('url').value=r.url;source();running=true;stopping=!!r.stopping}
   if(r.status){status(stopping?'停止中…':r.status);refresh();return}
   running=stopping=false;refresh();
   status(r.cancelled?'保存を中止しました':r.error||r.details+'  ·  '+r.path,!!r.error);
   jobPort=null;p.disconnect();
 });
 p.onDisconnect.addListener(()=>{
   const e=chrome.runtime.lastError;
   if(jobPort===p){jobPort=null;if(running){running=stopping=false;refresh();status(e?.message||'接続が切れました',true)}}
 });
 return p;
}
openControl();

$('save').onclick=async()=>{
 try{
 if(running){if(!stopping){stopping=true;refresh();status('停止中…');jobPort.postMessage({action:'cancel'})}return}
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
 running=true;refresh();status('準備中…');(jobPort||openControl()).postMessage(message);
 }catch(e){running=stopping=false;refresh();status(e.message,true)}
};
(async()=>{
 const id=location.hash.slice(1);
 data=(await chrome.storage.session.get(id))[id]||{};
 await chrome.storage.session.remove(id);
 const prefs=(await chrome.storage.local.get('defaults')).defaults||{};
 keys.forEach(k=>{if(prefs[k])$(k).value=prefs[k]});
 $('url').value=data.url||'';$('advanced').open=false;
 source();setupEditor();
 if(!data.url)$('url').focus();
 try{const r=await chrome.runtime.sendNativeMessage(host,{action:'probe'});if(!r.ready||r.api!==4)throw Error('保存ツールを更新してください');
 $('dir').textContent=$('dir').title=r.destination;ready=true;refresh();}
 catch(e){$('dir').textContent='未接続';status(e.message,true)}
})();

// Only the extension popup receives paths and controls for other tabs.
let firstList=!location.hash;
const downloads=chrome.runtime.connect({name:'downloads'});
function switchPane(open){
 firstList=false;$('jobCount').hidden=open;
 $('settingsPane').hidden=open;$('jobs').hidden=!open;
 $('resetSettings').hidden=open;
 $('panelTitle').textContent=open?'ダウンロード一覧':'ダウンロード設定';
 $('jobToggle').textContent=open?'設定に戻る':'一覧';
 $('showJobs').setAttribute('aria-expanded',String(open));
 if(open)cut.stop();
}
$('showJobs').onclick=()=>switchPane($('jobs').hidden);
$('parallel').onchange=e=>downloads.postMessage({action:'limit',value:+e.target.value});
$('clearJobs').onclick=()=>downloads.postMessage({action:'clear'});
function jobElement(tag,parent,text,cls){
 const el=document.createElement(tag);if(cls)el.className=cls;
 if(text)el.textContent=text;
 parent.append(el);return el;
}
function jobRow(j){
 const row=document.createElement('article');row.className='job';row.dataset.id=j.id;row.dataset.state=j.state;
 const head=jobElement('div',row,'','jobTop');
 jobElement('strong',head,j.title).title=j.title;
 jobElement('small',head,j.format);
 const time=new Date(j.time).toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit'});
 jobElement('small',row,j.site+'  ·  '+time);
 if(j.path)jobElement('small',row,j.path);
 if(j.state==='running'){
   const bar=jobElement('progress',row);bar.max=100;
   bar.setAttribute('aria-label',j.title);
   const m=j.status.match(/([\d.]+)%/);if(m)bar.value=+m[1];
 }
 const foot=jobElement('div',row,'','jobFoot');
 jobElement('span',foot,j.status+(j.info?'\n'+j.info:''));
 function action(label,action){
   const b=jobElement('button',foot,label,'mini');
   b.onclick=()=>downloads.postMessage({action,id:j.id});
 }
 if(['waiting','running'].includes(j.state))action('停止','stop');
 if(['cancelled','failed'].includes(j.state))action('再試行','retry');
 if(['cancelled','failed','done'].includes(j.state))action('削除','remove');
 return row;
}
downloads.onMessage.addListener(({list,limit,count,error})=>{
 $('jobError').textContent=error||'';
 if(!list)return;
 if(firstList&&count)switchPane(true);
 firstList=false;
 $('parallel').value=String(limit);$('jobCount').textContent=count||'';
 $('jobEmpty').hidden=!!list.length;$('clearJobs').disabled=list.length===count;
 const box=$('jobList'),old=new Map([...box.children].map(el=>[el.dataset.id,el]));
 for(const [i,j] of list.entries()){
   let row=old.get(j.id);old.delete(j.id);
   const signature=JSON.stringify(j);
   if(!row||row.signature!==signature){
     const next=jobRow(j);next.signature=signature;
     if(row)row.replaceWith(next);row=next;
   }
   if(box.children[i]!==row)box.insertBefore(row,box.children[i]||null);
 }
 old.forEach(row=>row.remove());
});
downloads.onDisconnect.addListener(()=>{$('jobError').textContent='一覧を開き直してください。'});
