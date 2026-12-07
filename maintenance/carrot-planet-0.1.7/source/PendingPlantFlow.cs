using System;
using System.Globalization;
namespace TikMnG.Carrot {
 // Presentation only. Accepted work remains in the checkpoint's existing queues.
 public sealed class PendingPlantFlow {
  long amount;double entered;
  public long Amount {get{return amount;}}
  public bool Visible {get{return amount>0;}}
  public string Text {get{return amount.ToString("N0",CultureInfo.GetCultureInfo("tr-TR"));}}
  public void Update(long value,double seconds){value=Math.Max(0,value);if(value>amount)entered=seconds;amount=value;}
  public float Offset(double seconds){double t=Math.Max(0,Math.Min(1,(seconds-entered)/.32));return (float)(-18*(1-t)*(1-t));}
 }
}
