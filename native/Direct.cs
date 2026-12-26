using System;
using System.IO;
using System.Net;
using System.Linq;
using System.Text.RegularExpressions;
using System.Xml;
using System.Xml.Linq;
using System.Collections.Generic;
using System.Diagnostics;

partial class Bridge {
    static bool IsReddit(Uri u){
        return u.Host=="v.redd.it" && Regex.IsMatch(u.AbsolutePath,@"^/[A-Za-z0-9]+/DASHPlaylist\.mpd$");
    }
    static Uri Media(Uri page,string candidate) {
        if(IsReddit(page)||Regex.IsMatch(page.AbsolutePath,@"(?i)\.(mp4|mov|webm|mkv|m4v)$")) return page;
        Uri u;
        if(!Uri.TryCreate(candidate,UriKind.Absolute,out u)||u.Scheme!="https"||!u.IsDefaultPort||u.UserInfo!="")return null;
        if(Regex.IsMatch(page.Host,@"(^|\.)reddit\.com$")&&IsReddit(u))return u;
        if(Regex.IsMatch(page.Host,@"(^|\.)(instagram\.com|threads\.net|threads\.com)$")&&Regex.IsMatch(u.Host,@"\.(cdninstagram\.com|fbcdn\.net|threads\.com)$")&&u.AbsolutePath.EndsWith(".mp4",StringComparison.OrdinalIgnoreCase))return u;
        if(Regex.IsMatch(page.Host,@"(^|\.)tiktok\.com$")&&Regex.IsMatch(u.Host,@"\.(tiktokcdn\.com|tiktokv\.com)$"))return u;
        return null;
    }
    static HttpWebResponse OpenMedia(Uri u,Uri page){
        var request=(HttpWebRequest)WebRequest.Create(u);
        request.AllowAutoRedirect=false;
        request.Timeout=16000;request.ReadWriteTimeout=25000;
        request.UserAgent="Onesave/6.0.0";
        if(u.Host!=page.Host)request.Referer=page.GetLeftPart(UriPartial.Authority)+"/";
        lock(Gate){CheckStop();Pending=request;}
        var r=(HttpWebResponse)request.GetResponse();
        if(r.StatusCode!=HttpStatusCode.OK||r.ContentType.StartsWith("text/html",StringComparison.OrdinalIgnoreCase)){
            r.Dispose();throw new InvalidDataException("動画以外の応答です。");
        }
        return r;
    }
    static void Transfer(Uri u,Uri page,string file,string label){
        using(var response=OpenMedia(u,page))
        using(var stream=response.GetResponseStream())
        using(var output=new FileStream(file,FileMode.CreateNew,FileAccess.Write,FileShare.None,131072)){
            byte[] buf=new byte[131072];int read;long n=0,total=response.ContentLength;
            var timer=Stopwatch.StartNew();
            while((read=stream.Read(buf,0,buf.Length))>0){
                CheckStop();output.Write(buf,0,read);n+=read;
                if(timer.ElapsedMilliseconds>550){
                    Send(new{status=label+" "+(total>0?(100*n/total)+"%":(n/1048576)+" MB")});timer.Restart();
                }
            }
            if(n==0||(total>=0&&n!=total))throw new InvalidDataException("転送が途中で終了しました。");
        }
    }
    static int Attr(XElement e,string name){
        int n;return int.TryParse((string)e.Attribute(name),out n)?n:0;
    }
    static Uri Part(XElement e,Uri baseUri) {
        var item=e.Elements().FirstOrDefault(x=>x.Name.LocalName=="BaseURL");
        Uri part;
        if(item==null||!Uri.TryCreate(baseUri,item.Value.Trim(),out part)||part.Scheme!="https"||part.Host!=baseUri.Host||!part.IsDefaultPort||part.UserInfo!=""||!part.AbsolutePath.StartsWith(new Uri(baseUri,".").AbsolutePath,StringComparison.Ordinal)||!part.AbsolutePath.EndsWith(".mp4",StringComparison.OrdinalIgnoreCase))
            throw new InvalidDataException();
        return part;
    }
    static void Reddit(Uri url,Uri page,string temp,string file,string quality){
        XDocument doc;
        using(var r=OpenMedia(url,page))
        using(var stream=r.GetResponseStream())
        using(var xml=XmlReader.Create(stream,new XmlReaderSettings{DtdProcessing=DtdProcessing.Prohibit,XmlResolver=null,MaxCharactersInDocument=2000000}))
            doc=XDocument.Load(xml);
        if(doc.Descendants().Any(x=>new[]{"SegmentTemplate","SegmentList","ContentProtection"}.Contains(x.Name.LocalName))||doc.Descendants().Count(x=>x.Name.LocalName=="Period")!=1)throw new InvalidDataException();
        var reps=doc.Descendants().Where(x=>x.Name.LocalName=="Representation").ToList();
        Func<XElement,string> kind=e=>(string)e.Attribute("mimeType")??(string)e.Parent.Attribute("mimeType")??(string)e.Parent.Attribute("contentType")??"";
        var videos=reps.Where(e=>kind(e).StartsWith("video")).OrderByDescending(e=>Attr(e,"height")).ThenByDescending(e=>Attr(e,"bandwidth")).ToList();
        var audio=reps.Where(e=>kind(e).StartsWith("audio")).OrderByDescending(e=>Attr(e,"bandwidth")).FirstOrDefault();
        if(videos.Count==0||audio==null)throw new InvalidDataException();
        var video=videos.FirstOrDefault(e=>quality=="max"||Attr(e,"height")<=int.Parse(quality))??videos.Last();
        var v=Path.Combine(temp,"part-v.mp4");var a=Path.Combine(temp,"part-a.mp4");
        Transfer(Part(video,url),page,v,"映像");Transfer(Part(audio,url),page,a,"音声");
        string err;
        if(Run("ffmpeg",new[]{"-nostdin","-v","error","-n","-protocol_whitelist","file","-f","mov","-i",v,"-protocol_whitelist","file","-f","mov","-i",a,"-map","0:v:0","-map","1:a:0","-c","copy",file},x=>{},out err)!=0)throw new InvalidDataException(Why(err));
    }
    static string Direct(Message m,Uri page,string temp,string quality) {
        var u=Media(page,m.fallback);
        if(u==null)return null;
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        bool dash=IsReddit(u);
        var name=dash?"Reddit "+u.Segments[1].Trim('/'):Path.GetFileNameWithoutExtension(u.AbsolutePath);
        name=Regex.Replace(name,@"[^\p{L}\p{N}_. -]","_").Trim(' ','.');
        if(name.Length>58)name=name.Substring(0,58);
        var ext=Path.GetExtension(u.AbsolutePath).ToLowerInvariant();
        if(!new[]{".mp4",".webm",".mov",".m4v",".mkv"}.Contains(ext))ext=".mp4";
        var path=Path.Combine(temp,"Video "+name+ext);
        Send(new{status="直接ダウンロード中…"});
        try {
            if(dash)Reddit(u,page,temp,path,quality);
            else {
                Transfer(u,page,path,"保存中");
                using(var f=File.OpenRead(path)){
                    byte[] head=new byte[12];
                    if(f.Read(head,0,12)!=12||!(System.Text.Encoding.ASCII.GetString(head,4,4)=="ftyp"||(head[0]==26&&head[1]==69&&head[2]==223&&head[3]==163)))throw new InvalidDataException();
                }
            }
            Inspect(path);
            return path;
        }catch(WebException e){if(e.Response!=null)e.Response.Dispose();}
        catch(InvalidDataException){}
        catch(IOException e){if((e.HResult&65535)==112)throw;}
        catch(XmlException){}
        if(File.Exists(path))File.Delete(path);
        return null;
    }
}
