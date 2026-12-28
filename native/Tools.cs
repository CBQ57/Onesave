using System;
using System.IO;
using System.IO.Compression;
using System.Linq;
using System.Net;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Drawing;

public static class ToolPack {
    class Package {
        public string Prefix, FileName, Digest;
        public string[] Files;
        public Package(string prefix,string file,string sha,params string[] files) {
            Prefix="https://github.com/"+prefix+"/";FileName=file;Digest=sha;Files=files;
        }
    }
    static readonly Package[] Sources={
        new Package("yt-dlp/yt-dlp/releases/download/2026.12.12","yt-dlp.exe","4ecf269cf8d492df9a1e5c8b52658a2b531bb18cb7739045229707fa3d8c76b6","yt-dlp.exe"),
        new Package("GyanD/codexffmpeg/releases/download/9.1","ffmpeg-9.1-essentials_build.zip","b9bbbb3acece000cbeec994f856649354e52c773807841e78908374b24d658fd","ffmpeg.exe","ffprobe.exe"),
        new Package("denoland/deno/releases/download/v2.9.10","deno-x86_64-pc-windows-msvc.zip","a450f28de01bcad49005eb4a1963883e871c19a0a1f642292882e5d079f3482d","deno.exe")
    };
    static void Download(Package p,string file,Action<string> progress,CancellationToken cancel){
        var req=(HttpWebRequest)WebRequest.Create(p.Prefix+p.FileName);
        req.UserAgent="OneSave-Setup/6.0.0";
        req.Timeout=90000;req.ReadWriteTimeout=90000;
        using(cancel.Register(req.Abort))
        using(var response=(HttpWebResponse)req.GetResponse())
        using(var input=response.GetResponseStream())
        using(var output=new FileStream(file,FileMode.CreateNew,FileAccess.Write)){
            if(response.ResponseUri.Scheme!="https")throw new IOException("HTTPS 接続が必要です。");
            var buffer=new byte[131072];int n;
            long next=0;
            while((n=input.Read(buffer,0,buffer.Length))>0){
                cancel.ThrowIfCancellationRequested();
                output.Write(buffer,0,n);
                if(output.Length>256000000)throw new IOException("配布ファイルのサイズが不正です。");
                if(output.Length>=next){
                    next=output.Length+500000;
                    progress(String.Format("{0}  ・  {1:0.0} MB",p.Files[0],output.Length/1000000.0));
                }
            }
        }
    }
    public static void Prepare(string target,string packages,string temp,Action<string> progress,CancellationToken cancel) {
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        Directory.CreateDirectory(temp);
        foreach(var p in Sources){
            var missing=p.Files.Where(n=>!File.Exists(Path.Combine(target,n))).ToArray();
            if(missing.Length==0)continue;
            cancel.ThrowIfCancellationRequested();
            var file=Path.Combine(packages,p.FileName);
            if(!File.Exists(file)){
                progress("ダウンロード中　"+p.Files[0]);
                file=Path.Combine(temp,p.FileName+".download");
                Download(p,file,progress,cancel);
            }
            progress("ファイルを検証中　"+p.Files[0]);
            using(var stream=File.OpenRead(file)){
                using(var sha=SHA256.Create()){
                    if(!String.Equals(BitConverter.ToString(sha.ComputeHash(stream)).Replace("-",""),p.Digest,StringComparison.OrdinalIgnoreCase))
                        throw new InvalidDataException("SHA-256 が一致しません。\n"+p.FileName);
                }
                stream.Position=0;
                cancel.ThrowIfCancellationRequested();
                if(p.FileName.EndsWith(".exe")){
                    using(var dest=new FileStream(Path.Combine(temp,p.FileName),FileMode.CreateNew))stream.CopyTo(dest);
                }else{
                    using(var zip=new ZipArchive(stream,ZipArchiveMode.Read)){
                        foreach(var name in missing){
                            progress("展開中　"+name);
                            var entry=zip.Entries.Single(e=>e.Name==name);
                            using(var src=entry.Open())
                            using(var dest=new FileStream(Path.Combine(temp,name),FileMode.CreateNew))src.CopyTo(dest);
                        }
                    }
                }
            }
        }
    }
    public static void Run(string target,string packages,string temp){
        using(var f=new Form())
        using(var cts=new CancellationTokenSource()){
            f.Text="OneSave セットアップ";f.StartPosition=FormStartPosition.CenterScreen;
            f.FormBorderStyle=FormBorderStyle.FixedDialog;f.MaximizeBox=false;
            f.Font=new Font("Yu Gothic UI",10);f.ClientSize=new Size(450,158);
            var status=new Label{Text="ツールを準備中",AutoEllipsis=true};
            status.SetBounds(22,23,405,32);
            var bar=new ProgressBar{Style=ProgressBarStyle.Marquee,MarqueeAnimationSpeed=24};
            bar.SetBounds(22,64,405,8);
            var stop=new Button{Text="キャンセル"};stop.SetBounds(310,98,117,36);
            f.Controls.AddRange(new Control[]{bar,status,stop});
            bool done=false;Exception error=null;
            stop.Click+=(a,b)=>{stop.Enabled=false;status.Text="中止しています…";cts.Cancel();};
            f.FormClosing+=(a,b)=>{if(!done){b.Cancel=true;stop.PerformClick();}};
            f.Shown+=async(a,b)=>{
                try{
                    await Task.Run(()=>Prepare(target,packages,temp,
                        text=>f.BeginInvoke((Action)(()=>status.Text=text)),cts.Token));
                }catch(Exception ex){error=ex;}
                finally{done=true;f.Close();}
            };
            f.ShowDialog();
            cts.Token.ThrowIfCancellationRequested();
            if(error!=null)throw error;
        }
    }
}
