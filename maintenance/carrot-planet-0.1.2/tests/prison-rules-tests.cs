using System;
using System.IO;
using System.Text.Json;
using TikMnG.Carrot;

class PrisonRegression {
 static int checks;
 static void Check(bool value,string message) {checks++;if(!value)throw new Exception(message);}
 static void Near(double a,double b,string message) {Check(Math.Abs(a-b)<.0001,message);}
 static void Main(string[] args) {
  var clock=new PrisonClock();
  clock.Add(100);Near(clock.Remaining,100,"100 gifts at one second must add 100 seconds");
  clock.Advance(.25);Check(clock.DisplaySeconds==100,"The first visible second must remain 100");
  clock.Add(2);Near(clock.Remaining,101.75,"New gifts extend the current cage");
  clock.Release(1);Near(clock.Remaining,100.75,"One rescue gift subtracts one second");
  clock.Release(1000);Check(!clock.Active&&clock.Remaining==0,"Rescue cannot make a negative timer");
  clock.Add(1);clock.Advance(.9);Check(clock.Active&&clock.DisplaySeconds==1,"Last fraction remains imprisoned");
  clock.Advance(.1);Check(!clock.Active,"Natural expiry frees the player");
  clock.Restore(67.5);Near(clock.Remaining,67.5,"Saved partial seconds restore");
  foreach(var origin in new[]{new[]{0f,140f,0f},new[]{140f,0f,0f},new[]{0f,0f,-140f},new[]{80f,-80f,80f}}) {
   var bounds=new PrisonBounds(origin);
   var inside=(float[])origin.Clone();var velocity=new[]{.1f,.2f,.3f};
   Check(!bounds.Limit(inside,velocity),"Inside movement stays native on each hemisphere");
   for(int axis=0;axis<3;axis++) {
    var direction=axis==0?bounds.Right:axis==1?bounds.Forward:bounds.Up;
    foreach(int sign in new[]{-1,1}) {
     var position=(float[])origin.Clone();var speed=new float[3];
     for(int i=0;i<3;i++){position[i]+=direction[i]*8*sign;speed[i]=direction[i]*20*sign;}
     Check(bounds.Limit(position,speed),"Cage blocks each wall, floor and roof");
     double distance=0,remainingSpeed=0;
     for(int i=0;i<3;i++){distance+=(position[i]-origin[i])*direction[i];remainingSpeed+=speed[i]*direction[i];}
     Near(distance,axis==2?(sign>0?PrisonBounds.MaximumHeight:PrisonBounds.MinimumHeight):PrisonBounds.HalfWidth*sign,"Boundary projects onto the actual planet surface frame");
     Near(remainingSpeed,0,"Only outward speed stops at the wall");
    }
   }
  }
  var side=new PrisonBounds(new[]{0f,140f,0f});
  var beyond=new[]{8f,140f,0f};var inward=new[]{-3f,2f,4f};side.Limit(beyond,inward);
  Check(inward[0]==-3&&inward[1]==2&&inward[2]==4,"Inward and tangential velocity remain available");
  var clip=PrisonLatch.Samples();
  double slideEnergy=0,clickEnergy=0,tailEnergy=0,peak=0;
  for(int i=0;i<clip.Length;i++){
   peak=Math.Max(peak,Math.Abs(clip[i]));
   double energy=clip[i]*clip[i];
   if(i<1200)slideEnergy+=energy;
   if(i>=1320&&i<2520)clickEnergy+=energy;
   if(i>=clip.Length-1200)tailEnergy+=energy;
  }
  Check(clip[0]==0&&clip[clip.Length-1]==0&&peak<1,"Latch fades cleanly without clipping");
  Check(slideEnergy>1&&clickEnergy>slideEnergy&&tailEnergy<clickEnergy*.001,"Bolt slide, distinct locking impact and short decay");
  string file=Path.Combine(args[0],"prison-journal.json");Directory.CreateDirectory(args[0]);
  var state=new NativeWorkState{WorldKey="prison-test",CheckpointId="test",PrisonSeconds=91.25,PrisonPosition=new[]{0f,140f,0f}};
  state.Receipts.Add("gift-once");WorkJournal.Save(file,state);
  var read=WorkJournal.Load(file);
  Check(read.Error.Length==0&&read.Receipts.Contains("gift-once"),"Prison and gift receipts persist together");
  Near(read.PrisonSeconds,91.25,"Countdown keeps fractional seconds across save/reopen");
  Check(read.PrisonPosition[1]==140,"Cage center persists");
  string old=JsonSerializer.Serialize(new NativeWorkState());
  using(var doc=JsonDocument.Parse(old)) {
   using(var stream=new MemoryStream()) {
    using(var writer=new Utf8JsonWriter(stream)) {
     writer.WriteStartObject();
     foreach(var property in doc.RootElement.EnumerateObject())
      if(property.Name!="PrisonSeconds"&&property.Name!="PrisonPosition")property.WriteTo(writer);
     writer.WriteEndObject();
    }
    File.WriteAllBytes(file,stream.ToArray());
   }
  }
  Check(WorkJournal.Load(file).Error.Length==0,"Earlier v2 journals reopen without prison properties");
  state.PrisonPosition=null;
  bool rejected=false;try{WorkJournal.Save(file,state);}catch(InvalidDataException){rejected=true;}
  Check(rejected,"Invalid prison position fails before replacing a saved journal");
  Check(WorkJournal.Load(file).Error.Length==0,"The last valid journal survives rejected prison state");
  Console.WriteLine("CARROT_PRISON checks="+checks+" failures=0");
 }
}
