using System;

namespace TikMnG.Carrot {
 public static class RuntimeStartup {
  public static void AttachWhenReady(Func<IntPtr> corlib,Func<IntPtr> mainThread,Func<IntPtr> domain,Func<IntPtr,IntPtr> attach) {
   // A non-null domain exists before IL2CPP has initialized its GC/thread types.
   // The native main thread is published only after those prerequisites exist.
   if(corlib()==IntPtr.Zero||mainThread()==IntPtr.Zero)
    throw new InvalidOperationException("Runtime main thread not initialized");
   var currentDomain=domain();
   if(currentDomain==IntPtr.Zero)throw new InvalidOperationException("Runtime domain not initialized");
   if(attach(currentDomain)==IntPtr.Zero)throw new InvalidOperationException("Runtime thread attach failed");
  }
 }
}
