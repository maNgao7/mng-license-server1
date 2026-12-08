using System;
using System.Collections.Generic;
using TikMnG.Carrot;

// Actual pure production flow; simulated wallclock, no sleeps or native UI.
internal static class ToastFlowRegression {
 static int checks;
 static void Check(bool value,string name){checks++;if(!value)throw new Exception(name);}
 static void State(ToastFlow<string> flow,string names){
  string actual="";var slots=new HashSet<int>();
  for(int i=0;i<flow.Count;i++){
   actual+=flow[i].Value;
   Check(flow[i].Slot>=0&&flow[i].Slot<5&&slots.Add(flow[i].Slot),"each active card owns one of five distinct reusable views");
  }
  Check(actual==names,"arrival order expected "+names+", got "+actual);
  Check(flow.Count<=5,"capacity is bounded");
 }
 public static void Run(){
  checks=0;
  var f=new ToastFlow<string>();
  var a=f.Add("A",10);Check(a.Until==12,"two seconds from arrival, before any rendering");
  f.Expire(11);State(f,"A");
  f.Expire(11.999999);State(f,"A");
  f.Expire(12);State(f,"");
  f.Expire(99);State(f,""); // Menus cannot restart an expired arrival.
  f.Add("A",100);f.Add("B",100.1);f.Add("C",100.2);f.Add("D",100.3);f.Add("E",100.4);State(f,"ABCDE");
  int oldest=f[0].Slot;double untouched=f[1].Until;
  var newest=f.Add("F",100.5);State(f,"BCDEF");
  Check(newest.Slot==oldest&&f[0].Until==untouched,"sixth arrival replaces oldest without extending survivors");
  f.Expire(102.1);State(f,"CDEF");
  f.Expire(102.500001);State(f,"");
  // No render/expire call during a hidden menu: Add still drops stale work.
  f.Add("A",200);f.Add("B",202.01);State(f,"B");
  Check(f[0].Until==204.01,"hidden arrival does not wait for a prior card");
  f.Expire(500);State(f,"");
  // A rapid burst replaces in place; there is no backlog to drain afterwards.
  for(int i=0;i<10000;i++){
   f.Add((i%10).ToString(),1000+i*.00001);
   Check(f.Count==Math.Min(i+1,5),"burst count remains immediate and bounded");
  }
  State(f,"56789");
  f.Expire(1002.099989);Check(f.Count==1&&f[0].Value=="9","each burst card has its own deadline");
  f.Expire(1002.1);State(f,"");
  // Expired entries and values must not be retained in the inactive array tail.
  var storage=(Array)typeof(ToastFlow<string>).GetField("active",System.Reflection.BindingFlags.Instance|System.Reflection.BindingFlags.NonPublic).GetValue(f);
  foreach(object entry in storage)Check(entry==null,"expired references are cleared");
  Console.WriteLine("CARROT_TOAST_FLOW checks={0} failures=0; deterministic wallclock/lifetime/capacity",checks);
 }
}
