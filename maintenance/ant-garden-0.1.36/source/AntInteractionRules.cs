namespace TikMnG.Ant {
 public static class AntInteractionRules {
  public static bool CanCollect(bool ready,bool focused,bool control,bool menuOpen,bool handsBlocked,int slot,bool pickup,bool bite,bool vacuum,int free){return ready&&focused&&control&&!menuOpen&&!handsBlocked&&free>0&&((slot==0&&(pickup||bite))||(slot==1&&vacuum));}
 }
}
