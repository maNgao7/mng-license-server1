param([string]$GameRoot)
$ErrorActionPreference='Stop'
# Compile only current layout + value-only V3; GameRoot is kept for old callers.
$sourceRoot=Split-Path $PSScriptRoot -Parent
$layout=Get-Content -Raw -LiteralPath (Join-Path $sourceRoot 'AntMountainLayout.cs')
$bounds=Get-Content -Raw -LiteralPath (Join-Path $sourceRoot 'AntGardenBounds.cs')
function Read-Constant([string]$name) {
 $m=[regex]::Match($bounds,"\b$name\s*=\s*(-?[\d.]+)f")
 if(!$m.Success){throw "Missing grass constant: $name"}
 return [double]::Parse($m.Groups[1].Value,[Globalization.CultureInfo]::InvariantCulture)
}
$grassHalf=(Read-Constant 'OriginalHalf')-(Read-Constant 'Inset')
$grassZ=Read-Constant 'CenterZ'
$stub=@'
namespace TikMnG.Ant {
 public struct V3 {
  public float X,Y,Z;
  public V3(float x,float y,float z){X=x;Y=y;Z=z;}
 }
}
'@
$checks=@'
using System;
using System.Collections.Generic;
using TikMnG.Ant;
public static class MountainGeometryCheck {
 static void Require(bool ok,string message){if(!ok)throw new Exception(message);}
 static long Key(int x,int y,int z){return ((long)(x+1024)<<42)|((long)(y+1024)<<21)|(uint)(z+1024);}
 // Spatial BFS: the whole body and its upper sections must each stay joined.
 static void Connected(V3[] p,float floor){
  const float reach=.95f;
  var cells=new Dictionary<long,List<int>>();int first=-1,total=0;
  for(int i=0;i<p.Length;i++)if(p[i].Y>=floor){
   int x=(int)Math.Floor(p[i].X/reach),y=(int)Math.Floor(p[i].Y/reach),z=(int)Math.Floor(p[i].Z/reach);
   long key=Key(x,y,z);List<int> cell;
   if(!cells.TryGetValue(key,out cell)){cell=new List<int>();cells.Add(key,cell);}
   cell.Add(i);first=i;total++;
  }
  if(total==0)return;
  var seen=new bool[p.Length];var queue=new Queue<int>();queue.Enqueue(first);seen[first]=true;int visited=0;
  while(queue.Count>0){int i=queue.Dequeue();visited++;
   int x=(int)Math.Floor(p[i].X/reach),y=(int)Math.Floor(p[i].Y/reach),z=(int)Math.Floor(p[i].Z/reach);
   for(int a=-1;a<=1;a++)for(int b=-1;b<=1;b++)for(int c=-1;c<=1;c++){
    List<int> cell;if(!cells.TryGetValue(Key(x+a,y+b,z+c),out cell))continue;
    foreach(int j in cell){if(seen[j])continue;
     float dx=p[i].X-p[j].X,dy=p[i].Y-p[j].Y,dz=p[i].Z-p[j].Z;
     if(dx*dx+dy*dy+dz*dz<=reach*reach){seen[j]=true;queue.Enqueue(j);}
    }
   }
  }
  Require(visited==total,"Disconnected body/peak above "+floor+": "+visited+"/"+total);
 }
 static float SectionWidth(V3[] p,float floor){
  float x0=float.MaxValue,x1=float.MinValue,z0=float.MaxValue,z1=float.MinValue;
  foreach(var v in p)if(v.Y>=floor){x0=Math.Min(x0,v.X);x1=Math.Max(x1,v.X);z0=Math.Min(z0,v.Z);z1=Math.Max(z1,v.Z);}
  return x1<x0?0:Math.Min(x1-x0,z1-z0);
 }
 public static string Run(int amount,double half,double grassZ){
  var piles=AntMountainLayout.Build(amount);
  Require(AntMountainLayout.Count==1&&piles.Length==1&&piles[0].Length==amount,"Wrong mountain/model count");
  var p=piles[0];var center=AntMountainLayout.Center(0);float height=0,bottom=0,upper=0,maxRadius=0;
  var volumeCells=new HashSet<long>();
  Require(center.X==0&&center.Z==8,"Centre must leave the south-side player start clear");
  foreach(var v in p){
   Require(!float.IsNaN(v.X)&&!float.IsNaN(v.Y)&&!float.IsNaN(v.Z)&&!float.IsInfinity(v.X)&&!float.IsInfinity(v.Y)&&!float.IsInfinity(v.Z),"Non-finite position");
   // Exact AntNativeFood placement: local Z - 3.66, native grass inset.
   double worldZ=v.Z-3.66;
   Require(Math.Abs(v.X)<=half&&Math.Abs(worldZ-grassZ)<=half&&v.Y>=0&&v.Y<44,"Outside grassy volume");
   Require(v.X*v.X+(worldZ+24.18)*(worldZ+24.18)>25,"Mountain reaches player start (0,-24.18)");
   volumeCells.Add(Key((int)Math.Floor(v.X-center.X),(int)Math.Floor(v.Y),(int)Math.Floor(v.Z-center.Z)));
   height=Math.Max(height,v.Y);
  }
  foreach(var v in p){float dx=v.X-center.X,dz=v.Z-center.Z;float r=(float)Math.Sqrt(dx*dx+dz*dz);
   maxRadius=Math.Max(maxRadius,r);
   if(v.Y<=height*.15f)bottom=Math.Max(bottom,r);
   if(v.Y>=height*.70f)upper=Math.Max(upper,r);
  }
  Connected(p,0);
  if(amount>=1000){
   // Include complete .52-high layers, including their +/- .06 jitter.
   // A cut through one layer must not manufacture disconnected rim fragments.
   Connected(p,(float)Math.Floor(height*.65f/.52f)*.52f-.061f);
   Connected(p,(float)Math.Floor(height*.85f/.52f)*.52f-.061f);
   Require(upper>bottom*.48f&&upper<bottom*.70f,"Upper dome must stay wide and gently round off");
   Require(bottom*2>height*2.8f&&bottom*2<height*3.8f,"Not a wide, low dome");
  }
  int filledCore=0;
  if(amount>=36678){
   Require(SectionWidth(p,height*.70f)>bottom*.85f,"Upper 30 percent is too narrow");
   Require(SectionWidth(p,height*.90f)>bottom*.45f,"Needle-like crown");
   float size=(float)Math.Pow(amount/49000.0,1.0/3.0);
   Require(height>=12*size&&height<=15&&bottom>=22*size&&maxRadius<=24,"Outside requested dome radius/height");
   // Every unit voxel wholly inside a conservative inner dome must contain
   // models: a connected hollow shell or five joined skins must not pass.
   for(int y=0;y<height*.75f;y++){
    float r=bottom*.70f*(float)Math.Sqrt(1-(y+1)/height);int k=(int)Math.Ceiling(r);
    for(int x=-k;x<k;x++)for(int z=-k;z<k;z++){
     int farX=Math.Max(Math.Abs(x),Math.Abs(x+1)),farZ=Math.Max(Math.Abs(z),Math.Abs(z+1));
     if(farX*farX+farZ*farZ>r*r)continue;
     Require(volumeCells.Contains(Key(x,y,z)),"Hollow mountain core at "+x+","+y+","+z);filledCore++;
    }
   }
   Require(filledCore>2500,"Insufficient solid dome volume");
  }
  return "PASS "+amount+" models; connected/filled dome; height="+height.ToString("F2")+" radius="+maxRadius.ToString("F2")+" upper30 width="+SectionWidth(p,height*.70f).ToString("F2")+" core voxels="+filledCore;
 }
 public static void InvalidCounts(){
  foreach(int n in new int[]{-1,50001,int.MaxValue}){
   bool rejected=false;try{AntMountainLayout.Build(n);}catch(ArgumentOutOfRangeException){rejected=true;}
   Require(rejected,"Invalid model count accepted: "+n);
  }
 }
}
'@
$code="using System;`nusing System.Collections.Generic;`nusing TikMnG.Ant;`n"+$stub+"`n"+
 [regex]::Replace($layout,'(?m)^using [^\r\n]+;\r?\n','')+"`n"+
 [regex]::Replace($checks,'(?m)^using [^\r\n]+;\r?\n','')
Add-Type -TypeDefinition $code -Language CSharp
foreach($amount in @(0,1,2,17,1000,36678,49000,50000)){
 [MountainGeometryCheck]::Run($amount,$grassHalf,$grassZ)
}
[MountainGeometryCheck]::InvalidCounts()
