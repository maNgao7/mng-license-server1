using System;
namespace TikMnG.Ant {
 // Unity reports physical KeyDown and a separate translated character. Only
 // the translated character inserts text; key codes own editing commands.
 public static class AntTextInput {
  public static string Edit(string text,int key,char character,bool control,string clipboard,int max,bool numeric,ref int caret,ref bool selected,out bool finished){
   text=text??"";caret=Math.Max(0,Math.Min(caret,text.Length));finished=false;
   if(control&&key==97){selected=true;return text;}
   if(control&&key==118)return Insert(text,clipboard,max,numeric,ref caret,ref selected);
   if(key==8||key==127){if(selected){text="";caret=0;}else if(key==8&&caret>0){text=text.Remove(caret-1,1);caret--;}else if(key==127&&caret<text.Length)text=text.Remove(caret,1);selected=false;return text;}
   if(key==276||key==275||key==278||key==279){caret=key==278?0:key==279?text.Length:key==276?(selected?0:Math.Max(0,caret-1)):(selected?text.Length:Math.Min(text.Length,caret+1));selected=false;return text;}
   if(key==13||key==271||key==27||key==9){finished=true;selected=false;return text;}
   if(control||character=='\0'||char.IsControl(character))return text;
   return Insert(text,character.ToString(),max,numeric,ref caret,ref selected);
  }
  static string Insert(string text,string insert,int max,bool numeric,ref int caret,ref bool selected){
   insert=insert??"";string clean="";foreach(char c in insert)if(!char.IsControl(c)){if(numeric&&(c<'0'||c>'9')&&c!='.')return text;clean+=c;}
   if(clean.Length==0)return text;int start=selected?0:caret;string tail=selected?"":text.Substring(start);int room=Math.Max(0,max-start-tail.Length);if(clean.Length>room)clean=clean.Substring(0,room);if(clean.Length==0)return text;
   selected=false;caret=start+clean.Length;return text.Substring(0,start)+clean+tail;
  }
 }
}
