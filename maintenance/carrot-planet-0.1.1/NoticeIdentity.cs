using System;
using System.Text;
using System.Text.RegularExpressions;

namespace TikMnG.Carrot {
 public static class NoticeIdentity {
  static readonly Regex Handle=new Regex(@"\A[A-Za-z0-9._]{1,40}\z");

  public static string DisplayName(string nickname,string handle){
   handle=(handle??"").Trim().TrimStart('@');
   string fallback=Handle.IsMatch(handle)?"@"+handle:"";
   string normalized;
   try{normalized=(nickname??"").Normalize(NormalizationForm.FormKC).Trim();}
   catch(ArgumentException){return fallback;}
   var name=new StringBuilder();
   bool unsupported=false,letterOrDigit=false;
   foreach(var c in normalized){
    if(char.IsWhiteSpace(c)){if(name.Length>0&&name[name.Length-1]!=' ')name.Append(' ');}
    else if(c=='<')name.Append('‹');
    else if(c=='>')name.Append('›');
    else if((c>='!'&&c<='~')||(c>='À'&&c<='ž')){
     name.Append(c);
     letterOrDigit|=char.IsLetterOrDigit(c);
    }else unsupported=true;
    if(name.Length>=72)break;
   }
   if(!letterOrDigit||(unsupported&&fallback.Length>0))return fallback;
   return name.ToString().Trim();
  }
 }
}
