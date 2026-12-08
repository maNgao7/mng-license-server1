using System;
using TikMnG.Carrot;
public static class RuntimeStartupTests {
 static void Expect(bool condition,string message){if(!condition)throw new Exception(message);}
 public static int Main(){
  int attached=0,domains=0,mainCalls=0;var p=new IntPtr(1);
  for(int phase=0;phase<3;phase++){
   int step=phase;
   try{RuntimeStartup.AttachWhenReady(()=>step==0?IntPtr.Zero:p,()=>{mainCalls++;return step==1?IntPtr.Zero:p;},()=>{domains++;return IntPtr.Zero;},d=>{attached++;return p;});throw new Exception("Premature runtime accepted");}
   catch(InvalidOperationException){}
  }
  Expect(attached==0,"No attach is allowed before every prerequisite");
  Expect(domains==1&&mainCalls==2,"Readiness checks short circuit unsafe later work");
  RuntimeStartup.AttachWhenReady(()=>p,()=>p,()=>p,d=>{Expect(d==p,"Expected domain");attached++;return p;});
  Expect(attached==1,"Exactly one attach when ready");
  try{RuntimeStartup.AttachWhenReady(()=>p,()=>p,()=>p,d=>IntPtr.Zero);throw new Exception("Null attach accepted");}
  catch(InvalidOperationException){}
  Console.WriteLine("Runtime startup readiness checks passed (5).");return 0;
 }
}
