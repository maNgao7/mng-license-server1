using System;
using System.Text;
using System.Windows.Forms;
namespace TikMnG.Market.Tools {
 internal static class SoundFilePicker {
  [STAThread]
  static int Main(string[] args){
   try{
    Application.EnableVisualStyles();
    int parentId;
    if(args.Length>=1&&int.TryParse(args[0],out parentId)){
     var parent=System.Diagnostics.Process.GetProcessById(parentId);
     var watcher=new System.Threading.Thread(delegate(){try{parent.WaitForExit();}catch{}Environment.Exit(1);});
     watcher.IsBackground=true;watcher.Start();
    }
    using(var host=new Form()){
     host.Text="TikMnG Ses Seçici";host.ClientSize=new System.Drawing.Size(330,64);
     host.StartPosition=FormStartPosition.CenterScreen;host.MinimizeBox=false;host.MaximizeBox=false;
     host.Controls.Add(new Label{Text=args.Length==3&&args[1]=="--gift-guide"?"Hediye görselini kaydetmek için bir konum seçin.":"Bir WAV, MP3 veya OGG ses dosyası seçin.",Dock=DockStyle.Fill,TextAlign=System.Drawing.ContentAlignment.MiddleCenter});
     host.Show();
    if(args.Length==3&&args[1]=="--gift-guide"){
     var source=System.IO.Path.GetFullPath(args[2]);var bytes=System.IO.File.ReadAllBytes(source);
     if(bytes.Length<33||bytes.Length>12000000||bytes[0]!=137||bytes[1]!=80||bytes[2]!=78||bytes[3]!=71)return 2;
     using(var save=new SaveFileDialog()){
      host.Text="TikMnG Hediye Görseli";save.Title="Korku Seansı — Hediye görselini indir";
      save.Filter="PNG görsel|*.png";save.DefaultExt="png";save.AddExtension=true;save.OverwritePrompt=true;
      save.FileName="TikMnG-Korku-Seansi-Hediye-Listesi.png";
      if(save.ShowDialog(host)!=DialogResult.OK)return 1;
      if(!String.Equals(source,System.IO.Path.GetFullPath(save.FileName),StringComparison.OrdinalIgnoreCase))System.IO.File.Copy(source,save.FileName,true);
      Console.Write(Convert.ToBase64String(Encoding.UTF8.GetBytes(save.FileName)));return 0;
     }
    }
    using(var dialog=new OpenFileDialog()){
     dialog.Title="Korku Seansı — Ses Ekle";
     dialog.Filter="Ses dosyaları (WAV, MP3, OGG)|*.wav;*.mp3;*.ogg";
     dialog.CheckFileExists=true;dialog.CheckPathExists=true;dialog.Multiselect=false;
     dialog.RestoreDirectory=true;dialog.AddExtension=false;
     // The visible STA host gives the chooser its own taskbar identity.
     if(dialog.ShowDialog(host)!=DialogResult.OK)return 1;
     Console.Write(Convert.ToBase64String(Encoding.UTF8.GetBytes(dialog.FileName)));return 0;
    }
    }
   }catch{return 2;}
  }
 }
}
