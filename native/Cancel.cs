using System;
using System.IO;
using System.Net;
using System.Diagnostics;
using System.Threading;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;

partial class Bridge {
    // One Native Messaging connection owns exactly one download and its child processes.
    static readonly object Gate = new object();
    static volatile bool Cancelled;
    static bool Committed;
    static HttpWebRequest Pending;
    static IntPtr Job;
    [DllImport("kernel32.dll",SetLastError=true)] static extern IntPtr CreateJobObject(IntPtr attributes,string name);
    [DllImport("kernel32.dll",SetLastError=true)] static extern bool AssignProcessToJobObject(IntPtr job,IntPtr process);
    [DllImport("kernel32.dll",SetLastError=true)] static extern bool TerminateJobObject(IntPtr job,uint code);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    static void CheckStop(){
        if(Cancelled)throw new OperationCanceledException();
    }
    static void StartTool(Process p){
        lock(Gate){
            CheckStop();
            if(Job==IntPtr.Zero)Job=CreateJobObject(IntPtr.Zero,null);
            if(Job==IntPtr.Zero)throw new IOException("保存プロセスを準備できませんでした。");
            p.Start();
            p.StandardInput.Close();
            if(!AssignProcessToJobObject(Job,p.Handle)&&!p.HasExited){
                try{p.Kill();}catch(InvalidOperationException){}
                throw new IOException("保存プロセスを管理できませんでした。");
            }
        }
    }
    static void Listen(){
        try{
            var cmd=Read();
            if(cmd==null||cmd.action!="cancel")return;
            HttpWebRequest req;
            lock(Gate){
                if(Committed)return;
                Cancelled=true;
                if(Job!=IntPtr.Zero)TerminateJobObject(Job,1);
                req=Pending;
            }
            if(req!=null)req.Abort();
        }catch(Exception){ /* A closed writer alone is not a cancel request. */ }
    }
    static void SaveWithControl(Message m){
        if(m.cancellable)new Thread(Listen){IsBackground=true}.Start();
        try{
            Save(m);
        }catch(Exception){
            if(!Cancelled)throw;
            Send(new{cancelled=true});
        }finally{
            lock(Gate){
                Committed=true;
                if(Job!=IntPtr.Zero){CloseHandle(Job);Job=IntPtr.Zero;}
            }
        }
    }
    static void Cleanup(string path){
        for(int attempt=0;attempt<15;attempt++){
            try{
                if(!Directory.Exists(path)||(File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)return;
                foreach(var file in Directory.GetFiles(path))File.Delete(file);
                Directory.Delete(path,false);
                return;
            }catch(IOException){}catch(UnauthorizedAccessException){}
            Thread.Sleep(70);
        }
    }
}
