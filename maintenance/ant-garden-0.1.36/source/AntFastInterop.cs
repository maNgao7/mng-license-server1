using System;using System.Runtime.InteropServices;
using N=TikMnG.Ant.NativeRuntime;
namespace TikMnG.Ant {
 // Same runtime_invoke ABI as NativeRuntime.Arg; invocation-local stack data
 // prevents argument allocations and remains safe through nested callbacks.
 public static unsafe class AntFastInterop {
  [StructLayout(LayoutKind.Sequential)]public struct Rotation {public float X,Y,Z,W;}
  static bool ready;static IntPtr alive,frame,position,rotation,lossyScale,setPosition,setLocalPosition,setScale,setRotation,setActive,setParent,setMesh,setMaterials,project;
  static void Init(){if(ready)return;var t=U.Core("Transform");
   alive=N.Exact(U.Core("Object"),"op_Implicit","UnityEngine.Object");frame=N.Exact(U.Core("Time"),"get_frameCount");
   position=N.Exact(t,"get_position");rotation=N.Exact(t,"get_rotation");lossyScale=N.Exact(t,"get_lossyScale");
   setPosition=N.Exact(t,"set_position","UnityEngine.Vector3");setLocalPosition=N.Exact(t,"set_localPosition","UnityEngine.Vector3");setScale=N.Exact(t,"set_localScale","UnityEngine.Vector3");setRotation=N.Exact(t,"set_localRotation","UnityEngine.Quaternion");
   setActive=N.Exact(U.Core("GameObject"),"SetActive","System.Boolean");setParent=N.Exact(t,"SetParent","UnityEngine.Transform","System.Boolean");
   setMesh=N.Exact(U.Core("MeshFilter"),"set_sharedMesh","UnityEngine.Mesh");setMaterials=N.Exact(U.Core("MeshRenderer"),"set_sharedMaterials","UnityEngine.Material[]");
   project=N.Exact(U.Core("Camera"),"WorldToScreenPoint","UnityEngine.Vector3");ready=true;
  }
  public static IntPtr Zero(IntPtr method,IntPtr self){return N.InvokeBorrowed(method,self,IntPtr.Zero);}
  public static IntPtr Reference(IntPtr method,IntPtr self,IntPtr value){return N.InvokeBorrowed(method,self,(IntPtr)(&value));}
  public static IntPtr Integer(IntPtr method,IntPtr self,int value){IntPtr arg=(IntPtr)(&value);return N.InvokeBorrowed(method,self,(IntPtr)(&arg));}
  static IntPtr Vector(IntPtr method,IntPtr self,V3 value){IntPtr arg=(IntPtr)(&value);return N.InvokeBorrowed(method,self,(IntPtr)(&arg));}
  static V3 ReadVector(IntPtr boxed){if(boxed==IntPtr.Zero)throw new InvalidOperationException("Native vector missing");return *(V3*)N.Unbox(boxed);}
  public static bool Alive(IntPtr value){if(value==IntPtr.Zero)return false;Init();return N.Bool(Reference(alive,IntPtr.Zero,value));}
  public static int Frame {get{Init();return N.Int(Zero(frame,IntPtr.Zero));}}
  public static V3 Position(IntPtr self){Init();return ReadVector(Zero(position,self));}
  public static V3 LossyScale(IntPtr self){Init();return ReadVector(Zero(lossyScale,self));}
  public static Rotation GetRotation(IntPtr self){Init();var boxed=Zero(rotation,self);if(boxed==IntPtr.Zero)throw new InvalidOperationException("Native rotation missing");return *(Rotation*)N.Unbox(boxed);}
  public static void Position(IntPtr self,V3 value){Init();Vector(setPosition,self,value);}
  public static void LocalPosition(IntPtr self,V3 value){Init();Vector(setLocalPosition,self,value);}
  public static void Scale(IntPtr self,V3 value){Init();Vector(setScale,self,value);}
  public static void LocalRotation(IntPtr self,Rotation value){Init();IntPtr arg=(IntPtr)(&value);N.InvokeBorrowed(setRotation,self,(IntPtr)(&arg));}
  public static void Active(IntPtr self,bool value){Init();byte flag=value?(byte)1:(byte)0;IntPtr arg=(IntPtr)(&flag);N.InvokeBorrowed(setActive,self,(IntPtr)(&arg));}
  public static void Parent(IntPtr self,IntPtr parent){Init();byte flag=0;IntPtr* args=stackalloc IntPtr[2];args[0]=parent;args[1]=(IntPtr)(&flag);N.InvokeBorrowed(setParent,self,(IntPtr)args);}
  public static void Mesh(IntPtr self,IntPtr value){Init();Reference(setMesh,self,value);}
  public static void Materials(IntPtr self,IntPtr value){Init();Reference(setMaterials,self,value);}
  public static V3 Project(IntPtr camera,V3 value){Init();return ReadVector(Vector(project,camera,value));}
 }
}
