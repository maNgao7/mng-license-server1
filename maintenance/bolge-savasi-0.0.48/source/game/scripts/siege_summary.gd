extends Control
## A single redraw on opening the menu or receiving a reinforcement.
const GOLD:=Color("f0cf87")
const TEAMS:=[Color("67e3a4"),Color("ff8188")]
const WAITING:="BEKLENİYOR"
var titles:=PackedStringArray(["YEŞİL KALE","KIRMIZI KALE"])
var counts:=PackedStringArray(["",""])
var health:=PackedStringArray(["",""])
var ratio:=[1.,1.]
var notice:="DURAKLATILDI"
var bold:=FontVariation.new()

func _init()->void:
 name="SavasDurumu"
 custom_minimum_size.y=86
 mouse_filter=Control.MOUSE_FILTER_IGNORE
 bold.base_font=ThemeDB.fallback_font
 bold.variation_embolden=.58

func display(side:int,amount:String,hp:String,part:float,trial:bool,finished:bool,waiting:=false)->void:
 var caption:="TUR BİTTİ" if finished else "DURAKLATILDI"
 if waiting:caption=WAITING
 if trial:caption="DENEME BİTTİ" if finished else "DENEME DURDU"
 var life:=hp+" HP"
 if counts[side]==amount and health[side]==life and notice==caption and is_equal_approx(ratio[side],part):return
 notice=caption
 counts[side]=amount
 health[side]=life
 ratio[side]=clampf(part,0.,1.)
 queue_redraw()

func _fort(p:Vector2,tint:Color)->void:
 # Recessed central gate, stepped stone parapet and a forked pennant.
 var shade:=Color("0b1924")
 draw_circle(p+Vector2(26,34),31,tint*Color(1,1,1,.085))
 draw_line(p+Vector2(26,2),p+Vector2(26,24),GOLD,2,true)
 draw_colored_polygon(PackedVector2Array([p+Vector2(27,2),p+Vector2(46,5),p+Vector2(40,9),p+Vector2(46,14),p+Vector2(27,12)]),tint)
 for i:int in 3:
  var x:=float([15,2,35][i])
  var y:=18. if i==0 else 29.
  var w:=22. if i==0 else 15.
  var ink:=tint if i==0 else tint.lerp(shade,.23)
  draw_rect(Rect2(p+Vector2(x,y+5),Vector2(w,52-y)),ink)
  draw_rect(Rect2(p+Vector2(x+w*.7,y+6),Vector2(w*.3,51-y)),Color(0,0,0,.16))
  for j:int in 3:draw_rect(Rect2(p+Vector2(x+j*w*.4,y),Vector2(w*.2,6)),ink)
  draw_rect(Rect2(p+Vector2(x-1,y+6),Vector2(w+2,2)),GOLD)
  draw_rect(Rect2(p+Vector2(x+w*.5-1.5,y+12),Vector2(3,6)),shade)
 draw_circle(p+Vector2(26,48),6,shade)
 draw_rect(Rect2(p+Vector2(20,48),Vector2(12,10)),shade)
 draw_line(p+Vector2(0,58),p+Vector2(52,58),GOLD,2)

func _draw()->void:
 var span:=roundf((size.x-144.)*.5)
 var center:=size.x*.5
 var box:=StyleBoxFlat.new()
 box.set_corner_radius_all(10)
 box.set_border_width_all(1)
 for side:int in 2:
  var x:=0. if side==0 else size.x-span
  var tint:Color=TEAMS[side]
  box.bg_color=Color("0b1927").lerp(tint,.085)
  box.border_color=Color("193140").lerp(tint,.48)
  draw_style_box(box,Rect2(x,0,span,84))
  var wide:=span>=350.
  if wide:_fort(Vector2(x+17,11),tint)
  var start:=x+(87 if wide else 12)
  var width:=span+x-start-17.
  var total:=counts[side]+" asker"
  var points:=17
  while points>11 and bold.get_string_size(total,HORIZONTAL_ALIGNMENT_LEFT,-1,points).x>width-132.:points-=1
  draw_string(bold,Vector2(start,27),titles[side],HORIZONTAL_ALIGNMENT_LEFT,130,16,tint)
  draw_string(bold,Vector2(start,27),total,HORIZONTAL_ALIGNMENT_RIGHT,width,points,Color.WHITE)
  draw_string(ThemeDB.fallback_font,Vector2(start,51),health[side],HORIZONTAL_ALIGNMENT_LEFT,width,16,Color("e6e8ed"))
  draw_rect(Rect2(start,62,width,7),Color("071420"))
  draw_rect(Rect2(start,62,width*ratio[side],7),tint)
  for tick:int in range(1,10):
   draw_rect(Rect2(start+floorf(width*tick*.1),62,2,7),Color(0,0,0,.35))
 for signum:int in [-1,1]:
  draw_line(Vector2(center+signum*19,24),Vector2(center+signum*54,24),Color("7b7053"),1,true)
  if notice!=WAITING:draw_rect(Rect2(center+signum*5-2,16,4,16),GOLD)
 if notice==WAITING:
  draw_circle(Vector2(center,24),10,GOLD,false,2,true)
  draw_polyline(PackedVector2Array([Vector2(center,18),Vector2(center,24),Vector2(center+5,27)]),GOLD,2,true)
 draw_string(bold,Vector2(center-72,53),notice,HORIZONTAL_ALIGNMENT_CENTER,144,14,GOLD)
 draw_string(ThemeDB.fallback_font,Vector2(center-72,72),"Savaş durumu",HORIZONTAL_ALIGNMENT_CENTER,144,13,Color("b4c8d9"))
