extends RefCounted
class_name RealmSplitWar
## The split runs on a centered X axis. Legacy red/blue keys remain stable on disk and on OBS URLs. West is green, east is red.

# Acknowledged, applied delta only. Presentation and profile data stay outside the save.
signal gift_settled(side: int, accepted: int)

const Social = preload("res://scripts/domain/siege_social.gd")
var social := Social.new()

const RED: int = 1
const BLUE: int = 2
const RED_GIFT_ID: String = "5655"
const BLUE_GIFT_ID: String = "5269"
const BAR_GIFTS_PER_MILESTONE: int = 100
const BAR_TROOPS_PER_MILESTONE: int = 100
const DEFAULT_TANK_THRESHOLD: int = 500
const DEFAULT_HELICOPTER_THRESHOLD: int = 1500
const DEFAULT_JET_THRESHOLD: int = 3000
const DEFAULT_SETTINGS: Dictionary[String, int] = {
	"tank_threshold": DEFAULT_TANK_THRESHOLD,
	"helicopter_threshold": DEFAULT_HELICOPTER_THRESHOLD,
	"jet_threshold": DEFAULT_JET_THRESHOLD,
	"gift_troops": BAR_TROOPS_PER_MILESTONE,
}

const BATTLE_SECONDS: float = 180.0
const STEP_SECONDS: float = 0.25
const FRONT_SPEED: float = 0.01 # Fraction of a half-map per second at full advantage.
const ADVANCE_SPEED: float = 4.4 # Metres per second across an undefended side.
const HOLD_STEPS: int = 40 # Ten seconds from reaching the far land boundary.
const MAX_LOSS_PER_STEP: int = 25
const MAX_RECEIPTS: int = 100000
const MAX_MEMBERS: int = 10000
const MAX_COUNTER: int = 9007199254740991 # Exact through the bridge and JSON.

const _DEFAULT_WORLD_WIDTH: float = 300.0
const _MAX_PHASE_STEPS: int = 345600 # One day at four steps per second.
const _CLASSIC_CHECKPOINT_VERSION: int = 9
const _SIEGE_ONLY_VERSION: int = 10
const _SIEGE_HP_VERSION: int = 11
const _MOBILE_FRONT_VERSION := 12
const RESTART_SECONDS := 2.0
const OPENING_TROOPS := 1000
const MAX_STARTING_TROOPS := 1000000
const SIEGE_DEFAULTS := {
	"tank_threshold":100, "helicopter_threshold":200, "jet_threshold":300,
	"gift_troops":1, "starting_troops":OPENING_TROOPS,
}
const OPENING_SUPPORT:=[3,2,1]
const HP_LIMIT:=1000000
const HP_KEYS:=["west_hp","east_hp"]
const GIFT_KEYS:=["west_reward","east_reward"]
const CHAT_KEYS:=["west_chat","east_chat"]
var _opening: Array[int]=[0,0]
const MAX_TEAM_GIFTS:=4
var _gift_rows:Array=[]
var _pending_troops:Array[int]=[0,0]
var _single_gift:=false
const CASTLE_MAX_HP := 1000
const SIEGE_DEFAULT_HP: int = 1000000
# Damage and hold_steps share the original 25 HP unit, even for variable salvos.
const HIT_HP := 25
const _SIEGE_BASE_DAMAGE: int = 8000
const _SIEGE_MAX_DAMAGE: int = 100000
# One stone salvo per 0.75 seconds, with a saved substep for interrupted sessions.
const SIEGE_INTERVAL:=3
var _salvo_phase:=0
var _castle_hp: Array[int] = [CASTLE_MAX_HP, CASTLE_MAX_HP]
var _gift_ids: Array[String] = [RED_GIFT_ID, BLUE_GIFT_ID]

var _world_width: float = _DEFAULT_WORLD_WIDTH
var _settings: Dictionary[String, int] = DEFAULT_SETTINGS.duplicate()
var _phase: String = "ready"
var _front: float = 0.0 # Normalized to [-1, 1] for identical pacing at any scale.
var _phase_steps: int = 0
var _remainder: float = 0.0
var _winner: int = 0
var _revision: int = 0
var _battle_clock_steps: int = 0
var _hold_steps: int = 0
var _hold_team: int = 0
var _wins: Array[int] = [0, 0]
# Thresholds unlock reinforcements once. Falling below them never kills a vehicle.
const VEHICLE_KEYS := ["tank_threshold","helicopter_threshold","jet_threshold"]
var _mobilized: Array[int] = [0, 0]
var _destroyed: Array[int] = [0, 0, 0, 0, 0, 0]
var _troops: Array[int] = [0, 0]
var _gifts: Array[int] = [0, 0]
var _claimed_bar_milestones: Array[int] = [0, 0]
var _members: Array[int] = [0, 0]
var _choices: Dictionary[String, int] = {}
var _receipts: Dictionary[String, bool] = {}


func setup(world_width: float, settings: Dictionary = {}) -> void:
	_world_width = world_width if is_finite(world_width) and world_width > 0.0 else _DEFAULT_WORLD_WIDTH
	_settings = DEFAULT_SETTINGS.duplicate()
	social=Social.new()
	_single_gift = bool(settings.get("siege_progression",false))
	if _single_gift:
		_settings.merge(SIEGE_DEFAULTS,true)
		for side:int in 2:
			_settings[HP_KEYS[side]]=SIEGE_DEFAULT_HP
			_settings[GIFT_KEYS[side]]=1
			_settings[CHAT_KEYS[side]]=1
	_gift_ids = [RED_GIFT_ID, BLUE_GIFT_ID]
	_gift_rows=[]
	configure(settings)
	_wins.fill(0)
	reset()
	_pending_troops.fill(0)
	reset_gifts()


## Partial updates accept positive whole numbers. Opening size applies at the next start.
func configure(settings: Dictionary) -> void:
	var changed: bool = false
	var rows:Array=[]
	if _single_gift and settings.has("gift_rows"):
		rows=validated_rows(settings.gift_rows)
		if rows.is_empty():return
		settings=settings.duplicate()
		for i:int in 2:
			settings["west_gift_id" if i==0 else "east_gift_id"]=rows[i][0].id
			settings[GIFT_KEYS[i]]=rows[i][0].amount
	for key: String in DEFAULT_SETTINGS:
		var value: int = _read_int(settings.get(key), 1, MAX_COUNTER)
		if value > 0 and value != _settings[key]:
			_settings[key] = value
			changed = true
	if _single_gift:
		var starting := _read_int(settings.get("starting_troops"), 1, MAX_STARTING_TROOPS)
		if starting > 0 and starting != starting_troops():
			_settings["starting_troops"] = starting
			changed = true
		for side:int in 2:
			for key:String in [HP_KEYS[side],GIFT_KEYS[side],CHAT_KEYS[side]]:
				var fallback:Variant=settings.get("gift_troops") if key==GIFT_KEYS[side] else null
				var value:=_read_int(settings.get(key,fallback),1,HP_LIMIT if key==HP_KEYS[side] else 100000)
				if value<1 or value==_settings[key]:continue
				if key==HP_KEYS[side] and _castle_hp[side]>0:
					# Changing the slider keeps damage already sustained in 25-point steps.
					var hits:=mini((_settings[key]-_castle_hp[side])/HIT_HP,(value-1)/HIT_HP)
					_castle_hp[side]=value-hits*HIT_HP
					if _hold_team==2-side:_hold_steps=hits
				_settings[key]=value
				changed=true
	if _single_gift:social.configure(settings)
	var west := str(settings.get("west_gift_id", _gift_ids[0]))
	var east := str(settings.get("east_gift_id", _gift_ids[1]))
	if _valid_pair(west, east) and (west != _gift_ids[0] or east != _gift_ids[1]):
		_gift_ids = [west, east]
		changed = true
	if _single_gift:
		if rows.is_empty():
			rows=primary_rows(_gift_ids,_settings)
			if not _gift_rows.is_empty():
				for i:int in 2:
					for rule:Dictionary in _gift_rows[i].slice(1):
						if not _gift_ids.has(rule.id):rows[i].append(rule)
		if rows!=_gift_rows:
			_gift_rows=rows
			changed=true
	if changed:
		_check_pressure()
		_touch()


static func primary_rows(ids:Array,config:Dictionary)->Array:
	return [[{"id":ids[0],"amount":int(config[GIFT_KEYS[0]])}],[{"id":ids[1],"amount":int(config[GIFT_KEYS[1]])}]]


static func validated_rows(value:Variant)->Array:
	if not value is Array or value.size()!=2:return []
	var rows:Array=[[],[]]
	var seen:Dictionary={}
	for i:int in 2:
		if not value[i] is Array or value[i].is_empty() or value[i].size()>MAX_TEAM_GIFTS:return []
		for item:Variant in value[i]:
			if not item is Dictionary:return []
			var id:=str(item.get("id",""))
			var amount:=_read_int(item.get("amount"),1,100000)
			if amount<1 or not id.is_valid_int() or id.to_int()<1 or str(id.to_int())!=id or seen.has(id):return []
			seen[id]=true
			rows[i].append({"id":id,"amount":amount})
	return rows


func gift_rule(id:String)->Vector2i:
	if _single_gift:
		for i:int in 2:
			for item:Dictionary in _gift_rows[i]:
				if id==item.id:return Vector2i(i,item.amount)
		return Vector2i(-1,0)
	return Vector2i(_gift_ids.find(id),1)


static func reward_total(count:int,rate:int)->int:
	@warning_ignore("integer_division")
	return MAX_COUNTER if count>MAX_COUNTER/rate else count*rate


static func _valid_pair(west: String, east: String) -> bool:
	for value: String in [west, east]:
		if not value.is_valid_int() or value.to_int() < 1 or str(value.to_int()) != value:
			return false
	return west != east


func _maximum(side:int)->int:
	return _settings[HP_KEYS[side]] if _single_gift else CASTLE_MAX_HP


static func _saved_siege_default_hp(version: int) -> int:
	if version < _SIEGE_ONLY_VERSION: return CASTLE_MAX_HP
	if version == 10: return 250000
	return SIEGE_DEFAULT_HP


static func migrated_siege_hp(value: int, version: int) -> int:
	return SIEGE_DEFAULT_HP if value == _saved_siege_default_hp(version) else value


# Each 64-fold increase in survivors doubles damage until the cap.
# A full default fort takes at least ten salvos even at maximum strength.
func _salvo_damage(team: int) -> int:
	if not _single_gift:
		return HIT_HP
	var survivors: int = _troops[team - 1]
	if survivors == 0:
		survivors = _strength(team - 1)
		if survivors == 0: return 0
	var units: int = roundi(_SIEGE_BASE_DAMAGE * pow(survivors, 1.0 / 6.0) / HIT_HP)
	return mini(_SIEGE_MAX_DAMAGE, units * HIT_HP)


func _hold_remaining() -> float:
	if _hold_team == 0:
		return 0.0
	var damage: int = _salvo_damage(_hold_team)
	if damage == 0:
		return 0.0
	var salvos: int = ceili(float(_castle_hp[2 - _hold_team]) / damage)
	var interval: int = SIEGE_INTERVAL if _single_gift else 1
	return (salvos * interval - _salvo_phase) * STEP_SECONDS


func state() -> Dictionary:
	return {
		"phase": _phase,
		"frontline": snappedf(_front * (_world_width * 0.5), 0.000001),
		"red": _team_state(0),
		"blue": _team_state(1),
		"phase_elapsed": snappedf(_phase_steps * STEP_SECONDS + _remainder, 0.000001),
	"battle_remaining": maxf(0.0, BATTLE_SECONDS - _battle_clock_steps * STEP_SECONDS) if _battle_clock_steps > 0 else 0.0,
		"advance_team": advance_team(),
		"hold_remaining": _hold_remaining(),
		"hold_team": _hold_team,
		"winner": _winner,
		"revision": _revision,
	}


func social_support(kind:String,viewer:String,room:String,receipt:String,count:int)->Dictionary:
	if not _single_gift or _phase!="battle":return {}
	var grant:Dictionary=social.accept(kind,viewer,room,receipt,count)
	if grant.is_empty():return {}
	var side:=int(grant.target)-1
	var amount:=_reinforce(side,int(grant.amount))
	if amount>0:_touch()
	return {"team":side+1,"amount":amount}


func troop_count(side: int) -> int:
	return _troops[side]


func pending_troops(side: int) -> int:
	return _pending_troops[side]


func chat(message: String, viewer: String) -> bool:
	if _phase == "result" or _choices.size() >= MAX_MEMBERS:
		return false
	var choice: String = message.strip_edges()
	if choice != "1" and choice != "2":
		return false
	var identity: String = viewer.strip_edges().trim_prefix("@").to_lower()
	if identity.is_empty():
		return false
	var key: String = identity.sha256_text()
	if _choices.has(key):
		return false
	var team: int = int(choice)
	_choices[key] = team
	_members[team - 1] += 1
	if _single_gift:_reinforce(team-1,_settings[CHAT_KEYS[team-1]])
	_touch()
	return true


## Gifts update the bar ledger only. A separate step converts complete bar
## milestones into team-wide reinforcements, without sender information.
func gift(id: String, count: int, event_id: String) -> bool:
	if count <= 0 or _receipts.size() >= MAX_RECEIPTS:
		return false
	var rule:=gift_rule(id)
	if rule.x<0:
		return false
	var receipt: String = event_id.strip_edges()
	if receipt.is_empty():
		return false
	var key: String = receipt.sha256_text()
	if _receipts.has(key):
		return false
	var side: int = rule.x
	if _single_gift:
		# Price each accepted event at its own rate, including victory-screen deliveries.
		_pending_troops[side]+=mini(MAX_COUNTER-_pending_troops[side],reward_total(count,rule.y))
	_gifts[side] += mini(count, MAX_COUNTER - _gifts[side])
	_receipts[key] = true
	_touch()
	return true


## Siege gifts stay pending through results and ready-room saves until explicit start.
func settle_bar_rewards() -> bool:
	if _phase == "result" or (_single_gift and _phase == "ready"):
		return false
	var changed: bool = false
	for side: int in 2:
		var reached: int = _bar_milestones(_gifts[side])
		var pending: int = reached - _claimed_bar_milestones[side]
		if pending <= 0 and _pending_troops[side]==0:
			continue
		_claimed_bar_milestones[side] = reached
		var troops:=_pending_troops[side] if _single_gift else reward_total(pending,mini(_settings.gift_troops,100000))
		_pending_troops[side]=0
		var applied := _reinforce(side,troops)
		if _single_gift: gift_settled.emit(side, applied)
		changed = true
	if changed:
		_touch()
	return changed


func _bar_milestones(count: int) -> int:
	if _single_gift:return count
	@warning_ignore("integer_division")
	return count / BAR_GIFTS_PER_MILESTONE


## Local controls grant troops without changing either gift bar.
func add_troops(red: int, blue: int) -> bool:
	if _phase == "result" or red < 0 or blue < 0 or (red == 0 and blue == 0):
		return false
	_reinforce(0, red)
	_reinforce(1, blue)
	_touch()
	return true


# A losing infantry line never destroys the vehicles behind it. After
# the last rifleman falls, the surviving crews must acquire their own salvo.
func _check_pressure() -> void:
	if _single_gift and _hold_team != 0 and (_troops[2 - _hold_team] > 0 or advance_team() != _hold_team):
		_clear_hold()


func _reinforce(side: int, amount: int) -> int:
	var accepted := mini(amount, MAX_COUNTER - _troops[side])
	_troops[side] += accepted
	_mobilized[side] += mini(accepted, MAX_COUNTER - _mobilized[side])
	if accepted > 0 and _hold_team != 0 and side != _hold_team - 1:
		_clear_hold()
	return accepted


# Only a lethal impact on a live unit can settle this transaction.
func field_loss(side: int, kind: int, count: int = 1) -> bool:
	if _phase != "battle" or side < 0 or side > 1 or kind < 0 or kind > 3 or count <= 0:
		return false
	if kind == 0:
		if _troops[side] == 0: return false
		_troops[side] -= mini(count, _troops[side])
		if _single_gift and _troops[side] == 0 and _hold_team == side + 1: _clear_hold()
	else:
		var vehicle_index: int = side * 3 + kind - 1
		var available: int = _vehicle_count(side, kind - 1)
		if available == 0: return false
		_destroyed[vehicle_index] += mini(count, available)
	_check_pressure()
	_touch()
	return true


func reset_gifts() -> void:
	_gifts.fill(0)
	_claimed_bar_milestones.fill(0)
	_touch()


func has_opening_armies()->bool:
	return _single_gift and _opening[0]>0 and _opening[1]>0


func starting_troops() -> int:
	return _settings["starting_troops"] if _single_gift else 0


func start(use_opening:bool=true) -> bool:
	if _phase != "ready":
		return false
	if _single_gift and use_opening:
		# Keep the actual opening separate from later changes to the next round's setting.
		for side:int in 2:
			_opening[side] = starting_troops()
			_reinforce(side, _opening[side])
	_phase = "battle"
	_phase_steps = 0
	_remainder = 0.0
	if _single_gift:
		settle_bar_rewards()
	_touch()
	return true


func tick(delta: float, field_combat: bool = false, arrived_team: int = 0) -> void:
	if (_single_gift and _phase=="ready") or not is_finite(delta) or delta <= 0.0:
		return
	# Cap steps even if the caller reports a long stall.
	var elapsed: float = minf(delta, _MAX_PHASE_STEPS * STEP_SECONDS + BATTLE_SECONDS) + _remainder
	var steps: int = floori((elapsed + 0.000000001) / STEP_SECONDS)
	_remainder = maxf(0.0, elapsed - steps * STEP_SECONDS)
	var battle_steps: int = 0
	while _phase == "battle" and battle_steps < mini(steps, _MAX_PHASE_STEPS):
		_battle_step(field_combat, arrived_team)
		battle_steps += 1
	var phase_steps: int = mini(steps - battle_steps, _MAX_PHASE_STEPS - _phase_steps)
	_phase_steps += phase_steps
	_touch(battle_steps + phase_steps)


func restart_if_due() -> bool:
	if _single_gift or _phase!="result" or _phase_steps*STEP_SECONDS+_remainder<RESTART_SECONDS:return false
	return next_round()


func next_round()->bool:
	if _phase!="result":return false
	reset()
	if not _single_gift: settle_bar_rewards()
	return start()


## Return to empty ready without starting. Keep wins, settings, gift totals,
## settled milestones, pending awards and receipt IDs across broadcasts.
func reset() -> void:
	_phase = "ready"
	_front = 0.0
	_phase_steps = 0
	_remainder = 0.0
	_winner = 0
	_battle_clock_steps = 0
	_clear_hold()
	_opening.fill(0)
	for side:int in 2:_castle_hp[side]=_maximum(side)
	_troops.fill(0)
	_mobilized.fill(0)
	_destroyed.fill(0)
	_members.fill(0)
	_choices.clear()
	_touch()


## Save privately with the bridge cursor before acknowledging delivery.
## Reject new receipts at capacity so previously accepted receipts never replay.
func checkpoint() -> Dictionary:
	return {
		"version": _MOBILE_FRONT_VERSION if _single_gift else _CLASSIC_CHECKPOINT_VERSION,
		"single_gift":_single_gift,
		"social":social.checkpoint() if _single_gift else {},
		"world_width": _world_width,
		"settings": _settings.duplicate(),
		"phase": _phase,
		"front": _front,
		"phase_steps": _phase_steps,
		"remainder": _remainder,
		"winner": _winner,
		"revision": _revision,
		"battle_clock_steps": _battle_clock_steps,
		"hold_steps": _hold_steps,
		"salvo_phase":_salvo_phase,
		"hold_team": _hold_team,
		"wins": _wins.duplicate(),
		"castle_hp": _castle_hp.duplicate(),
		"gift_ids": _gift_ids.duplicate(),
		"gift_rows": _gift_rows.duplicate(true),
		"pending_troops": _pending_troops.duplicate(),
		"troops": _troops.duplicate(),
		"mobilized": _mobilized.duplicate(),
		"opening": _opening.duplicate(),
		"destroyed": _destroyed.duplicate(),
		"gifts": _gifts.duplicate(),
		"claimed_bar_milestones": _claimed_bar_milestones.duplicate(),
		"choices": _choices.duplicate(),
		"receipts": _receipts.keys(),
	}


## Accepts a JSON-decoded checkpoint. A failed restore leaves the instance untouched.
func restore(data: Dictionary) -> bool:
	var version: int = _read_int(data.get("version"), 1, _MOBILE_FRONT_VERSION)
	if version < 1:
		return false
	var width: float = _read_float(data.get("world_width"))
	var front: float = _read_float(data.get("front"))
	var remainder: float = _read_float(data.get("remainder"))
	var phase: Variant = data.get("phase")
	var phase_steps: int = _read_int(data.get("phase_steps"), 0, _MAX_PHASE_STEPS)
	var winner: int = _read_int(data.get("winner"), 0, BLUE)
	var revision: int = _read_int(data.get("revision"), 0, MAX_COUNTER)
	if not (is_finite(width) and width > 0.0 and front >= -1.0 and front <= 1.0):
		return false
	if not (remainder >= 0.0 and remainder < STEP_SECONDS) or phase_steps < 0 or revision < 0:
		return false
	match phase:
		"ready":
			if front != 0.0 or winner != 0:
				return false
		"battle":
			if winner != 0 or (version < 5 and (absf(front) >= 1.0 or phase_steps * STEP_SECONDS >= BATTLE_SECONDS)):
				return false
		"result":
			if winner != _front_winner(front):
				return false
		_:
			return false

	var options: Variant = data.get("settings")
	var troops: Variant = data.get("troops")
	var gifts: Variant = data.get("gifts")
	var claimed: Variant = data.get("claimed_bar_milestones")
	var choices: Variant = data.get("choices")
	var receipts: Variant = data.get("receipts")
	if not options is Dictionary or not troops is Array or troops.size() != 2:
		return false
	if not gifts is Array or gifts.size() != 2 or not choices is Dictionary or choices.size() > MAX_MEMBERS:
		return false
	if not receipts is Array or receipts.size() > MAX_RECEIPTS:
		return false

	var restored_settings: Dictionary[String, int] = {}
	for key: String in DEFAULT_SETTINGS:
		var value: int = _read_int(options.get(key, BAR_TROOPS_PER_MILESTONE if key == "gift_troops" and version < 6 else -1), 1, MAX_COUNTER)
		if value < 0:
			return false
		restored_settings[key] = value
	if version >= 3 and (not claimed is Array or claimed.size() != 2):
		return false
	var restored_troops: Array[int] = []
	var restored_gifts: Array[int] = []
	var restored_claimed: Array[int] = []
	var direct:bool=bool(data.get("single_gift",false)) if version>=7 else false
	if version >= _SIEGE_ONLY_VERSION and not direct: return false
	var capacity:Array[int]=[CASTLE_MAX_HP,CASTLE_MAX_HP]
	if direct or _single_gift:
		var starting := _read_int(options.get("starting_troops", OPENING_TROOPS), 1, MAX_STARTING_TROOPS)
		if starting < 1: return false
		restored_settings["starting_troops"] = starting
		var default_hp: int = _saved_siege_default_hp(version)
		for side:int in 2:
			for key:String in [HP_KEYS[side],GIFT_KEYS[side],CHAT_KEYS[side]]:
				var default_value:int=default_hp if key==HP_KEYS[side] else (mini(100000,restored_settings.gift_troops) if key==GIFT_KEYS[side] else 1)
				var value:=_read_int(options.get(key,default_value),1,HP_LIMIT if key==HP_KEYS[side] else 100000)
				if value<1:return false
				restored_settings[key]=value
			capacity[side]=restored_settings[HP_KEYS[side]]
	for side: int in range(2):
		var troop_count: int = _read_int(troops[side], 0, MAX_COUNTER)
		var gift_count: int = _read_int(gifts[side], 0, MAX_COUNTER)
		if troop_count < 0 or gift_count < 0:
			return false
		restored_troops.append(troop_count)
		restored_gifts.append(gift_count)
		@warning_ignore("integer_division")
		var reached: int = gift_count if direct else gift_count/BAR_GIFTS_PER_MILESTONE
		var settled: int = _read_int(claimed[side], 0, reached) if version >= 3 else reached
		if settled < 0:
			return false
		# A first import must never pay past gifts a second time.
		restored_claimed.append(gift_count if _single_gift and not direct else settled)
	var restored_choices: Dictionary[String, int] = {}
	var restored_members: Array[int] = [0, 0]
	for key: Variant in choices:
		var team: int = _read_int(choices[key], RED, BLUE)
		if not _is_digest(key) or team < 0:
			return false
		restored_choices[key] = team
		restored_members[team - 1] += 1
	var restored_receipts: Dictionary[String, bool] = {}
	for key: Variant in receipts:
		if not _is_digest(key) or restored_receipts.has(key):
			return false
		restored_receipts[key] = true

	var mobilized: Array[int] = restored_troops.duplicate()
	var destroyed: Array[int] = [0, 0, 0, 0, 0, 0]
	if version >= 4:
		if not data.get("mobilized") is Array or data.mobilized.size() != 2: return false
		if not data.get("destroyed") is Array or data.destroyed.size() != 6: return false
		for i: int in 2:
			mobilized[i] = _read_int(data.mobilized[i], restored_troops[i], MAX_COUNTER)
			if mobilized[i] < 0: return false
	var opening:Array[int]=[0,0]
	if version>=8:
		if not data.get("opening") is Array or data.opening.size()!=2:return false
		for i:int in 2:
			opening[i] = _read_int(data.opening[i], 0, mini(mobilized[i], MAX_STARTING_TROOPS))
			if opening[i] < 0: return false
			if opening[i] != 0 and (not direct or phase == "ready" or (version < _MOBILE_FRONT_VERSION and restored_troops[i] == 0)): return false
		# Older saves could retire the opening on just one side after its last loss.
		if opening[0] > 0 and opening[1] > 0 and opening[0] != opening[1]: return false
	if version >= 4:
		for i: int in 6:
			var side: int = i / 3
			# Even a one-soldier opening includes all three tanks. Each later
			# soldier can unlock at most one of each type across threshold changes.
			var limit := mobilized[side] - opening[side]
			if opening[side] > 0: limit += OPENING_SUPPORT[i % 3]
			destroyed[i] = _read_int(data.destroyed[i], 0, mini(limit, MAX_COUNTER))
			if destroyed[i] < 0: return false
	var salvo_phase:=_read_int(data.get("salvo_phase",0),0,SIEGE_INTERVAL-1)
	if salvo_phase<0 or (salvo_phase!=0 and (not direct or data.get("hold_team",0)==0)):return false
	var clock_steps: int = phase_steps if phase == "battle" else 0
	var hold_steps: int = 0
	var hold_team: int = 0
	var wins: Array[int] = [0, 0]
	if version >= 5:
		clock_steps = _read_int(data.get("battle_clock_steps"), 0, int(BATTLE_SECONDS / STEP_SECONDS))
		hold_steps = _read_int(data.get("hold_steps"), 0, (HP_LIMIT-1)/HIT_HP)
		hold_team = _read_int(data.get("hold_team"), 0, BLUE)
		if clock_steps < 0 or hold_steps < 0 or hold_team < 0:
			return false
		if hold_team == 0 and hold_steps != 0:
			return false
		if hold_team != 0 and (phase != "battle" or absf(front) != 1.0 or _front_winner(front) != hold_team):
			return false
		if hold_team != 0 and version >= _MOBILE_FRONT_VERSION and mobilized[hold_team-1] == 0: return false
		if hold_team != 0 and (direct or _single_gift) and version < _MOBILE_FRONT_VERSION:
			# Older saves could land between the last field loss and the next tick.
			# Old holds required surviving infantry.
			if version >= _SIEGE_ONLY_VERSION and restored_troops[hold_team - 1] == 0: return false
		if not data.get("wins") is Array or data.wins.size() != 2:
			return false
		for i: int in 2:
			wins[i] = _read_int(data.wins[i], 0, MAX_COUNTER)
			if wins[i] < 0: return false
	var hp: Array[int] = [CASTLE_MAX_HP, CASTLE_MAX_HP]
	var ids: Array[String] = [RED_GIFT_ID, BLUE_GIFT_ID]
	if version >= 6:
		if not data.get("castle_hp") is Array or data.castle_hp.size() != 2: return false
		if not data.get("gift_ids") is Array or data.gift_ids.size() != 2: return false
		for i: int in 2:
			hp[i] = _read_int(data.castle_hp[i], 0, capacity[i])
			if hp[i] < 0 or (hp[i]>0 and (capacity[i]-hp[i]) % HIT_HP != 0): return false
			if phase == "ready" and hp[i] != capacity[i]: return false
			if (hp[i] == 0) != (phase == "result" and winner == 2-i): return false
			ids[i] = str(data.gift_ids[i])
		if not _valid_pair(ids[0],ids[1]): return false
		if hold_team != 0 and hp[2-hold_team] != capacity[2-hold_team]-hold_steps*HIT_HP: return false
	elif hold_team != 0:
		hp[2-hold_team] -= hold_steps*HIT_HP
	elif phase == "result" and winner != 0 and version > 1:
		hp[2-winner] = 0
	# Validate against the original maxima first. Scale each old default independently,
	# preserving both the damaged fraction and any unfinished salvo.
	if (direct or _single_gift) and version < _SIEGE_HP_VERSION:
		for side: int in 2:
			var maximum: int = migrated_siege_hp(capacity[side], version)
			if maximum == capacity[side]: continue
			restored_settings[HP_KEYS[side]] = maximum
			hp[side] = hp[side] * maximum / capacity[side]
			if hold_team == 2 - side:
				hold_steps = (maximum - hp[side]) / HIT_HP
	var rows:Array=[]
	var pending:Array[int]=[0,0]
	if direct or _single_gift:
		rows=primary_rows(ids,restored_settings)
		if direct and version>=9:
			rows=validated_rows(data.get("gift_rows"))
			if rows.is_empty() or not data.get("pending_troops") is Array or data.pending_troops.size()!=2:return false
			for i:int in 2:
				if rows[i][0].id!=ids[i] or rows[i][0].amount!=restored_settings[GIFT_KEYS[i]]:return false
				pending[i]=_read_int(data.pending_troops[i],0,MAX_COUNTER)
				if pending[i]<0:return false
		elif direct:
			for i:int in 2:
				pending[i]=reward_total(restored_gifts[i]-restored_claimed[i],restored_settings[GIFT_KEYS[i]])
	var restored_social:=Social.new()
	if direct and data.has("social") and not restored_social.restore(data.social):return false
	social=restored_social
	_gift_rows=rows
	_pending_troops=pending
	_castle_hp = hp
	_gift_ids = ids
	_opening = opening
	_mobilized = mobilized
	_destroyed = destroyed
	_world_width = width
	_single_gift=direct or _single_gift
	_settings = restored_settings
	_phase = phase
	_front = front
	_phase_steps = phase_steps
	_remainder = remainder
	_winner = winner
	_revision = revision
	_battle_clock_steps = clock_steps
	_hold_steps = hold_steps
	_salvo_phase=salvo_phase
	_hold_team = hold_team
	_wins = wins
	_troops = restored_troops
	if _single_gift and version < _SIEGE_ONLY_VERSION and _hold_team != 0 and _troops[_hold_team - 1] == 0:
		_clear_hold()
	# A prior mobile front could hold against living defenders. Keep completed
	# damage, but discard the hold and any unfinished salvo after validation.
	_check_pressure()
	_gifts = restored_gifts
	_claimed_bar_milestones = restored_claimed
	_choices = restored_choices
	_members = restored_members
	_receipts = restored_receipts
	# Legacy v1 troops could have been generated directly by gifts. Preserve
	# the actual gift count and receipt ledger, but never carry legacy troops
	# into the newly independent combat mode.
	if version == 1:
		_phase = "ready"
		_front = 0.0
		_phase_steps = 0
		_remainder = 0.0
		_winner = 0
		_battle_clock_steps = 0
		_troops.fill(0)
		_mobilized.fill(0)
	return true


func advance_team() -> int:
	if _phase != "battle":
		return 0
	var west := _strength(0)
	var east := _strength(1)
	if _single_gift:
		if west > east: return RED
		if east > west: return BLUE
		return 0
	return _unopposed(west, east)


static func _unopposed(red_power: int, blue_power: int) -> int:
	if red_power > 0 and blue_power == 0: return RED
	if blue_power > 0 and red_power == 0: return BLUE
	return 0


func _clear_hold() -> void:
	_salvo_phase=0
	_hold_team = 0
	_hold_steps = 0


func _finish(winner: int) -> void:
	_winner = winner
	if winner != 0:
		_wins[winner - 1] = mini(_wins[winner - 1] + 1, MAX_COUNTER)
	_clear_hold()
	_phase = "result"
	_phase_steps = 0


func _battle_step(field_combat: bool, arrived_team: int) -> void:
	# Measure both forces before applying losses. Equal pressure is exactly symmetric.
	var red_power: int = _strength(0)
	var blue_power: int = _strength(1)
	var advancing: int = advance_team() if _single_gift else _unopposed(red_power, blue_power)
	_phase_steps = mini(_phase_steps + 1, _MAX_PHASE_STEPS)
	if _single_gift and not field_combat and red_power>0 and blue_power>0:
		_troops[0] = maxi(0, _troops[0] - _losses(blue_power))
		_troops[1] = maxi(0, _troops[1] - _losses(red_power))
	if advancing != 0:
		var edge: float = 1.0 if advancing == RED else -1.0
		# The field reports actual firing range. The edge marker records
		# ownership for checkpoints, not a destination beyond the fortress.
		if field_combat and arrived_team == advancing: _front = edge
		if _front != edge:
			_clear_hold()
			var speed := ADVANCE_SPEED / (_world_width * 0.5) if field_combat else FRONT_SPEED
			if _single_gift:
				# The renderable front spans roughly 60 percent of the map. Even
				# before a rout, every advantage produces proportional ground gain.
				var lead := absf(float(red_power - blue_power)) / float(red_power + blue_power)
				speed = ADVANCE_SPEED * (lead * (2.0 - lead)) / (_world_width * .30)
			_front = move_toward(_front, edge, speed * STEP_SECONDS)
		elif _single_gift and _troops[2 - advancing] > 0:
			# Advantage permits movement to the fort, never a shot through defenders.
			_clear_hold()
		elif not field_combat or arrived_team == advancing:
			var target := 2 - advancing
			if _hold_team != advancing:
				_hold_team = advancing
				_hold_steps = (_maximum(target) - _castle_hp[target]) / HIT_HP
			else:
				if _single_gift:
					_salvo_phase+=1
					if _salvo_phase<SIEGE_INTERVAL:return
					_salvo_phase=0
				var damage: int = _salvo_damage(advancing)
				_hold_steps += damage / HIT_HP
				_castle_hp[target] = maxi(0, _castle_hp[target] - damage)
				if _castle_hp[target] == 0: _finish(advancing)
		return
	_clear_hold()
	if red_power != blue_power:
		var advantage: float = float(red_power - blue_power) / float(red_power + blue_power)
		_front = clampf(_front + advantage * FRONT_SPEED * STEP_SECONDS, -1.0, 1.0)
	# Standalone simulations have no scene to report impacts. Never apply both systems.
	if not field_combat and not _single_gift:
		_troops[0] = maxi(0, _troops[0] - _losses(blue_power))
		_troops[1] = maxi(0, _troops[1] - _losses(red_power))


func _team_state(side: int) -> Dictionary:
	var troops: int = _troops[side]
	return {
		"troops": troops,
		"tank": _vehicle_count(side, 0),
		"helicopter": _vehicle_count(side, 1),
		"jet": _vehicle_count(side, 2),
		"gifts": _gifts[side],
		"members": _members[side],
		"wins": _wins[side],
		"castle_hp": _castle_hp[side],
		"castle_max_hp":_maximum(side),
		"gift_id": _gift_ids[side],
	}


func _strength(side: int) -> int:
	if _single_gift:
		# Only deployed support contributes pressure. A million banked
		# replacements cannot pin a new infantry wave against its own gate.
		return _troops[side] + 40 * mini(36, _vehicle_count(side, 0)) \
			+ 80 * mini(10, _vehicle_count(side, 1)) + 120 * mini(12, _vehicle_count(side, 2))
	return _troops[side] + 40 * _vehicle_count(side, 0) \
		+ 80 * _vehicle_count(side, 1) + 120 * _vehicle_count(side, 2)


func _vehicle_count(side: int, index: int) -> int:
	if _single_gift:
		var unlock:=_settings[VEHICLE_KEYS[index]]
		var cycle:=maxi(_settings.tank_threshold,maxi(_settings.helicopter_threshold,_settings.jet_threshold))
		var extra:=_mobilized[side]-_opening[side]
		var stock:int=OPENING_SUPPORT[index] if _opening[side]>0 else 0
		if extra>=unlock:stock+=1+(extra-unlock)/cycle
		return maxi(0,stock-_destroyed[side*3+index])
	@warning_ignore("integer_division")
	return maxi(0, _mobilized[side] / _settings[VEHICLE_KEYS[index]] - _destroyed[side * 3 + index])


func _touch(steps: int = 1) -> void:
	_revision = mini(_revision + steps, MAX_COUNTER)


static func _losses(opposing_power: int) -> int:
	return mini(ceili(opposing_power * 0.005), MAX_LOSS_PER_STEP)


static func _front_winner(front: float) -> int:
	if absf(front) <= 0.000000001:
		return 0
	return RED if front > 0.0 else BLUE


static func _is_digest(value: Variant) -> bool:
	return value is String and value.length() == 64 and value.is_valid_hex_number() and value == value.to_lower() \
		and not value.begins_with("-") and not value.begins_with("+")


static func _read_float(value: Variant) -> float:
	return float(value) if value is float or value is int else NAN


static func _read_int(value: Variant, minimum: int, maximum: int) -> int:
	if value is int:
		return value if value >= minimum and value <= maximum else -1
	if value is float and value >= minimum and value <= maximum and value == floorf(value):
		return int(value)
	return -1
