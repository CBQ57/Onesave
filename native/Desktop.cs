using System;
using System.Threading;
using System.IO;
using System.IO.Compression;
using System.Collections.Generic;
using System.Linq;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using System.Web;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Drawing;
using System.Diagnostics;
using System.Threading.Tasks;
using System.Security.Cryptography;
using Microsoft.Win32;

static class Core {
    public const string ID="pifjpedkpageifghfeabkpaninlbalid";
    const string Origin="chrome-extension://"+ID+"/";
    static readonly JavaScriptSerializer Json=new JavaScriptSerializer();
    public static readonly Encoding Utf=new UTF8Encoding(false);
    public static Dictionary<string,object> Call(string root,object msg,Action<string> status,CancellationToken stop=default(CancellationToken)){
        var bytes=Utf.GetBytes(Json.Serialize(msg));
        using(var p=Process.Start(new ProcessStartInfo(Path.Combine(root,"Bridge.exe"),Origin){
            UseShellExecute=false,WorkingDirectory=root,CreateNoWindow=true,RedirectStandardInput=true,RedirectStandardOutput=true
        })){
            var writer=new BinaryWriter(p.StandardInput.BaseStream);
            writer.Write(bytes.Length);writer.Write(bytes);writer.Flush();
            using(stop.Register(()=>{
                try{var cmd=Utf.GetBytes(Json.Serialize(new{action="cancel"}));writer.Write(cmd.Length);writer.Write(cmd);writer.Flush();}catch(IOException){}catch(ObjectDisposedException){}
            })){
            var reader=new BinaryReader(p.StandardOutput.BaseStream);
            while(true){
                int n=reader.ReadInt32(); if(n<=0||n>1048576)throw new IOException("保存ツールの応答を読み取れません。");
                var obj=Json.Deserialize<Dictionary<string,object>>(Utf.GetString(reader.ReadBytes(n)));
                if(obj.ContainsKey("error"))throw new IOException((string)obj["error"]);
                if(obj.ContainsKey("status")){status((string)obj["status"]);continue;}
                p.StandardInput.Close();
                return obj;
            }
            }
        }
    }
}
class Window:Form {
    public bool busy;
    protected Label status;
    protected Label TextAt(string name,int y,int size,int height,Color color){
        var l=new Label{Text=name,Location=new Point(28,y),Size=new Size(542,height),ForeColor=color,Font=new Font("Yu Gothic UI",size,size>=16?FontStyle.Bold:FontStyle.Regular)};
        Controls.Add(l);return l;
    }
    protected Button Btn(string label,int x,int y,int width,bool accent,Action fn){
        var b=new Button{Text=label,Bounds=new Rectangle(x,y,width,40),FlatStyle=FlatStyle.Flat,
            BackColor=accent?Color.FromArgb(240,240,240):Color.FromArgb(54,54,54),
            ForeColor=accent?Color.FromArgb(14,32,42):Color.White,Cursor=Cursors.Hand};
        b.FlatAppearance.BorderSize=0;
        b.Click+=(s,e)=>{try{fn();}catch(Exception ex){MessageBox.Show(ex.Message,"Onesave");}};
        Controls.Add(b);return b;
    }
    protected void Report(string value){if(!IsDisposed)BeginInvoke((Action)(()=>status.Text=value));}
    public Window(string title,string subtitle,int h) {
        Text="Onesave  6.0.0"; BackColor=Color.FromArgb(25,25,25);ForeColor=Color.White;
        Font=new Font("Yu Gothic UI",10);StartPosition=FormStartPosition.CenterScreen;
        FormBorderStyle=FormBorderStyle.FixedDialog;MaximizeBox=false;
        ClientSize=new Size(600,h);AutoScaleMode=AutoScaleMode.None;
        TextAt("O n e s a v e     /     6.0.0",24,10,22,Color.FromArgb(240,240,240));
        TextAt(title,55,18,42,Color.White);
        TextAt(subtitle,98,10,27,Color.FromArgb(196,196,196));
        FormClosing+=(s,e)=>{if(busy){e.Cancel=true;MessageBox.Show("処理の完了をお待ちください。","Onesave");}};
    }
}
class Desktop:Window {
    string dir=AppDomain.CurrentDomain.BaseDirectory;
    TextBox url; ComboBox formats,quality;Button save;
    ComboBox Choice(int x,int width,params string[] values){
        var cb=new ComboBox{Bounds=new Rectangle(x,182,width,30),DropDownStyle=ComboBoxStyle.DropDownList};
        cb.Items.AddRange(values);cb.SelectedIndex=0;Controls.Add(cb);return cb;
    }
    public Desktop():base("動画を保存","投稿または動画ファイルの URL",334){
        url=new TextBox{Bounds=new Rectangle(28,132,539,32),Font=new Font("Segoe UI",12)};
        Controls.Add(url);
        formats=Choice(28,111,"MP4","MKV","WebM","MOV","GIF","MP3","M4A","WAV","FLAC","Opus");
        quality=Choice(150,116,"最高画質","2160p","1440p","1080p","720p","480p","360p");
        status=TextAt("保存先　"+Destination.Current(),232,10,90,Color.Gainsboro);
        Btn("保存先",277,177,113,false,()=>{if(!busy)status.Text="保存先　"+Destination.Choose();});
        save=Btn("ダウンロード",401,177,166,true,Download);AcceptButton=save;
    }
    CancellationTokenSource active;
    async void Download(){
        if(busy){
            save.Enabled=false;status.Text="停止中…";active.Cancel();return;
        }
        string link=url.Text.Trim();Uri u;
        if(!Uri.TryCreate(link,UriKind.Absolute,out u)||u.Scheme!="https"){status.Text="HTTPS の URL を入力してください。";return;}
        var settings=new {format=formats.Text.ToLowerInvariant(),quality=quality.SelectedIndex==0?"max":quality.Text.TrimEnd('p'),batch=u.AbsolutePath=="/playlist"&&u.Host.EndsWith(".youtube.com")?"1":"0"};
        active=new CancellationTokenSource();busy=true;url.Enabled=formats.Enabled=quality.Enabled=false;save.Text="停止";status.Text="接続中…";
        try{
            var result=await Task.Run(()=>Core.Call(dir,new{action="save",url=link,settings=settings,confirmed=true,cancellable=true},Report,active.Token));
            status.Text=result.ContainsKey("cancelled")?"保存を中止しました":result["details"]+Environment.NewLine+result["path"];
        }catch(Exception e){status.Text=e.Message;}
        finally{active.Dispose();save.Text="ダウンロード";url.Enabled=formats.Enabled=quality.Enabled=save.Enabled=true;busy=false;}
    }
    [STAThread] static void Main(){Application.EnableVisualStyles();Application.Run(new Desktop());}
}
