extends Control

const MILK:=Color("fffbed")
const DARK:=Color(.018,.045,.057,.87)
const AMBER:=Color("ffcb69")
const MINT:=Color("9bffda")
const MAGNIFICATION:=3.0
var scoped:=false
var kind:=-1
var recoil:=0.0
var hit_time:=0.0
var lethal:=false
var pace:=0.0
var remaining:=30
var reload_progress:=0.0
var cooldown:=0.0
var free_color:=MILK

func _ready()->void:
 mouse_filter=MOUSE_FILTER_IGNORE
 set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

func hit(finish:bool)->void:
 if kind<0:return
 lethal=finish
 hit_time=.245 if finish else .178
 queue_redraw()

func fired()->void:
 recoil=minf(1.,recoil+(.39 if kind==0 else 1.))
 queue_redraw()

func display(unit:int,speed:float,ammo:int,reloading:float,wait_time:float,dt:float)->void:
 if unit!=kind:
  recoil=0.
  hit_time=0.
 kind=unit
 pace=speed
 remaining=ammo
 reload_progress=reloading
 cooldown=wait_time
 hit_time=maxf(0.,hit_time-dt)
 recoil=maxf(0.,recoil-dt*(1.39 if kind==1 else 3.4))
 queue_redraw()

func _mark(a:Vector2,b:Vector2,tint:=MILK,width:=1.65)->void:
 draw_line(a,b,DARK,width+2.4,true)
 draw_line(a,b,tint,width,true)

func _arc(r:float,a:float,b:float,tint:=MILK,width:=1.45)->void:
 draw_arc(Vector2.ZERO,r,a,b,48,DARK,width+2.3,true)
 draw_arc(Vector2.ZERO,r,a,b,48,tint,width,true)

var show_ammo:=true

func _draw()->void:
 draw_set_transform((size*.5).round())
 if scoped and kind==1:_draw_scope()
 var dot:=free_color if kind<0 else MILK
 draw_circle(Vector2.ZERO,2.45,DARK,true,-1.,true)
 draw_circle(Vector2.ZERO,1.4,dot,true,-1.,true)
 match kind:
  -1,0:
   var gap:=4. if kind<0 else 6.+recoil*6.+pace*4.
   for axis in [Vector2.UP,Vector2.DOWN,Vector2.LEFT,Vector2.RIGHT]:
    _mark(axis*gap,axis*(gap+(4. if kind<0 else 7.)),dot)
   if kind==0 and show_ammo:_ammo()
  1:
   if not scoped:_tank_reticle()
  2:
   for side:float in [-1.,1.]:
    var x:=side*(21.+recoil*4.)
    _mark(Vector2(x,-14.),Vector2(x,14.),MINT)
    for top:float in [-1.,1.]:
     _mark(Vector2(x,top*14.),Vector2(x-side*8.,top*14.),MINT)
    _mark(Vector2(6*side,0),Vector2(14*side,0))
   _mark(Vector2(0,6),Vector2(0,12))
  3:
   for i:int in 4:
    var a:=i*PI*.5
    var r:=15.+recoil*5.
    _mark(Vector2.from_angle(a)*r,Vector2.from_angle(a+PI*.5)*r,MINT)
   for side:float in [-1.,1.]:
    _mark(Vector2(side*24.,0),Vector2(side*42.,0),MINT)
    _mark(Vector2(side*24.,0),Vector2(side*18.,6.),MINT)
   if cooldown>0.:_arc(25.,PI*(.5-cooldown*.36),PI*(.5+cooldown*.36),AMBER)
 if hit_time>0.:
  var fade:=smoothstep(0.,.08,hit_time)
  var flash:=Color(Color("ff7252") if lethal else MILK,fade)
  for i:int in 4:
   var dir:=Vector2.from_angle(PI*.25+i*PI*.5)
   _mark(dir*(4.5+hit_time*8.),dir*(12.+hit_time*12.),flash,2.65 if lethal else 2.)

func _tank_reticle()->void:
 var r:=20.+14.*recoil*recoil
 for i:int in 4:
  var a:=float(i)*PI*.5
  var dir:=Vector2.from_angle(a)
  _arc(r,a+.12,a+PI*.5-.12)
  _mark(dir*(r-7.),dir*(r+5.))
 for side:float in [-1.,1.]:
  for j:int in 3:
   var x:float=side*(r+11.+5.*j)
   _mark(Vector2(x,-2),Vector2(x,2),MILK,1.)
 if cooldown>0.:_arc(r+6.,PI*.5-PI*cooldown,PI*.5+PI*cooldown,AMBER,2.)

func _draw_scope()->void:
 var r:=minf(size.x,size.y)*.455
 if r<1.:return
 # Extend the opaque annulus through the corners, including ultra-wide windows.
 var span:=size.length()*.5-r+5.
 draw_arc(Vector2.ZERO,r+span*.5,-.02,TAU+.02,192,Color("05090e"),span,true)
 for i:int in 8:
  var depth:=float(i)/8.
  draw_arc(Vector2.ZERO,r*(1.-depth*.19),0.,TAU,192,Color(.01,.04,.055,.38*pow(1.-depth,2.)),r*.049,true)
 draw_arc(Vector2.ZERO,r*1.014,0.,TAU,192,Color("28363e"),r*.023,true)
 draw_arc(Vector2.ZERO,r,0.,TAU,192,Color("789292"),1.5,true)
 draw_arc(Vector2.ZERO,r*.976,0.,TAU,192,DARK,2.,true)
 for i:int in 72:
  var axis:=Vector2.from_angle(i*TAU/72.)
  var major:=i%9==0
  draw_line(axis*r*(.923 if major else .958),axis*r*.976,AMBER if major else Color("a3b7b9"),2.6 if major else 1.,true)
 # Leave the muzzle and the exact centre of the firing ray unobstructed.
 var gap:=r*(.038+.034*recoil)
 for side:float in [-1.,1.]:
  var arm:=Vector2.RIGHT*side
  _mark(arm*gap,arm*r*.57,MILK,1.)
  _mark(arm*r*.57,arm*r*.78,MILK,3.)
  for i:int in range(1,11):
   var p:=arm*r*.05*i
   var tick:=Vector2.UP*r*(.025 if i%5==0 else .012)
   _mark(p-tick,p+tick,MILK,1.)
  _mark(Vector2(0,6),Vector2(side*8.,14.),AMBER,2.)
 _mark(Vector2.UP*gap,Vector2.UP*r*.48,MILK,1.)
 for i:int in range(1,5):
  var y:=r*.085*i
  var w:=r*(.018+.009*i)
  _mark(Vector2(-w,y),Vector2(w,y),MILK,1.)
 var label:="%d×"%int(MAGNIFICATION)
 draw_string(ThemeDB.fallback_font,Vector2(r*.64,-12.),label,HORIZONTAL_ALIGNMENT_LEFT,-1,18,AMBER)
 if cooldown>0.:
  _arc(r*.88,-PI*.5-cooldown*.8,-PI*.5+cooldown*.8,AMBER,3.)

func _ammo()->void:
 var anchor:=Vector2(size.x*.5-193.,size.y*.5-93.)
 var font:=ThemeDB.fallback_font
 draw_rect(Rect2(anchor,Vector2(161,57)),Color(.014,.037,.052,.8))
 var text_color:=AMBER if reload_progress>0. or remaining<7 else MILK
 draw_string(font,anchor+Vector2(12,30),"%02d"%remaining,HORIZONTAL_ALIGNMENT_LEFT,-1,25,text_color)
 draw_string(font,anchor+Vector2(57,28),"ŞARJÖR" if reload_progress>0. else "/ 30   ∞",HORIZONTAL_ALIGNMENT_LEFT,-1,17,MILK)
 for i:int in 30:
  var on:=i<int(30.*(1.-reload_progress)) if reload_progress>0. else i<remaining
  draw_rect(Rect2(anchor+Vector2(12.+4.6*i,39.),Vector2(3.1,7.)),text_color if on else Color(.3,.39,.41))
