using System;
using System.IO;
using System.Text;
namespace TikMnG.Carrot {
 public static class SelectedFartSound {
  public const int Rate=24000;
  public static float[] Read(byte[] wav){
   if(wav==null||wav.Length<44||wav.Length>512000)throw new InvalidDataException("Selected fart WAV size is invalid.");
   using(var r=new BinaryReader(new MemoryStream(wav),Encoding.ASCII)){
    if(new string(r.ReadChars(4))!="RIFF")throw new InvalidDataException("WAV RIFF missing.");
    r.ReadUInt32();if(new string(r.ReadChars(4))!="WAVE")throw new InvalidDataException("WAV format missing.");
    bool format=false;byte[] data=null;
    while(r.BaseStream.Position+8<=r.BaseStream.Length){
     string id=new string(r.ReadChars(4));uint size=r.ReadUInt32();long end=r.BaseStream.Position+size;
     if(end>r.BaseStream.Length)throw new InvalidDataException("Truncated WAV chunk.");
     if(id=="fmt "){
      if(size<16||r.ReadUInt16()!=1||r.ReadUInt16()!=1||r.ReadInt32()!=Rate)throw new InvalidDataException("WAV must be mono PCM at 24 kHz.");
      if(r.ReadInt32()!=Rate*2||r.ReadUInt16()!=2||r.ReadUInt16()!=16)throw new InvalidDataException("WAV must be 16-bit PCM.");
      format=true;
     }else if(id=="data")data=r.ReadBytes((int)size);
     r.BaseStream.Position=Math.Min(r.BaseStream.Length,end+(size%2));
    }
    if(!format||data==null||data.Length<Rate/5||data.Length%2!=0)throw new InvalidDataException("Selected fart audio is empty.");
    var samples=new float[data.Length/2];
    for(int i=0;i<samples.Length;i++)samples[i]=BitConverter.ToInt16(data,i*2)/32768f;
    return samples;
   }
  }
 }
}
