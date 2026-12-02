extends RefCounted

const INITIAL_BALLOONS := 1000000
const GROUND_BALLOONS := 0
const INITIAL_HEIGHT := 180.0
const OPENING_LIFT_HEIGHT := 180.0
const HEIGHT_PER_BALLOON := OPENING_LIFT_HEIGHT / float(INITIAL_BALLOONS - GROUND_BALLOONS)
const BOOST_HEIGHT_PER_BALLOON := 0.08
const MAX_BALLOONS := 1000000
const MAX_HEIGHT := 180.0
const WEAPON_POP_TARGETS: Array[int] = [20, 400, 1600, 4000, 8000, 14000, 24000, 40000, 60000]
const WEAPON_NAMES := ["Hava tabancası", "Seri atar", "M249", "Çifte pompalı", "İkili Çifte Pompalı", "Minigun", "Çift Minigun", "Savaş Makinesi", "Roketatar", "Çift Roketatar"]
const MAX_WEAPON_TIER: int = 9
const COOLDOWNS := [0.48, 0.23, 0.065, 0.42, 0.32, 0.032, 0.024, 0.065, 0.6, 0.5]
const PELLETS := [1, 1, 1, 32, 64, 1, 2, 18, 1, 2]
const SPREAD := [0.0, 0.0, 0.0, 0.085, 0.1, 0.0, 0.035, 0.06, 0.0, 0.045]
const ACTIONS := ["add_balloons", "pop_balloons", "upgrade_weapon", "downgrade_weapon", "summon_helper", "pop_all", "restart_round", "grant_win"]
const SPECIAL_ACTIONS := ["pop_all", "restart_round", "grant_win"]

var balloons: int = INITIAL_BALLOONS
var weapon_tier: int = 0
var weapon_progress: int = 0
var height: float = INITIAL_HEIGHT
var vertical_speed: float = 0.0
var popped: int = 0
var revision: int = 0
var _seen: Dictionary = {}
var _seen_order: Array[String] = []

static func valid_action(action: String, amount: int) -> bool:
	if amount < 1 or amount > MAX_BALLOONS:
		return false
	if action not in ACTIONS:
		return false
	if action == "summon_helper" and amount > 3:
		return false
	return amount == 1 if action in SPECIAL_ACTIONS else true

func accept_event(event_id: String) -> bool:
	if not event_id.is_empty() and _seen.has(event_id):
		return false
	if not event_id.is_empty():
		_seen[event_id] = true
		_seen_order.append(event_id)
		if _seen_order.size() > 8192:
			_seen.erase(_seen_order.pop_front())
	return true

func apply_action(action: String, amount: int, event_id: String = "") -> bool:
	if not valid_action(action, amount) or not accept_event(event_id):
		return false
	var previous_tier: int = weapon_tier
	match action:
		"add_balloons": balloons = mini(MAX_BALLOONS, balloons + amount)
		"pop_balloons", "pop_all":
			var removed := balloons if action == "pop_all" else mini(balloons, amount)
			balloons -= removed
			popped += removed
			weapon_progress += removed
			# Spend only the remaining finite tier thresholds in one action.
			for _level in range(WEAPON_POP_TARGETS.size() - weapon_tier):
				var target: int = weapon_target()
				if weapon_progress < target:
					break
				weapon_progress -= target
				weapon_tier += 1
			if weapon_tier == WEAPON_POP_TARGETS.size():
				weapon_progress = 0
		"upgrade_weapon": weapon_tier = mini(MAX_WEAPON_TIER, weapon_tier + amount)
		"downgrade_weapon": weapon_tier = maxi(0, weapon_tier - amount)
		"grant_win": balloons = 0
		"restart_round":
			reset_round()
			return true
	if action in ["upgrade_weapon", "downgrade_weapon"] and weapon_tier != previous_tier:
		weapon_progress = 0
	revision += 1
	return true

func weapon_target() -> int:
	return WEAPON_POP_TARGETS[weapon_tier] if weapon_tier < WEAPON_POP_TARGETS.size() else 0

func weapon_progress_ratio() -> float:
	var target: int = weapon_target()
	return clampf(float(weapon_progress) / float(target), 0.0, 1.0) if target > 0 else 1.0

func target_height() -> float:
	if balloons > INITIAL_BALLOONS:
		return minf(MAX_HEIGHT, OPENING_LIFT_HEIGHT + float(balloons - INITIAL_BALLOONS) * BOOST_HEIGHT_PER_BALLOON)
	return OPENING_LIFT_HEIGHT * maxf(0.0, float(balloons - GROUND_BALLOONS)) / float(INITIAL_BALLOONS - GROUND_BALLOONS)

func step(delta: float) -> void:
	# Stable substeps prevent a stalled window from throwing the house upward.
	var remaining := clampf(delta, 0.0, 0.25)
	while remaining > 0.00001:
		var dt := minf(remaining, 1.0 / 120.0)
		var acceleration := (target_height() - height) * 3.2 - vertical_speed * 3.6
		vertical_speed = clampf(vertical_speed + acceleration * dt, -8.0, 8.0)
		height = clampf(height + vertical_speed * dt, 0.0, MAX_HEIGHT)
		if height <= 0.0 and vertical_speed < 0.0:
			vertical_speed = 0.0
		remaining -= dt

func reset_round(keep_weapon: bool = false) -> void:
	balloons = INITIAL_BALLOONS
	if not keep_weapon:
		weapon_tier = 0
		weapon_progress = 0
	height = INITIAL_HEIGHT
	vertical_speed = 0.0
	popped = 0
	revision += 1
	# Keep delivered IDs: resetting does not authorize replaying old LIVE gifts.
