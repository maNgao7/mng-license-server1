extends RefCounted

const ACTIONS := ["add_balloons", "pop_balloons", "upgrade_weapon", "downgrade_weapon", "summon_helper", "pop_all", "restart_round", "grant_win"]
const SPECIAL_ACTIONS := ["pop_all", "restart_round", "grant_win"]
const DEFAULTS := {
	"like": {"enabled": false, "threshold": 100, "action": "pop_balloons", "amount": 1},
	"follow": {"enabled": false, "action": "add_balloons", "amount": 10},
}

static func normalize(value: Variant) -> Dictionary:
	var result := DEFAULTS.duplicate(true)
	if not value is Dictionary:
		return result
	for source in ["like", "follow"]:
		var item: Variant = value.get(source)
		if not item is Dictionary:
			continue
		if item.get("enabled") is bool:
			result[source].enabled = item.enabled
		if item.get("action") in ACTIONS:
			result[source].action = item.action
		for field in (["amount", "threshold"] if source == "like" else ["amount"]):
			var number: Variant = item.get(field)
			if (number is float or number is int) and is_finite(float(number)):
				var limit := 100000 if field == "threshold" else 1 if result[source].action in SPECIAL_ACTIONS else 3 if result[source].action == "summon_helper" else 9 if result[source].action in ["upgrade_weapon", "downgrade_weapon"] else 1000
				result[source][field] = clampi(int(number), 1, limit)
		# A missing/invalid amount may retain the follow default (10).
		if result[source].action in SPECIAL_ACTIONS:
			result[source].amount = 1
		elif result[source].action == "summon_helper":
			result[source].amount = clampi(int(result[source].amount), 1, 3)
	return result
