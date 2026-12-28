using System;
using System.IO;
using System.Threading;
class Check {
 static int Main(string[] args) {
    try {Run(args);return 0;}
    catch(Exception ex){for(;ex!=null;ex=ex.InnerException)Console.Error.WriteLine(ex.GetType().Name+": "+ex.Message);return 1;}
 }
 static void Run(string[] args) {
    var proxy=Environment.GetEnvironmentVariable("HTTPS_PROXY");
    if(!String.IsNullOrEmpty(proxy)) System.Net.WebRequest.DefaultWebProxy=new System.Net.WebProxy(proxy);
    string work=Path.GetFullPath(args[0]),cache=Path.GetFullPath(args[1]);
    string dest=Path.Combine(work,"installed"),legacy=Path.Combine(work,"legacy");
    string tools=Path.Combine(dest,"tools"),stage=Path.Combine(work,"stage");
    if(Directory.Exists(work))throw new IOException("Test directory already exists.");
    ToolPack.Prepare(tools,cache,stage,Console.WriteLine,CancellationToken.None);
    Setup.Install(dest,legacy,stage,false);
    ToolPack.Prepare(tools,Path.Combine(work,"no-cache"),Path.Combine(work,"second"),Console.WriteLine,CancellationToken.None);
    Setup.Install(dest,legacy,Path.Combine(work,"second"),false);
    string bad=Path.Combine(work,"bad");
    Directory.CreateDirectory(bad);
    File.WriteAllText(Path.Combine(bad,"yt-dlp.exe"),"incomplete");
    try{
        ToolPack.Prepare(legacy,bad,Path.Combine(work,"reject"),Console.WriteLine,CancellationToken.None);
        throw new Exception("Tampered file accepted");
    }catch(InvalidDataException){Console.WriteLine("Checksum rejection OK");}
 }
}
