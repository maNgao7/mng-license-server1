using System;
using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
using A=TikMnG.Ant.NativeRuntime.Arg;

namespace TikMnG.Ant {
 public static class AntAbilities {
  public const int PreferredSlot=1; // Native zero-based slot: the second tool.
  // Cpp2IL: hotbar 0/1/2 = Carry/Vacuum/Tube. GameUnlock 1..4 only
  // opens colony tabs/workers. These slots use AntAbility Storage/Conveyor.
  const int Storage=32, Conveyor=256, Required=Storage|Conveyor;
  // Finite headroom for the million-fruit goal, without extreme native sizes.
  const float WeightCapacity=1e12f;
  static IntPtr current,carry,storage,hotbar;
  static bool installed;
  static int errors;static IntPtr optionArea;static float hintCheck;
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate byte SlotFn(IntPtr self,int slot,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate int IntFn(IntPtr self,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
  delegate float FloatFn(IntPtr self,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate byte PickupFn(IntPtr self,IntPtr item,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate int CollectFn(IntPtr self,IntPtr item,IntPtr method);
  [UnmanagedFunctionPointer(CallingConvention.Cdecl)]delegate byte SwallowFn(IntPtr self,IntPtr item,float time,float height,byte vacuum,IntPtr method);
  static SlotFn openHook,openOriginal;

  static IntPtr Class(string area,string name){return N.Class("Assembly-CSharp.dll","SfANT.Gameplay."+area,name);}
  static IntPtr Pointer(IntPtr type,string method,params string[] args){return Marshal.ReadIntPtr(N.Exact(type,method,args));}
  static void Error(Exception e){if(errors++<8)N.Log("Ant abilities: "+e.Message);}

  // Parent calls once after NativeRuntime/Dobby initialization, before play.
  public static void Install(){
   if(installed)return;
   var carryType=Class("Player","AntCarry");
   var storageType=Class("Evolutions","AntStorage");
   var hotbarType=Class("Player","AntHotbar");
   // Resolve every signature before mutating native code. Enums are int32;
   // IL2CPP bool return is one byte; all instance hooks end in MethodInfo*.
   var open=Pointer(hotbarType,"IsOpen","SfANT.Gameplay.Player.HotbarSlot");
   var belly=Pointer(carryType,"get_BellyCapacity");
   var weight=Pointer(carryType,"get_Capacity");
   var capacity=Pointer(storageType,"get_Capacity");
   var swallowWeight=Pointer(storageType,"get_MaxSwallowWeight");
   openHook=delegate(IntPtr self,int slot,IntPtr method){
    if(self==hotbar&&current!=IntPtr.Zero)return (byte)(slot==0||slot==1?1:0);
    return openOriginal(self,slot,method);
   };
   IntPtr original;
   Doorstop.Entrypoint.Hook(open,openHook,out original);
   openOriginal=(SlotFn)Marshal.GetDelegateForFunctionPointer(original,typeof(SlotFn));
   HookInt(belly,delegate(IntPtr self){return self==carry&&current!=IntPtr.Zero;});
   HookFloat(weight,delegate(IntPtr self){return self==carry&&current!=IntPtr.Zero;});
   HookInt(capacity,delegate(IntPtr self){return self==storage&&current!=IntPtr.Zero;});
   HookFloat(swallowWeight,delegate(IntPtr self){return self==storage&&current!=IntPtr.Zero;});
   HookCollectionSpeed(Pointer(carryType,"get_PickupHoldTime"),delegate(IntPtr self){return self==carry&&current!=IntPtr.Zero;});
   HookCollectionSpeed(Pointer(storageType,"get_PullInterval"),delegate(IntPtr self){return self==storage&&current!=IntPtr.Zero;});
   PickupFn oldPickup=null;PickupFn pickup=delegate(IntPtr self,IntPtr item,IntPtr method){if(self!=carry||current==IntPtr.Zero)return oldPickup(self,item,method);try{return (byte)(AntNativeFood.EatItem(item)?1:0);}catch(Exception e){Error(e);return 0;}};
   Doorstop.Entrypoint.Hook(Pointer(carryType,"Pickup","SfANT.Gameplay.Food.FoodItem"),pickup,out original);oldPickup=(PickupFn)Marshal.GetDelegateForFunctionPointer(original,typeof(PickupFn));
   CollectFn oldCollect=null;CollectFn collect=delegate(IntPtr self,IntPtr item,IntPtr method){if(self!=carry||current==IntPtr.Zero)return oldCollect(self,item,method);try{return AntNativeFood.EatItem(item)?1:0;}catch(Exception e){Error(e);return 0;}};
   Doorstop.Entrypoint.Hook(Pointer(carryType,"CollectWith","SfANT.Gameplay.Food.FoodItem"),collect,out original);oldCollect=(CollectFn)Marshal.GetDelegateForFunctionPointer(original,typeof(CollectFn));
   SwallowFn oldSwallow=null;SwallowFn swallow=delegate(IntPtr self,IntPtr item,float time,float height,byte vacuum,IntPtr method){if(self!=storage||current==IntPtr.Zero)return oldSwallow(self,item,time,height,vacuum,method);try{return (byte)(AntNativeFood.EatItem(item,AntGame.VacuumSelected)?1:0);}catch(Exception e){Error(e);return 0;}};
   Doorstop.Entrypoint.Hook(Pointer(storageType,"Swallow","SfANT.Gameplay.Food.FoodItem","System.Single","System.Single","System.Boolean"),swallow,out original);oldSwallow=(SwallowFn)Marshal.GetDelegateForFunctionPointer(original,typeof(SwallowFn));
   installed=true;
   N.Log("ANT_ABILITIES_HOOKS_READY: Carry/Vacuum only; owned collection feeds shared digestion ledger");
  }
  static void HookInt(IntPtr address,Predicate<IntPtr> owned){
   IntFn original=null;
   IntFn hook=delegate(IntPtr self,IntPtr method){return owned(self)?AntDigestion.Capacity:original(self,method);};
   IntPtr trampoline;Doorstop.Entrypoint.Hook(address,hook,out trampoline);
   original=(IntFn)Marshal.GetDelegateForFunctionPointer(trampoline,typeof(IntFn));
   // Entrypoint.Hook roots the hook, its closure, and therefore the trampoline.
  }
  static void HookFloat(IntPtr address,Predicate<IntPtr> owned){
   FloatFn original=null;
   FloatFn hook=delegate(IntPtr self,IntPtr method){return owned(self)?WeightCapacity:original(self,method);};
   IntPtr trampoline;Doorstop.Entrypoint.Hook(address,hook,out trampoline);
   original=(FloatFn)Marshal.GetDelegateForFunctionPointer(trampoline,typeof(FloatFn));
  }
  static void HookCollectionSpeed(IntPtr address,Predicate<IntPtr> owned){
   FloatFn original=null;FloatFn hook=delegate(IntPtr self,IntPtr method){float value=original(self,method);return owned(self)?Math.Max(.01f,value/1.8f):value;};
   IntPtr trampoline;Doorstop.Entrypoint.Hook(address,hook,out trampoline);original=(FloatFn)Marshal.GetDelegateForFunctionPointer(trampoline,typeof(FloatFn));
  }
  static IntPtr Component(IntPtr player,IntPtr type){
   return N.Invoke(N.Exact(U.Core("GameObject"),"GetComponent","System.Type"),U.GameObject(player),A.Ref(N.TypeObject(type)));
  }
  // Parent calls on the main thread once the real AntController is awake.
  public static void Apply(IntPtr player){
   if(player==IntPtr.Zero)return;
   if(current!=player){current=player;carry=storage=hotbar=IntPtr.Zero;}
   if(carry==IntPtr.Zero)carry=Component(player,Class("Player","AntCarry"));
   if(storage==IntPtr.Zero){storage=Component(player,Class("Evolutions","AntStorage"));try{AntVacuumEffects.Bind(storage);}catch(Exception e){Error(e);}}
   if(hotbar==IntPtr.Zero)hotbar=Component(player,Class("Player","AntHotbar"));
   var abilities=N.Call(player,"get_Abilities");
   if(abilities==IntPtr.Zero)return;
   int unlocked=N.Int(N.Call(abilities,"get_Unlocked"));
   // Add only the missing slot abilities through the event-producing API.
   // Do not UnlockAll: AutoMerge would turn swallowed food into leaf sacks.
   foreach(int ability in new[]{Storage,Conveyor})
    if((unlocked&ability)==0)N.Call(player,"UnlockAbility",A.I(ability));
   SelectVacuum();
   try{var hud=U.Find(Class("UI","CarryHudUI"));if(hud!=IntPtr.Zero){var row=N.RefField(hud,"rowArea");if(row!=IntPtr.Zero){var t=U.Transform(row);var parent=N.Call(t,"get_parent");var go=parent==IntPtr.Zero?U.GameObject(row):U.GameObject(parent);N.Log("ANT_HIDE_CARRY_BACKGROUND: "+N.ReadText(N.Call(go,"get_name")));U.Active(go,false);}}}catch(Exception e){Error(e);}
   try{var ui=U.Find(Class("UI","HotbarUI"));if(ui!=IntPtr.Zero){var slots=N.RefField(ui,"slots");if(slots!=IntPtr.Zero&&N.Int(N.Call(slots,"get_Count"))>2){var tube=N.Call(slots,"get_Item",A.I(2));if(tube!=IntPtr.Zero)U.Active(U.GameObject(tube),false);}}}catch(Exception e){Error(e);}
   try{var ui=U.Find(Class("UI","AntCrosshairUI"));if(ui!=IntPtr.Zero){U.Enable(ui,false);foreach(string field in new[]{"dot","ringFill","ringBackground"}){var graphic=N.RefField(ui,field);if(graphic!=IntPtr.Zero)U.Active(U.GameObject(graphic),false);}foreach(string field in new[]{"antCrosshair","noneCrosshair"}){var go=N.RefField(ui,field);if(go!=IntPtr.Zero)U.Active(go,false);}}var prompt=U.Find(Class("UI","CrosshairPromptUI"));if(prompt!=IntPtr.Zero){U.Enable(prompt,false);var card=N.RefField(prompt,"card");if(card!=IntPtr.Zero)U.Active(card,false);}}catch(Exception e){Error(e);}
   try{var region=U.Find(Class("UI","RegionHudUI"));if(region!=IntPtr.Zero){U.Enable(region,false);var text=N.RefField(region,"regionText");if(text!=IntPtr.Zero){var parent=N.Call(U.Transform(text),"get_parent");if(parent!=IntPtr.Zero){var go=U.GameObject(parent);N.Log("ANT_HIDE_REGION_BACKGROUND: "+N.ReadText(N.Call(go,"get_name")));U.Active(go,false);}}foreach(string field in new[]{"bannerGroup","regionText","progressText","progressBar","levelMarker","levelMarkerLabel"}){var component=N.RefField(region,field);if(component!=IntPtr.Zero)U.Active(U.GameObject(component),false);}}}catch(Exception e){Error(e);}
   try{var hint=U.Find(Class("UI","InputHintUI"));if(hint!=IntPtr.Zero){var row=N.RefField(hint,"optionArea");if(row!=IntPtr.Zero)U.Active(U.GameObject(row),false);}}catch(Exception e){Error(e);} try{var evolution=U.Find(Class("UI","EvolutionHudUI"));if(evolution!=IntPtr.Zero){U.Enable(evolution,false);var go=N.RefField(evolution,"flightRoot");if(go!=IntPtr.Zero)U.Active(go,false);}}catch(Exception e){Error(e);}
  }
  public static void Tick(IntPtr player){
   if(player==IntPtr.Zero)return;
   try{
    var abilities=N.Call(player,"get_Abilities");
    if(U.Time>=hintCheck){hintCheck=U.Time+.5f;var hint=U.Find(Class("UI","InputHintUI"));if(hint!=IntPtr.Zero){optionArea=N.RefField(hint,"optionArea");if(optionArea!=IntPtr.Zero)U.Active(U.GameObject(optionArea),false);}} if(current!=player||carry==IntPtr.Zero||storage==IntPtr.Zero||hotbar==IntPtr.Zero||
       abilities!=IntPtr.Zero&&(N.Int(N.Call(abilities,"get_Unlocked"))&Required)!=Required)Apply(player);
    SelectVacuum();
   }catch(Exception e){Error(e);}
  }
  static void SelectVacuum(){if(hotbar!=IntPtr.Zero&&N.Int(N.Call(hotbar,"get_Current"))!=PreferredSlot)N.Call(hotbar,"Select",A.I(PreferredSlot));}
  // Native leaf sacks and nest delivery are bypassed only for the owned ant.
  // AntNativeFood remains the sole native-food receipt owner.
 }
}
