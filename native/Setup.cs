using System;
using System.IO;
using System.Reflection;
using System.Linq;
using System.Collections.Generic;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

public static class Setup {
    // Preserve the protocol name and extension identity used in versions 2–5.
    const string Host="jp.videosave.bridge", Id="pifjpedkpageifghfeabkpaninlbalid";
    const string Title="Onesave 6.0.0";
    static readonly string[] Tools={"yt-dlp.exe","ffmpeg.exe","ffprobe.exe","deno.exe"};
    static readonly string[] Extension={"manifest.json","icon.png","page.js","worker.js","panel.html","panel.js"};
    static readonly JavaScriptSerializer Json=new JavaScriptSerializer();
    static byte[] Data(string name) {
        using(var s=Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using(var ms=new MemoryStream()){s.CopyTo(ms);return ms.ToArray();}
    }
    static void CheckPath(string file) {
        for(string p=Path.GetFullPath(file);p!=null;p=Path.GetDirectoryName(p))
            if((Directory.Exists(p)||File.Exists(p)) && (File.GetAttributes(p)&FileAttributes.ReparsePoint)!=0)
                throw new IOException("リンク先への書き込みはできません。\n"+p);
    }
    static bool Known(string dir) {
        string manifest=Path.Combine(dir,"manifest.json");
        if(!File.Exists(manifest))return false;
        var m=Json.Deserialize<Dictionary<string,object>>(File.ReadAllText(manifest));
        var current=Json.Deserialize<Dictionary<string,object>>(Encoding.UTF8.GetString(Data("manifest.json")));
        return m.ContainsKey("key") && (string)m["key"]==(string)current["key"] &&
            new Version((string)m["version"])<=new Version((string)current["version"]);
    }
    static void Register(string file, Stack<Action> undo) {
        foreach(string browser in new[]{@"Chromium",@"Microsoft\Edge",@"Google\Chrome",@"BraveSoftware\Brave-Browser"}){
            string path=@"Software\"+browser+@"\NativeMessagingHosts\"+Host;
            using(var key=Registry.CurrentUser.CreateSubKey(path)){
                string previous=(string)key.GetValue(null);
                if(previous==file)continue;
                key.SetValue("",file,RegistryValueKind.String);
                undo.Push(()=>{using(var k=Registry.CurrentUser.OpenSubKey(path,true)){
                    if(previous==null)k.DeleteValue("",false);else k.SetValue("",previous);
                }});
            }
        }
    }
    // This entry point also permits isolated tests without touching browser registration.
    public static void Install(string root,string legacy,string tools,bool register) {
        string ext=Path.Combine(root,"extension"), manifest=Path.Combine(root,Host+".json");
        string targetTools=Path.Combine(root,"tools");
        var folders=new List<string>{ext};
        if(Directory.Exists(ext)&&Directory.EnumerateFileSystemEntries(ext).Any()&&!Known(ext))
            throw new IOException("別の拡張機能または新しいバージョンがあります。\n"+ext);
        if(Known(legacy))folders.Add(legacy);
        var files=new Dictionary<string,byte[]>();
        foreach(string dir in folders)foreach(string name in Extension)files.Add(Path.Combine(dir,name),Data(name));
        foreach(string name in new[]{"Bridge.exe","Onesave.exe"})files.Add(Path.Combine(root,name),Data(name));
        string old=Path.Combine(root,"VideoSave.exe");
        if(File.Exists(old)&&Known(ext))files.Add(old,Data("Onesave.exe"));
        var native=new {name=Host,description=Title,path=Path.Combine(root,"Bridge.exe"),type="stdio",
            allowed_origins=new[]{"chrome-extension://"+Id+"/"}};
        files.Add(manifest,Encoding.UTF8.GetBytes(Json.Serialize(native)));
        var missing=Tools.Where(n=>!File.Exists(Path.Combine(targetTools,n))).ToList();
        foreach(string name in missing){
            CheckPath(Path.Combine(targetTools,name));
            if(!File.Exists(Path.Combine(tools,name)))throw new IOException(name+" が見つかりません。");
        }
        foreach(string path in files.Keys)CheckPath(path);
        var undo=new Stack<Action>();
        string suffix=".pre60-"+Guid.NewGuid().ToString("N");
        try {
            Directory.CreateDirectory(targetTools);
            foreach(string name in missing){
                string dest=Path.Combine(targetTools,name);
                File.Copy(Path.Combine(tools,name),dest);
                undo.Push(()=>File.Delete(dest));
            }
            foreach(var item in files){
                string path=item.Key,tmp=path+suffix+".tmp",bak=path+suffix;
                Directory.CreateDirectory(Path.GetDirectoryName(path));
                if(File.Exists(path)&&File.ReadAllBytes(path).SequenceEqual(item.Value))continue;
                try{
                    using(var stream=new FileStream(tmp,FileMode.CreateNew))stream.Write(item.Value,0,item.Value.Length);
                    if(File.Exists(path)){File.Replace(tmp,path,bak);undo.Push(()=>File.Replace(bak,path,null));}
                    else{File.Move(tmp,path);undo.Push(()=>File.Delete(path));}
                    if(!File.ReadAllBytes(path).SequenceEqual(item.Value))throw new IOException("検証失敗\n"+path);
                }finally{if(File.Exists(tmp))File.Delete(tmp);}
            }
            if(register)Register(manifest,undo);
        }catch{
            foreach(Action action in undo)try{action();}catch(IOException){}
            throw;
        }
    }
    [STAThread] static int Main() {
        Application.EnableVisualStyles();
        try {
            string programs=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs");
            string previous=Path.Combine(programs,"VideoSave"),root=Path.Combine(programs,"Onesave");
            if(!Directory.Exists(root)&&File.Exists(Path.Combine(previous,"Bridge.exe"))&&
                File.Exists(Path.Combine(previous,"extension","manifest.json")))root=previous;
            string legacy=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),@"Downloads\VideoSave_Brave_v2\extension");
            string tools=Path.Combine(root,"tools");
            var missing=Tools.Where(n=>!File.Exists(Path.Combine(tools,n))).ToList();
            string packages=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"packages");
            string msg="拡張機能と保存ツールをインストールし、Chrome、Brave、Edge、Chromium に登録します。\n\n"+root;
            if(missing.Count>0)msg+="\n\n次のツールを追加します。\n"+String.Join("、",missing)
                +"\n同梱されていない場合は GitHub の配布元から取得します（最大約188 MB）。";
            if(MessageBox.Show(msg,Title,MessageBoxButtons.OKCancel)!=DialogResult.OK)return 1;
            if(missing.Count==0) Install(root,legacy,tools,true);
            else{
                string temp=Path.Combine(Path.GetTempPath(),"OneSave-"+Guid.NewGuid().ToString("N"));
                try{
                    ToolPack.Run(tools,packages,temp);
                    Install(root,legacy,temp,true);
                }catch(OperationCanceledException){return 1;}
                finally{
                    try{if(Directory.Exists(temp))Directory.Delete(temp,true);}
                    catch(IOException){}catch(UnauthorizedAccessException){}
                }
            }
            MessageBox.Show("インストール完了\n\nブラウザの拡張機能管理画面（chrome://extensions/ など）を開きます。\n更新の場合は拡張機能の再読み込みボタンを押し、動画のページを再読み込みします。\n\n初回はデベロッパーモードをオンにし、「パッケージ化されていない拡張機能を読み込む」で以下を選びます。\n\n"+Path.Combine(root,"extension"),Title);
            return 0;
        }catch(Exception e){MessageBox.Show(e.Message,Title,MessageBoxButtons.OK,MessageBoxIcon.Error);return 1;}
    }
}
