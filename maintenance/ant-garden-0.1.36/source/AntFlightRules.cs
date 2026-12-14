namespace TikMnG.Ant {
 public static class AntFlightRules {
  // Opening B, receiving an action or losing focus is not a landing gesture.
  public static bool KeepHover(bool latched,bool flying,bool enabled,bool started,float prisonSeconds){return latched&&flying&&enabled&&started&&prisonSeconds<=0;}
 }
}
