using System;
using System.IO;
using System.Text;
using System.Drawing;
using System.Windows.Forms;
using Microsoft.Win32;
class Destination {
    static readonly string Config=Path.Combine(Path.GetDirectoryName(typeof(Destination).Assembly.Location),"destination.txt");
    static string Default {get{return Environment.ExpandEnvironmentVariables((string)Registry.GetValue(
        @"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders",
        "{374DE290-123F-4565-9164-39C4925E467B}",Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),"Downloads")));}}
    public static string Current(){return File.Exists(Config)?File.ReadAllText(Config,Encoding.UTF8).Trim():Default;}
    public static string Validate(string raw){
        string value=Environment.ExpandEnvironmentVariables(raw.Trim().Trim('"')).Replace('/','\\');
        if(!System.Text.RegularExpressions.Regex.IsMatch(value,@"^[A-Za-z]:\\"))throw new IOException(@"C:\ または D:\ などで始まるフォルダーを指定してください。");
        string path=Path.GetFullPath(value);
        if(!Directory.Exists(path))throw new IOException("保存先が見つかりません。ドライブの接続を確認するか、保存先を変更してください。");
        return path;
    }
    public static string Store(string input){
        string path=Validate(input);
        using(var tmp=new FileStream(Path.Combine(path,".vs-"+Guid.NewGuid().ToString("N")),FileMode.CreateNew,FileAccess.Write,FileShare.None,4096,FileOptions.DeleteOnClose)){tmp.WriteByte(0);}
        var next=Config+"."+Guid.NewGuid().ToString("N");
        try{
            File.WriteAllText(next,path,new UTF8Encoding(false));
            if(File.Exists(Config))File.Replace(next,Config,null);else File.Move(next,Config);
        }finally{if(File.Exists(next))File.Delete(next);}
        return path;
    }
    public static string Choose(){
        Application.EnableVisualStyles();
        using(var dialog=new LocationDialog(Current(),Default)){
            dialog.ShowDialog();
            return Current();
        }
    }
}

class LocationDialog : Form {
    static Color Gray(int c){return Color.FromArgb(c,c,c);}
    static System.Drawing.Drawing2D.GraphicsPath Round(RectangleF bounds,float radius){
        var p=new System.Drawing.Drawing2D.GraphicsPath();
        float d=radius*2;
        p.AddArc(bounds.X,bounds.Y,d,d,180,90);
        p.AddArc(bounds.Right-d,bounds.Y,d,d,270,90);
        p.AddArc(bounds.Right-d,bounds.Bottom-d,d,d,0,90);
        p.AddArc(bounds.X,bounds.Bottom-d,d,d,90,90);
        p.CloseFigure();
        return p;
    }
    class Choice : Button {
        public bool Primary, Ghost;
        bool hover;
        public Choice(){
            FlatStyle=FlatStyle.Flat;
            FlatAppearance.BorderSize=0;
            Cursor=Cursors.Hand;
            UseVisualStyleBackColor=false;
            DoubleBuffered=true;
        }
        protected override void OnMouseEnter(EventArgs e){base.OnMouseEnter(e);hover=true;Invalidate();}
        protected override void OnMouseLeave(EventArgs e){base.OnMouseLeave(e);hover=false;Invalidate();}
        protected override void OnPaint(PaintEventArgs e){
            Graphics g=e.Graphics;
            g.Clear(Parent.BackColor);
            g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
            using(var path=Round(new RectangleF(1,1,Width-2,Height-2),Height*.20f))
            using(var fill=new SolidBrush(Primary?Gray(hover?212:240):Gray(hover?56:Ghost?28:40)))
            using(var edge=new Pen(Gray(180),1)){
                g.FillPath(fill,path);if(Focused&&ShowFocusCues)g.DrawPath(edge,path);
            }
            TextRenderer.DrawText(g,Text,Font,ClientRectangle,Primary?Gray(24):Gray(Ghost?197:239),TextFormatFlags.VerticalCenter|TextFormatFlags.HorizontalCenter|TextFormatFlags.NoPadding|TextFormatFlags.SingleLine);
        }
    }
    readonly TextBox pathBox;
    readonly Label info;
    readonly string fallback;
    Point grab;
    bool moving;
    public LocationDialog(string current,string defaults){
        SuspendLayout();
        fallback=defaults;
        AutoScaleDimensions=new SizeF(96,96);
        AutoScaleMode=AutoScaleMode.Dpi;
        Text="Onesave  |  保存先を変更";
        ClientSize=new Size(532,224);
        Font=new Font("Yu Gothic UI",10f);
        BackColor=Gray(28);ForeColor=Gray(244);
        FormBorderStyle=FormBorderStyle.None;
        StartPosition=FormStartPosition.CenterScreen;TopMost=true;DoubleBuffered=true;
        pathBox=new TextBox{Name="path",AccessibleName="保存先フォルダー",Text=current,BackColor=Gray(38),ForeColor=ForeColor,BorderStyle=BorderStyle.None,Bounds=new Rectangle(34,86,363,24),TabIndex=0};
        info=new Label{Name="info",Text="フォルダーを選択するか、パスを貼り付けてください。",ForeColor=Gray(173),Bounds=new Rectangle(21,119,490,38),Font=new Font("Yu Gothic UI",9f)};
        Controls.AddRange(new Control[]{pathBox,info});
        var browse=Add("browse","参照…",421,75,89,41,1);
        var reset=Add("reset","ダウンロードに戻す",15,168,145,38,2);reset.Ghost=true;
        var cancel=Add("cancel","キャンセル",296,168,106,38,3);
        var save=Add("save","保存",410,168,100,38,4);save.Primary=true;
        var close=Add("close","×",480,11,33,33,5);close.Ghost=true;close.Font=new Font("Segoe UI",14);close.AccessibleName="閉じる";
        cancel.DialogResult=close.DialogResult=DialogResult.Cancel;
        AcceptButton=save;CancelButton=cancel;
        reset.Click+=(s,e)=>{pathBox.Text=fallback;pathBox.Focus();pathBox.SelectAll();};
        pathBox.GotFocus+=(s,e)=>Invalidate();pathBox.LostFocus+=(s,e)=>Invalidate();
        pathBox.TextChanged+=(s,e)=>{info.Text="次回からこのフォルダーに保存します。";info.ForeColor=Gray(173);};
        browse.Click+=(s,e)=>{
            using(var dialog=new FolderBrowserDialog{Description="動画の保存先",ShowNewFolderButton=true}){
                if(Directory.Exists(pathBox.Text))dialog.SelectedPath=pathBox.Text;
                if(dialog.ShowDialog(this)==DialogResult.OK)pathBox.Text=dialog.SelectedPath;
            }
        };
        save.Click+=(s,e)=>{
            try{Destination.Store(pathBox.Text);DialogResult=DialogResult.OK;}
            catch(Exception ex){info.Text=ex.Message;info.ForeColor=Color.FromArgb(255,174,167);pathBox.Focus();}
        };
        MouseDown+=(s,e)=>{if(e.Button==MouseButtons.Left&&e.Y<Height/4){grab=e.Location;Capture=moving=true;}};
        MouseMove+=(s,e)=>{if(moving)Location=new Point(Left+e.X-grab.X,Top+e.Y-grab.Y);};
        MouseUp+=(s,e)=>{Capture=moving=false;};
        MouseCaptureChanged+=(s,e)=>moving=false;
        Shown+=(s,e)=>{pathBox.Focus();pathBox.SelectAll();};
        ResumeLayout(true);
    }
    Choice Add(string id,string text,int x,int y,int w,int h,int tab){
        var button=new Choice{Name=id,Text=text,Bounds=new Rectangle(x,y,w,h),TabIndex=tab};
        Controls.Add(button);return button;
    }
    protected override void OnSizeChanged(EventArgs e){
        base.OnSizeChanged(e);
        if(Width>30&&Height>30)using(var p=Round(new RectangleF(0,0,Width,Height),Width*.024f))Region=new Region(p);
    }
    protected override void OnPaint(PaintEventArgs e){
        base.OnPaint(e);
        Graphics g=e.Graphics;
        g.SmoothingMode=System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
        float k=ClientSize.Width/532f;
        g.ScaleTransform(k,ClientSize.Height/224f);
        using(var edge=new Pen(Gray(65)))
        using(var window=Round(new RectangleF(.5f,.5f,531,223),13))
        using(var box=Round(new RectangleF(22,76,389,39),8))
        using(var outline=new Pen(Gray(pathBox.Focused?167:77),1))
        using(var fill=new SolidBrush(Gray(38)))
        using(var icon=new Pen(Gray(237),1.65f)){
            g.DrawPath(edge,window);
            g.DrawLine(edge,22,55,510,55);
            g.FillPath(fill,box);g.DrawPath(outline,box);
            icon.LineJoin=System.Drawing.Drawing2D.LineJoin.Round;
            g.DrawPolygon(icon,new Point[]{new Point(23,21),new Point(30,21),new Point(33,24),new Point(41,24),new Point(41,35),new Point(23,35)});
            g.DrawLine(icon,23,27,41,27);
        }
        g.ResetTransform();
        using(var title=new Font("Yu Gothic UI",12.5f,FontStyle.Bold))
            TextRenderer.DrawText(g,"保存先を変更",title,new Rectangle((int)(52*k),0,(int)(340*k),ClientSize.Height/4),ForeColor,TextFormatFlags.VerticalCenter|TextFormatFlags.Left|TextFormatFlags.SingleLine);
    }
}
