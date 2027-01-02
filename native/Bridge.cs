using System;
using System.IO;
using System.Text;
using System.Diagnostics;
using System.Linq;
using System.Collections.Generic;
using System.Text.RegularExpressions;
using System.Web.Script.Serialization;
using Microsoft.Win32;

partial class Bridge {
    const string Origin = "chrome-extension://pifjpedkpageifghfeabkpaninlbalid/";


    static readonly string Home = Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
    static readonly string Downloads = Environment.ExpandEnvironmentVariables((string)Registry.GetValue(
        @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders",
        "{374DE290-123F-4565-9164-39C4925E467B}",Path.Combine(Home,"Downloads")));
    static readonly string Tools = Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"tools");
    static readonly JavaScriptSerializer Json = new JavaScriptSerializer();

    static string Tool(string name) { return Path.Combine(Tools,name+".exe"); }
    static bool Ready() { return new[]{"yt-dlp","ffmpeg","ffprobe"}.All(n=>File.Exists(Tool(n))); }
    public class Message {
        public string action {get;set;}
        public string url {get;set;} public string fallback {get;set;}
        public string id {get;set;}
        public bool cancellable {get;set;}
        public bool confirmed {get;set;}
        public Dictionary<string,string> settings {get;set;}
    }
    static readonly BinaryReader In=new BinaryReader(Console.OpenStandardInput());
    static Message Read(){
        int size=In.ReadInt32();
        if(size<2||size>32768)throw new InvalidDataException();
        var bytes=In.ReadBytes(size);
        if(bytes.Length!=size)throw new EndOfStreamException();
        return new JavaScriptSerializer().Deserialize<Message>(Encoding.UTF8.GetString(bytes));
    }
    static readonly BinaryWriter Out = new BinaryWriter(Console.OpenStandardOutput());
    static void Send(object obj) {
        lock(Out) {
            var b=Encoding.UTF8.GetBytes(Json.Serialize(obj));
            Out.Write(b.Length); Out.Write(b); Out.Flush();
        }
    }
    static string Pick(Message m, string key, params string[] values) {
        string v;
        if(m.settings!=null && m.settings.TryGetValue(key,out v) && values.Contains(v)) return v;
        return values[0];
    }
    static string Quote(string arg) {
        if(arg.Contains("\"") || arg.EndsWith("\\")) throw new InvalidDataException();
        return "\""+arg+"\"";
    }
    static ProcessStartInfo Start(string app, IEnumerable<string> args) {
        return new ProcessStartInfo(Tool(app),String.Join(" ",args.Select(Quote))) {
            WorkingDirectory=Tools,UseShellExecute=false,RedirectStandardInput=true,RedirectStandardOutput=true,RedirectStandardError=true,
            StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8,CreateNoWindow=true
        };
    }
    static int Run(string app, IEnumerable<string> args, Action<string> line, out string err) {
        var recent=new Queue<string>();
        using(var p=new Process{StartInfo=Start(app,args)}) {
            p.ErrorDataReceived+=(s,e)=>{
                if(!String.IsNullOrWhiteSpace(e.Data)) {
                    if(recent.Count==10) recent.Dequeue();
                    recent.Enqueue(e.Data);
                }
            };
            StartTool(p); p.BeginErrorReadLine();
            string value;
            while((value=p.StandardOutput.ReadLine())!=null)if(!Cancelled)line(value);
            p.WaitForExit(); CheckStop();
            err=String.Join("\n",recent);
            return p.ExitCode;
        }
    }
    static string Why(string err) {
        string e=err.ToLowerInvariant();
        if(e.Contains("no space left")||e.Contains("disk full"))return "保存先の空き容量が不足しています。";
        if(e.Contains("permission denied")||e.Contains("access is denied"))return "書き込みが拒否されました。保存先を変更してください。";
        if(e.Contains("429")||e.Contains("too many requests"))return "サイトのアクセス制限です。時間を置いてください（429）。";
        if(e.Contains("sign in")||e.Contains("private video")||e.Contains("login required"))return "ログインまたは認証が必要なため取得できません。";
        if(e.Contains("403"))return "サイトが取得を拒否しました（403）。yt-dlp のバージョンと動画の公開状態を確認してください。";
        if(e.Contains("getaddrinfo")||e.Contains("resolve")||e.Contains("timed out")||e.Contains("network is unreachable"))return "通信エラーです。ネット接続と名前解決を確認してください。";
        if(e.Contains("format is not available")||e.Contains("no video formats"))return "サイトから利用可能な映像形式を取得できませんでした。";
        if(e.Contains("drm"))return "DRM で保護されているため保存できません。";
        if(e.Contains("video unavailable"))return "動画が非公開、削除済み、または再生地域の対象外です。";
        if(e.Contains("challenge") || e.Contains("javascript runtime"))return "プレーヤー解析に失敗しました。yt-dlp と Deno の更新を確認してください。";
        string last=err.Split('\n').LastOrDefault(x=>x.Contains("ERROR:"))??err.Split('\n').LastOrDefault();
        last=Regex.Replace(last??"",@"https?://\S+","[URL]");
        return String.IsNullOrWhiteSpace(last)?"処理を完了できませんでした。":last.Substring(0,Math.Min(210,last.Length));
    }
    class Streams {
        public string Video="", Audio="", Pixel="", Height="";
        public double Duration;
    }
    static Streams Inspect(string file,bool audio=false) {
        string err;
        var data=new Streams();
        int rc=Run("ffprobe",new[]{"-v","error","-show_entries","stream=codec_type,codec_name,height,pix_fmt:format=duration","-of","compact=p=0",file},s=>{
            var parts=s.Split('|').Where(x=>x.Contains("=")).Select(x=>x.Split(new[]{'='},2)).ToDictionary(x=>x[0],x=>x[1]);
            string type,codec,h,pix,seconds;
            if(parts.TryGetValue("duration",out seconds))Double.TryParse(seconds,System.Globalization.NumberStyles.Float,System.Globalization.CultureInfo.InvariantCulture,out data.Duration);
            if(!parts.TryGetValue("codec_type",out type)||!parts.TryGetValue("codec_name",out codec))return;
            if(type=="video" && data.Video==""){
                data.Video=codec;
                if(parts.TryGetValue("height",out h))data.Height=h;
                if(parts.TryGetValue("pix_fmt",out pix))data.Pixel=pix;
            }
            if(type=="audio" && data.Audio=="")data.Audio=codec;
        },out err);
        if(rc!=0 || (audio?data.Audio=="":data.Video==""))throw new InvalidDataException("ffprobe で映像を確認できません。"+Why(err));
        return data;
    }
    static string Finish(string source,string temp,string format,Streams input) {
        bool mp4=format=="mp4",web=format=="webm";
        bool cv=mp4?(input.Video!="h264"||input.Pixel!="yuv420p"):web&&!new[]{"vp8","vp9","av1"}.Contains(input.Video);
        bool ca=input.Audio!=""&&(mp4?input.Audio!="aac":web&&!new[]{"opus","vorbis"}.Contains(input.Audio));
        if(!cv&&!ca&&!mp4&&Path.GetExtension(source)=="."+format)return source;
        string converted=Path.Combine(temp,Guid.NewGuid().ToString("N")+"."+format);
        var ff=new List<string>{"-nostdin","-hide_banner","-loglevel","error","-n","-progress","pipe:1","-i",source,
            "-map","0:v:0","-map","0:a:0?","-map_metadata","0","-map_chapters","0"};
        if(!cv)ff.AddRange(new[]{"-c:v","copy"});
        else if(mp4)ff.AddRange(new[]{"-c:v","libx264","-preset","veryfast","-crf","18","-vf","pad=ceil(iw/2)*2:ceil(ih/2)*2","-pix_fmt","yuv420p"});
        else ff.AddRange(new[]{"-c:v","libvpx-vp9","-row-mt","1","-cpu-used","4","-crf","28","-b:v","0"});
        if(!ca)ff.AddRange(new[]{"-c:a","copy"});
        else ff.AddRange(new[]{"-c:a",mp4?"aac":"libopus","-b:a","192k"});
        if(mp4)ff.AddRange(new[]{"-movflags","+faststart"});
        ff.Add(converted);
        string action=cv?"映像変換":ca?"音声変換":"格納中";
        Send(new{status=action+"…"});
        string err;
        int last=-1;
        int rc=Run("ffmpeg",ff,s=>{
            long us;
            if(input.Duration>0 && s.StartsWith("out_time_us=") && Int64.TryParse(s.Substring(12),out us)){
                int pct=(int)Math.Min(99,us/10000.0/input.Duration);
                if(pct>last){last=pct; Send(new{status=action+" "+pct+"%"});}
            }
        },out err);
        if(rc!=0)throw new InvalidDataException("FFmpeg 変換失敗　"+Why(err));
        return converted;
    }
    static string Opt(Message m,string k,string def=""){
        string x;return m.settings!=null&&m.settings.TryGetValue(k,out x)&&x!=null?x:def;
    }
    static double Num(Message m,string k,double def,double min,double max){
        double x;var s=Opt(m,k);
        if(s=="")return def;
        if(!Double.TryParse(s,System.Globalization.NumberStyles.AllowDecimalPoint,System.Globalization.CultureInfo.InvariantCulture,out x)||Double.IsNaN(x)||x<min||x>max)throw new IOException("数値を確認してください　"+k);
        return x;
    }
    static string N(double x){return x.ToString("0.######",System.Globalization.CultureInfo.InvariantCulture);}
    static bool Audio(string f){return new[]{"mp3","m4a","wav","flac","opus"}.Contains(f);}
    static string ConvertClip(Message m,string path,string temp,string fmt,Streams input){
        double start=Num(m,"start",0,0,864000), end=Num(m,"end",0,0,864000);
        if((end>0&&end<=start)||(input.Duration>0&&start>=input.Duration))throw new IOException("開始・終了時間を確認してください。");
        bool audio=Audio(fmt), gif=fmt=="gif", web=fmt=="webm";
        if(audio&&input.Audio=="")throw new IOException("この動画に音声がありません。");
        var vf=new List<string>();
        var fps=Opt(m,"fps","any");
        if(fps=="any"||fps=="")fps=gif?"12":"";
        if(fps!=""){
            if(!Regex.IsMatch(fps,@"^\d{1,3}(\.\d{1,3})?$")||double.Parse(fps,System.Globalization.CultureInfo.InvariantCulture)<1||double.Parse(fps,System.Globalization.CultureInfo.InvariantCulture)>240)throw new IOException("fps は 1～240 を指定してください。");
            if(fps=="23.976")fps="24000/1001";if(fps=="29.97")fps="30000/1001";if(fps=="59.94")fps="60000/1001";
            vf.Add("fps="+fps);
        }
        if(Opt(m,"crop")=="1"){
            double x=Num(m,"x",0,0,99),y=Num(m,"y",0,0,99),w=Num(m,"w",100,1,100),h=Num(m,"h",100,1,100);
            if(x+w>100.001||y+h>100.001)throw new IOException("クロップの範囲が画面を超えています。");
            vf.Add("crop=trunc(iw*"+N(w)+"/200)*2:trunc(ih*"+N(h)+"/200)*2:trunc(iw*"+N(x)+"/200)*2:trunc(ih*"+N(y)+"/200)*2");
        }
        var limit=Pick(m,"quality","max","2160","1440","1080","720","480","360");
        if(!audio&&!gif&&limit!="max"&&int.Parse(input.Height)>int.Parse(limit))
            vf.Add("scale=-2:min("+limit+@"\,ih)");
        if(!audio&&!gif&&fmt!="mov"&&vf.Count==0&&start==0&&end==0)return Finish(path,temp,fmt,input);
        var dest=Path.Combine(temp,Guid.NewGuid().ToString("N")+"."+fmt);
        var a=new List<string>{"-nostdin","-hide_banner","-loglevel","error","-n","-progress","pipe:1"};
        if(start>0)a.AddRange(new[]{"-ss",N(start)});
        a.AddRange(new[]{"-i",path});
        if(end>0)a.AddRange(new[]{"-t",N(end-start)});
        string bitrate=Pick(m,"bitrate","192","128","256","320")+"k";
        if(audio){
            string enc=fmt=="mp3"?"libmp3lame":fmt=="wav"?"pcm_s16le":fmt=="flac"?"flac":fmt=="opus"?"libopus":"aac";
            a.AddRange(new[]{"-map","0:a:0","-vn","-c:a",enc});
            if(fmt!="wav"&&fmt!="flac")a.AddRange(new[]{"-b:a",bitrate});
        }else if(gif){
            string size=Pick(m,"gifwidth","480","320","640","960","original");
            if(size!="original")vf.Add("scale=min("+size+@"\,iw):-1:flags=lanczos");
            a.AddRange(new[]{"-an","-vf",String.Join(",",vf)+",split[p][v];[p]palettegen=stats_mode=diff[pal];[v][pal]paletteuse=dither=sierra2_4a","-loop","0"});
        }else{
            vf.Add("pad=ceil(iw/2)*2:ceil(ih/2)*2");
            a.AddRange(new[]{"-map","0:v:0","-map","0:a:0?","-vf",String.Join(",",vf),"-pix_fmt","yuv420p"});
            a.AddRange(web?new[]{"-c:v","libvpx-vp9","-row-mt","1","-cpu-used","4","-crf","28","-b:v","0","-c:a","libopus"}:new[]{"-c:v","libx264","-preset","veryfast","-crf","18","-c:a","aac"});
            if(fmt=="mov"||fmt=="mp4")a.AddRange(new[]{"-movflags","+faststart"});
            a.AddRange(new[]{"-b:a",bitrate});
        }
        a.Add(dest);
        string err;
        double dur=(end>0?end:input.Duration)-start;
        Send(new{status="変換中…"});
        if(Run("ffmpeg",a,s=>{long us;if(dur>0&&s.StartsWith("out_time_us=")&&Int64.TryParse(s.Substring(12),out us))Send(new{status="変換中 "+Math.Min(99,(int)(us/10000.0/dur))+"%"});},out err)!=0)throw new IOException("FFmpeg　"+Why(err));
        return dest;
    }
    static string PublicUrl(string value){
        Uri u;System.Net.IPAddress ip;
        if(!Uri.TryCreate(value,UriKind.Absolute,out u)||u.Scheme!="https"||!u.IsDefaultPort||u.UserInfo!=""||u.HostNameType!=UriHostNameType.Dns||!u.Host.Contains(".")||u.Host.EndsWith(".")||System.Net.IPAddress.TryParse(u.Host,out ip)||Regex.IsMatch(u.Host,@"(^|\.)(localhost|local|internal|lan)$"))throw new IOException("動画の HTTPS URL を指定してください。");
        return u.AbsoluteUri;
    }


    static void Download(Message m,string dest,string temp,bool retried=false) {
        var quality=Pick(m,"quality","max","2160","1440","1080","720","480","360");
        var format=Pick(m,"format","mp4","mkv","webm","mov","gif","mp3","wav","m4a","flac","opus");
        var url=PublicUrl(m.url);
        Uri u=new Uri(url);
        bool youtube=Regex.IsMatch(u.Host,@"(^|\.)youtube\.com$")||u.Host=="youtu.be";
        bool batch=Opt(m,"batch")=="1";
        if(batch){
            string list=System.Web.HttpUtility.ParseQueryString(u.Query)["list"];
            if(!youtube||!Regex.IsMatch(list??"",@"^[a-zA-Z0-9_-]+$"))throw new IOException("YouTube のプレイリストを指定してください。");
            url="https://www.youtube.com/playlist?list="+list;
        }else if(youtube&&u.AbsolutePath=="/playlist")throw new IOException("プレイリストを選択してください。");
        var naming=Pick(m,"naming","title","date","channel","id");

        var subs=Pick(m,"subs","none","ja","en","both");
        if(!retried && !batch && subs=="none"){
            var direct=Direct(m,u,temp,quality);
            if(direct!=null){
                var target=Publish(m,dest,temp,direct,format,subs);
                Send(new{done=true,path=target,details="1 件保存"});return;
            }
        }
        CheckStop();
        var output=(batch?"%(playlist_index)03d - ":"")+(naming=="channel"?"%(channel).18s - ":naming=="date"?"%(upload_date)s - ":"")+
            (naming=="id"?"":"%(title).58s ")+ "[%(id)s].%(ext)s";
        var args=new List<string> {
            "--ignore-config","--no-plugin-dirs","--no-remote-components",batch?"--yes-playlist":"--no-playlist","--no-cache-dir",
            "--ffmpeg-location",Tools,
            "--no-overwrites","--windows-filenames","--encoding","utf-8","--socket-timeout","25","--retries","3",
            "--fragment-retries","4","--concurrent-fragments","4","--abort-on-unavailable-fragments",
            "-P",temp,"-o",output,
            "--newline","--progress","--progress-delta","0.7","--progress-template","download:PROG:%(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s",
            "--print","before_dl:TITLE:%(title)j","--print","after_move:FILE:%(filepath)s","--no-simulate","--no-quiet","--no-colors"
        };
        if(File.Exists(Tool("deno")))args.AddRange(new[]{"--js-runtimes","deno:"+Tool("deno")});
        if(quality!="max")args.AddRange(new[]{"-S","res:"+quality});
        if(batch){
            int first=(int)Num(m,"first",1,1,999999),last=(int)Num(m,"last",0,1,999999);
            if(last>0&&last<first)throw new IOException("リストの範囲を確認してください。");
            args.AddRange(new[]{"--ignore-errors","--playlist-start",first.ToString()});
            if(last>0)args.AddRange(new[]{"--playlist-end",last.ToString()});
        }else args.AddRange(new[]{"--playlist-items","1"});
        if(Opt(m,"start","0")!="0"||Num(m,"end",0,0,864000)>0||Audio(format)||format=="gif")subs="none";
        if(subs!="none")args.AddRange(new[]{"--write-subs","--sub-langs",subs=="both"?"ja,en":subs,"--sub-format","vtt/best"});
        if(u.Host=="v.redd.it" && u.AbsolutePath.EndsWith(".mpd"))args.Add("--force-generic-extractor");
        args.Add("--"); args.Add(url);
        string err;int count=0,failed=0;string final="",issue="";
        Send(new{status="動画情報を確認中…"});
        int rc=Run("yt-dlp",args,line=>{
            if(line.StartsWith("TITLE:") && line.Substring(6).StartsWith("\"")){
                var title=Json.Deserialize<string>(line.Substring(6));
                Send(new{status="ダウンロード中…",title=title});
            }
            if(line.StartsWith("FILE:")){
                string path=line.Substring(5);
                try{final=Publish(m,dest,temp,path,format,subs);count++;if(batch)Send(new{status=count+" 件保存済み"});}
                catch(Exception ex){failed++;issue=ex.Message;}
            }
            if(line.StartsWith("[Merger]"))Send(new{status="映像と音声を結合中…"});
            if(line.StartsWith("PROG:")) {
                var num=Regex.Match(line,@"\d+(?:\.\d+)?%");
                var fields=line.Split('|');
                string info=fields.Length==3&&fields[1].Contains("/s")?fields[1].Trim()+(fields[2].Contains(":")?"  ·  残り "+fields[2].Trim():""):"";
                if(num.Success)Send(new{status=num.Value=="100.0%"?"処理中…":num.Value,info=info});
            }
        },out err);
        CheckStop();
        if(count==0){
            if(issue!=""){Send(new{error=issue});return;}
            if(!batch && !String.IsNullOrEmpty(m.fallback) &&
                ((Regex.IsMatch(u.Host,@"(^|\.)reddit\.com$") && Regex.IsMatch(m.fallback,@"^https://v\.redd\.it/[a-zA-Z0-9]+/DASHPlaylist\.mpd$")) ||
                 (Regex.IsMatch(u.Host,@"(^|\.)instagram\.com$") && Regex.IsMatch(m.fallback,@"^https://[\w.-]+\.(cdninstagram\.com|fbcdn\.net)/[^?#\s]+\.mp4(?:\?[^#\s]*)?$")) ||
                 (Regex.IsMatch(u.Host,@"(^|\.)tiktok\.com$") && Regex.IsMatch(m.fallback,@"^https://[\w.-]+\.(tiktokcdn\.com|tiktokv\.com)/[^?#\s]+(?:\?[^#\s]*)?$"))) &&
                !Regex.IsMatch(err,@"(?i)private|login|log in|sign in|forbidden|403|401|429|restricted|DRM|age.verif|challenge|blocked|cookies|copyright")){
                Send(new{status="公開プレーヤーの動画を確認中…"});
                m.url=m.fallback;m.fallback=null;Download(m,dest,temp,true);return;
            }
            Send(new{error=rc!=0||err.Contains("ERROR:")?"yt-dlp　"+Why(err):batch?"指定範囲に保存可能な項目がありません。":"投稿から動画を取得できませんでした。投稿単体の URL を確認してください。"});return;
        }
        Send(new{done=true,path=batch?dest:final,details=count+" 件保存"+(failed>0||rc!=0||err.Contains("ERROR:")?"（一部失敗）":"")});
    }
    static string Publish(Message m,string dest,string temp,string path,string format,string subs){
        if(!File.Exists(path)||!String.Equals(Path.GetDirectoryName(Path.GetFullPath(path)),temp,StringComparison.OrdinalIgnoreCase))throw new IOException("取得ファイルを確認できません。");
        var input=Inspect(path);
        string file=ConvertClip(m,path,temp,format,input);
        var info=Inspect(file,Audio(format));
        if(new FileInfo(file).Length==0||(format!="gif"&&input.Audio!=""&&info.Audio==""))throw new IOException("出力検証に失敗しました。");
        string name=Path.GetFileNameWithoutExtension(path),target=null,stem=null;
        for(int i=0;i<10000;i++){
            stem=name+(i==0?"":" ("+i+")");
            target=Path.Combine(dest,stem+"."+format);
            try {
                lock(Gate){
                    CheckStop();
                    File.Move(file,target);
                    if(Opt(m,"batch")!="1")Committed=true;
                }
                break;
            }
            catch(IOException){if(!File.Exists(target))throw;target=null;}
        }
        if(target==null)throw new IOException("同名ファイルが多すぎます。");
        int saved=0;
        if(subs!="none")foreach(var sub in Directory.GetFiles(temp)){
            string leaf=Path.GetFileName(sub);
            if(leaf.StartsWith(name+".") && Regex.IsMatch(leaf.Substring(name.Length),@"^\.(ja|en)\.(vtt|srt|ttml|srv[1-3]|json3)$")){
                try{File.Move(sub,Path.Combine(dest,stem+leaf.Substring(name.Length)));saved++;}catch(IOException){}
            }
        }
        if(file!=path&&File.Exists(path))File.Delete(path);
        return target;
    }
    static void Save(Message m){
        if(!m.confirmed)throw new IOException("保存指示を確認できません。");
        if(String.IsNullOrEmpty(m.url)&&Regex.IsMatch(m.id??"",@"^[a-zA-Z0-9_-]{11}$"))m.url="https://www.youtube.com/watch?v="+m.id;
        var dest=Destination.Validate(Destination.Current());
        var temp=Path.Combine(dest,".vs-"+Guid.NewGuid().ToString("N").Substring(0,16));
        Directory.CreateDirectory(temp);
        try{CheckStop();Download(m,dest,temp);}
        finally{Cleanup(temp);}
    }
    static string Missing(){return String.Join(", ",new[]{"yt-dlp","ffmpeg","ffprobe","deno"}.Where(n=>!File.Exists(Tool(n))).Select(n=>n+".exe"));}

    [STAThread] static int Main(string[] args) {
        try {
            if(args.Length==0 || args[0]!=Origin) return 1;
            var m=Read();
            if(m.action=="probe") {
                Send(new {ready=Ready(),missing=Missing(),version="6.0.0",build="6.0.0",api=4,destination=Destination.Current(),folder=Tools});
                if(Ready() && args.Any(a=>a.StartsWith("--parent-window="))) {
                    try {File.WriteAllText(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"browser.check"),DateTime.UtcNow.ToString("o"));}catch{}
                }
            }
            else if(m.action=="choose") Send(new {destination=Destination.Choose()});
            else if(m.action=="save") SaveWithControl(m);
            else throw new InvalidDataException();
            return 0;
        } catch(Exception e) {
            try {Send(new {error=e is UnauthorizedAccessException?"書き込みが拒否されました。保存先を変更してください。":e.Message});}catch{}
            return 1;
        }
    }
}
