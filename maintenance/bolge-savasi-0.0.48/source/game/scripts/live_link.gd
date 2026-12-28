class_name RealmLive
extends Node
## HTTP sidecar adapter. setup never starts a process or a LIVE connection.

signal status_changed(status: Dictionary)
signal live_event(event: Dictionary)
signal portrait_updated(data: Dictionary)
signal support_notice(data: Dictionary)
signal event_page_started
signal event_page_finished

const GAME_ID: String = "banner-realm"
const POLL_SECONDS: float = 0.18
const MAX_PORTRAITS: int = 128

var _status: Dictionary = {
	"status": "disconnected", "username": "", "message": "Çevrimdışı oyun hazır."
}
# Separate offline games share one LIVE lease. Release it on disconnect and exit.
var _owner := TCPServer.new()
var _profile: String = ""
var _descriptor: String = ""
var _url: String = ""
var _token: String = ""
var _child_pid: int = -1
var _started_at: int = 0
var _intent: int = 0
var _poll_intent: int = 0
var _team_mode: bool = false
var _gift_notices := false
var _mode_revision: int = 0
var _bridge_mode_revision: int = 0
var _poll_mode_revision: int = 0
var _command_busy: bool = false
var _cursor: int = 0
var _session: String = ""
var _portrait_cursor: int = 0
var _portrait_session: String = ""
var _next_poll: float = 0.0
var _busy: bool = false
var commit_live_page: Callable
var page_commit_in_progress: bool = false
var _storage_fault: bool = false
var _poll: HTTPRequest
var _portrait_queue: Dictionary = {}
var _portrait_jobs: int = 0
var _portrait_best: Dictionary = {}
var _textures: Dictionary = {}
var _gift_id_pattern: RegEx = RegEx.create_from_string("^[1-9][0-9]{0,19}\\z")
var _effect_id_pattern: RegEx = RegEx.create_from_string("^[a-f0-9]{64}\\z")


func setup(profile_dir: String) -> void:
	if _poll != null:
		return
	process_mode = Node.PROCESS_MODE_ALWAYS
	set_process(false)
	# Only this game's configured user:// tree is accepted, even if a caller
	# accidentally supplies another game's profile directory.
	var user_root: String = OS.get_user_data_dir().replace("\\", "/").simplify_path()
	var base: String = ProjectSettings.globalize_path(profile_dir).replace("\\", "/").simplify_path()
	if profile_dir.is_empty():
		base = user_root
	if base.to_lower() != user_root.to_lower() and not base.to_lower().begins_with(user_root.to_lower() + "/"):
		_set_status("error", "LIVE profili bu oyunun user:// dizininde olmalı.")
		return
	_profile = base.path_join("banner-realm-live-v1")
	if DirAccess.make_dir_recursive_absolute(_profile) != OK:
		_set_status("error", "LIVE profil dizini oluşturulamadı; çevrimdışı oyun sürer.")
		return
	_descriptor = _profile.path_join("live-bridge.json")
	_load_cursor()
	_poll = HTTPRequest.new()
	_poll.timeout = 12.0
	_poll.body_size_limit = 2 * 1024 * 1024
	add_child(_poll)
	_poll.request_completed.connect(_polled)


func get_status() -> Dictionary:
	return _status.duplicate(true)


## Changes the receive policy immediately. Delivery resumes when the same bridge confirms it.
func set_team_mode(enabled: bool, allow_gift_notices: bool = true) -> void:
	var notices := enabled and allow_gift_notices
	if enabled == _team_mode and notices == _gift_notices:
		return
	_team_mode = enabled
	_gift_notices = notices
	_mode_revision += 1
	if _busy:
		_poll.cancel_request()
		_busy = false
	_next_poll = 0.0


static func normalize_account(username: String) -> String:
	var clean: String = username.strip_edges().trim_prefix("@").to_lower()
	var pattern: RegEx = RegEx.create_from_string("^[a-z0-9_.]{2,32}$")
	return clean if pattern.search(clean) != null else ""


func connect_account(username: String) -> Dictionary:
	var clean: String = normalize_account(username)
	if clean.is_empty():
		var message: String = "TikTok kullanıcı adı 2–32 harf, rakam, nokta veya alt çizgiden oluşmalı."
		_set_status("error", message)
		return {"error": message}
	if _poll == null or _storage_fault:
		return {"error": str(_status.message)}
	if not _owner.is_listening() and _owner.listen(46828,"127.0.0.1") != OK:
		_set_status("error","Diğer Sancak oyununda yayını kapatıp tekrar bağlan.")
		return {"error": _status.message}
	_intent += 1
	var generation: int = _intent
	_status["username"] = clean
	if not _ensure_started():
		_owner.stop()
		return {"error": _status.message}
	var deadline: int = Time.get_ticks_msec() + 22000
	while _url.is_empty() and Time.get_ticks_msec() < deadline and generation == _intent:
		if _child_pid < 1 or not OS.is_process_running(_child_pid):
			break
		await get_tree().create_timer(0.15).timeout
	if generation != _intent:
		return {"error": "Bağlantı isteği iptal edildi."}
	if _url.is_empty():
		if _status.status != "error":
			_set_status("error", "Yayın köprüsü hazırlanamadı. Tekrar Bağlan’a basın.")
		return {"error": _status.message}
	_set_status("connecting", "@%s yayınına bağlanılıyor…" % clean)
	var reply: Dictionary = await _request_command("/connect", {"username": clean}, generation)
	if generation == _intent:
		_apply_reply_status(reply)
	return reply


func disconnect_account() -> Dictionary:
	_intent += 1
	var generation: int = _intent
	# Cancel an in-flight startup too. This method never launches a sidecar.
	if _url.is_empty():
		_stop_child()
		_set_status("disconnected", "Bağlantı kapatıldı.")
		return {"schemaVersion": 1, "status": get_status()}
	var reply: Dictionary = await _request_command("/disconnect", {}, generation)
	if generation == _intent:
		if reply.has("error"):
			# Honor disconnect even when the local HTTP endpoint is unresponsive.
			_stop_child()
			_set_status("disconnected", "Yayın köprüsü kapatıldı.")
		else:
			_apply_reply_status(reply)
			if _status.status == "disconnected": _owner.stop()
	return reply


func _ensure_started() -> bool:
	if _child_pid > 0 and OS.is_process_running(_child_pid):
		return true
	_url = ""
	_token = ""
	_bridge_mode_revision = 0
	var directory: String = _bridge_directory()
	var executable: String = directory.path_join("node.exe")
	var script: String = directory.path_join("bridge.cjs")
	if not FileAccess.file_exists(executable) or not FileAccess.file_exists(script):
		_set_status("error", "Paketin LIVE köprüsü eksik; çevrimdışı oyun sürer.")
		return false
	_child_pid = OS.create_process(executable, PackedStringArray([
		script, "--descriptor", _descriptor, "--parent-pid", str(OS.get_process_id())
	]), false)
	if _child_pid < 1:
		_set_status("error", "Yayın köprüsü başlatılamadı; çevrimdışı oyun sürer.")
		return false
	_started_at = Time.get_ticks_msec()
	_next_poll = 0.0
	_set_status("connecting", "Yayın köprüsü hazırlanıyor…")
	set_process(true)
	return true


func _bridge_directory() -> String:
	if OS.has_feature("editor"):
		return ProjectSettings.globalize_path("res://").path_join("../bridge").simplify_path()
	# game/run and export binaries use the same sibling bridge layout.
	return OS.get_executable_path().get_base_dir().path_join("../bridge").simplify_path()


func _process(_delta: float) -> void:
	if _storage_fault:
		return
	if _child_pid < 1 or not OS.is_process_running(_child_pid):
		var was_ready: bool = not _url.is_empty()
		_stop_child()
		_set_status("error", "Yayın köprüsü %s. Tekrar Bağlan’a basın." % ("kapandı" if was_ready else "başlatılamadı"))
		return
	var now: float = Time.get_ticks_msec() / 1000.0
	if now < _next_poll or _busy or page_commit_in_progress:
		return
	_next_poll = now + POLL_SECONDS
	if _url.is_empty():
		_read_descriptor()
		if _url.is_empty() and Time.get_ticks_msec() - _started_at > 20000:
			_stop_child()
			_set_status("error", "Yayın köprüsü zaman aşımına uğradı.")
		return
	if _command_busy:
		return
	if _bridge_mode_revision != _mode_revision:
		_sync_game_mode()
		return
	_busy = true
	_poll_intent = _intent
	_poll_mode_revision = _mode_revision
	var feed := "/siege/events" if _team_mode and not _gift_notices else "/state"
	var route: String = feed + "?after=%d" % _cursor
	if portrait_updated.has_connections():
		route += "&portraitAfter=%d" % _portrait_cursor
	if not _session.is_empty():
		route += "&sessionId=" + _session.uri_encode()
	if portrait_updated.has_connections() and not _portrait_session.is_empty():
		route += "&portraitSessionId=" + _portrait_session.uri_encode()
	if _poll.request(_url + route, PackedStringArray(["Authorization: Bearer " + _token])) != OK:
		_busy = false
		_set_status("error", "Yayın köprüsüne ulaşılamadı; yeniden deneniyor.")
	_drain_portraits()


func _read_descriptor() -> void:
	if not FileAccess.file_exists(_descriptor):
		return
	var packet: Variant = JSON.parse_string(FileAccess.get_file_as_string(_descriptor))
	if not packet is Dictionary or packet.get("gameId") != GAME_ID or packet.get("schemaVersion") != 1:
		return
	if int(packet.get("pid", -1)) != _child_pid or int(packet.get("parentPid", -1)) != OS.get_process_id():
		return
	var address: String = str(packet.get("url", ""))
	var pattern: RegEx = RegEx.new()
	pattern.compile("^http://127\\.0\\.0\\.1:([0-9]{1,5})$")
	var match_result: RegExMatch = pattern.search(address)
	var secret: String = str(packet.get("token", ""))
	if match_result == null or not secret.is_valid_hex_number() or secret.length() != 64:
		return
	if int(match_result.get_string(1)) < 1 or int(match_result.get_string(1)) > 65535:
		return
	_url = address
	_token = secret


func _polled(result: int, code: int, _headers: PackedStringArray, body: PackedByteArray) -> void:
	_busy = false
	if _url.is_empty() or _storage_fault:
		return
	if _poll_intent != _intent or _command_busy:
		return
	var mode_revision: int = _mode_revision
	if _poll_mode_revision != mode_revision or _bridge_mode_revision != mode_revision:
		return
	if code == 401:
		_stop_child()
		_set_status("error", "Yayın köprüsü oturumu geçersiz. Tekrar Bağlan’a basın.")
		return
	if code == 409:
		# A replacement journal has a new UUID. Its first page is read without ack.
		_session = ""
		_cursor = 0
		return
	if result != HTTPRequest.RESULT_SUCCESS or code != 200:
		_set_status("error", "Yayın köprüsüne ulaşılamadı; yeniden deneniyor.")
		return
	var packet: Variant = JSON.parse_string(body.get_string_from_utf8())
	if not packet is Dictionary or packet.get("schemaVersion") != 1 or not packet.get("status") is Dictionary or not packet.get("events") is Array:
		_set_status("error", "Yayın köprüsü yanıtı okunamadı.")
		return
	if packet.get("teamMode", false) != _team_mode:
		_bridge_mode_revision = -1
		return
	var incoming: String = str(packet.get("sessionId", ""))
	if incoming.is_empty():
		return
	var previous_session: String = _session
	var previous_cursor: int = _cursor
	for row: Variant in packet.events:
		if not row is Dictionary or not row.get("value") is Dictionary:
			return
	if incoming != _session:
		_session = incoming
		_cursor = 0
	# The first confirmed siege batch may already contain a like or follow.
	# Admit the room before emitting its events, not after committing the page.
	var announce_first: bool = _team_mode and not _gift_notices and packet.status.get("status") == "connected"
	if announce_first:
		_apply_reply_status(packet)
	var has_events: bool = not packet.events.is_empty()
	var donors: Dictionary = {}
	if _gift_notices and packet.get("supportNotices") is Array:
		for donor: Variant in packet.supportNotices:
			if donor is Dictionary and donor.get("eventId") is String:
				donors[donor.eventId] = donor
	if has_events:
		event_page_started.emit()
	for row: Variant in packet.events:
		if _mode_revision != mode_revision:
			break
		var sequence: int = int(row.get("seq", 0))
		if sequence <= _cursor:
			continue
		var value: Dictionary = row.value
		# Empty slots from the other mode still advance the journal cursor.
		if value.get("type") == "gift_effect":
			var sender: Dictionary = donors.get(value.get("eventId"), {})
			if not sender.is_empty():
				_queue_portrait(sender)
				support_notice.emit(sender)
			_emit_gift_effect(value)
		elif str(value.get("type", "")) in ["chat", "like", "follow", "share", "member", "subscribe", "viewer"]:
			var event: Dictionary = value.duplicate(true)
			event["liveSessionId"] = _session
			event["liveRoomId"] = str(packet.status.get("roomId", packet.status.get("room_id", "")))
			live_event.emit(event)
		_cursor = sequence
	if has_events:
		event_page_finished.emit()
	# Write one receipt batch before confirming the poll to the sidecar.
	var cursor_changed: bool = _session != previous_session or _cursor != previous_cursor
	if cursor_changed and commit_live_page.is_valid():
		page_commit_in_progress = true
		var committed: bool = await commit_live_page.call()
		page_commit_in_progress = false
		if not committed:
			_session = previous_session
			_cursor = previous_cursor
			_set_status("error", "Yayın kaydı yazılamadı; olaylar yeniden denenecek.")
			return
	if cursor_changed and not _save_cursor():
		_storage_fault = true
		_set_status("error", "Olay imleci kaydedilemedi; yeni onay durduruldu.")
		return
	if _mode_revision != mode_revision:
		return
	if portrait_updated.has_connections() and packet.get("portraitUpdates") is Array:
		_portrait_session = str(packet.get("portraitSessionId", ""))
		_portrait_cursor = int(packet.get("portraitCursor", 0))
		for row: Variant in packet.portraitUpdates:
			if row is Dictionary:
				_queue_portrait(row)
	if not announce_first:
		_apply_reply_status(packet)
	_drain_portraits()


func _emit_gift_effect(value: Dictionary) -> void:
	var gift_id: Variant = value.get("giftId")
	var event_id: Variant = value.get("eventId")
	var count: Variant = value.get("repeatCount")
	if value.size() != (4 if _team_mode else 5) or not gift_id is String or not event_id is String:
		return
	if _gift_id_pattern.search(gift_id) == null or _effect_id_pattern.search(event_id) == null:
		return
	# Godot decodes JSON numbers as floats. Never round a fractional delta.
	if not (count is int or count is float):
		return
	if not (count >= 1 and count <= 9007199254740991 and count == int(count)):
		return
	var event: Dictionary = {"type": "gift_effect", "giftId": gift_id, "repeatCount": int(count), "eventId": event_id}
	if not _team_mode:
		var route_key: Variant = value.get("routeKey")
		if not route_key is String or _effect_id_pattern.search(route_key) == null:
			return
		event["routeKey"] = route_key
	live_event.emit(event)


func _sync_game_mode() -> void:
	var generation: int = _intent
	var reply: Dictionary = await _request_command("/game-mode", {}, generation)
	if generation == _intent and reply.has("error"):
		_next_poll = Time.get_ticks_msec() / 1000.0 + 1.0
		_apply_reply_status(reply)


func _request_command(route: String, payload: Dictionary, generation: int) -> Dictionary:
	# Keep POST actions in user order; a late connect cannot undo disconnect.
	while _command_busy and generation == _intent:
		await get_tree().process_frame
	if generation != _intent:
		return {"error": "Bağlantı isteği iptal edildi."}
	if _url.is_empty():
		return {"error": str(_status.message)}
	var mode_revision: int = _mode_revision
	var sets_mode: bool = route == "/connect" or route == "/game-mode"
	if sets_mode:
		payload["teamMode"] = _team_mode
		payload["supportNotices"] = _gift_notices and support_notice.has_connections()
	_command_busy = true
	var reply: Dictionary = await _request_json(route, payload)
	_command_busy = false
	if sets_mode and generation == _intent and not reply.has("error"):
		if reply.get("schemaVersion") != 1 or reply.get("teamMode") != payload.teamMode:
			return {"error": "Yayın köprüsü oyun modunu doğrulayamadı."}
		_bridge_mode_revision = mode_revision
	return reply


func _request_json(route: String, payload: Dictionary) -> Dictionary:
	var request: HTTPRequest = HTTPRequest.new()
	request.timeout = 12.0
	request.body_size_limit = 2 * 1024 * 1024
	add_child(request)
	var error: Error = request.request(_url + route, PackedStringArray([
		"Authorization: Bearer " + _token, "Content-Type: application/json"
	]), HTTPClient.METHOD_POST, JSON.stringify(payload))
	if error != OK:
		request.queue_free()
		return {"error": "Yayın isteği başlatılamadı."}
	var response: Array = await request.request_completed
	request.queue_free()
	if response[0] == HTTPRequest.RESULT_TIMEOUT:
		return {"error": "Yayın köprüsü yanıt vermedi. Tekrar Bağlan’a basın."}
	if response[0] != HTTPRequest.RESULT_SUCCESS:
		return {"error": "Yayın köprüsüne ulaşılamadı. Tekrar Bağlan’a basın."}
	var parsed: Variant = JSON.parse_string(response[3].get_string_from_utf8())
	return parsed if parsed is Dictionary else {"error": "Yayın yanıtı okunamadı."}


func _apply_reply_status(reply: Dictionary) -> void:
	if reply.get("status") is Dictionary:
		_status = reply.status.duplicate(true)
		status_changed.emit(get_status())
	elif reply.has("error"):
		_set_status("error", str(reply.error))


func _set_status(state: String, message: String) -> void:
	_status = {"status": state, "message": message,
		"username": "" if state == "disconnected" else str(_status.get("username", ""))}
	status_changed.emit(get_status())


func _load_cursor() -> void:
	var file: String = _profile.path_join("cursor.json")
	if not FileAccess.file_exists(file):
		return
	var saved: Variant = JSON.parse_string(FileAccess.get_file_as_string(file))
	if saved is Dictionary and saved.get("schemaVersion") == 1 and saved.get("gameId") == GAME_ID:
		_session = str(saved.get("sessionId", ""))
		_cursor = maxi(0, int(saved.get("cursor", 0)))


func _save_cursor() -> bool:
	var file: String = _profile.path_join("cursor.json")
	var temporary: String = file + ".%d.tmp" % OS.get_process_id()
	var handle: FileAccess = FileAccess.open(temporary, FileAccess.WRITE)
	if handle == null:
		return false
	handle.store_string(JSON.stringify({
		"schemaVersion": 1, "gameId": GAME_ID, "sessionId": _session, "cursor": _cursor
	}))
	handle.flush()
	var error: Error = handle.get_error()
	handle.close()
	return error == OK and DirAccess.rename_absolute(temporary, file) == OK


# Portrait updates cover new downloads. A cached image may predate our cursor.
func request_support_portrait(username: String) -> void:
	if not _team_mode or _url.is_empty() or not portrait_updated.has_connections(): return
	_queue_portrait({"username": username})


func _queue_portrait(data: Dictionary) -> void:
	var username: String = str(data.get("username", ""))
	var pattern: RegEx = RegEx.new()
	pattern.compile("^[a-z0-9_.]{1,64}$")
	if pattern.search(username) == null:
		return
	if _portrait_queue.size() < MAX_PORTRAITS or _portrait_queue.has(username):
		_portrait_queue[username] = data.duplicate(true)


func _drain_portraits() -> void:
	while _portrait_jobs < 2 and not _portrait_queue.is_empty() and not _url.is_empty():
		var username: String = str(_portrait_queue.keys()[0])
		var data: Dictionary = _portrait_queue[username]
		_portrait_queue.erase(username)
		_portrait_jobs += 1
		_fetch_portrait(data)


func _fetch_portrait(data: Dictionary) -> void:
	var request: HTTPRequest = HTTPRequest.new()
	request.timeout = 4.0
	request.body_size_limit = 4 * 1024 * 1024
	add_child(request)
	var username: String = str(data.username)
	var error: Error = request.request(_url + "/portrait/" + username.uri_encode(),
		PackedStringArray(["Authorization: Bearer " + _token]))
	if error == OK:
		var response: Array = await request.request_completed
		if response[0] == HTTPRequest.RESULT_SUCCESS and response[1] == 200:
			_publish_portrait(username, response[3])
	request.queue_free()
	_portrait_jobs -= 1
	_drain_portraits()


func _publish_portrait(username: String, bytes: PackedByteArray) -> void:
	var image: Image = Image.new()
	var error: Error = ERR_FILE_UNRECOGNIZED
	if bytes.size() > 8 and bytes.slice(0, 8).hex_encode() == "89504e470d0a1a0a":
		error = image.load_png_from_buffer(bytes)
	elif bytes.size() > 2 and bytes[0] == 255 and bytes[1] == 216:
		error = image.load_jpg_from_buffer(bytes)
	elif bytes.size() > 12 and bytes.slice(0, 4).get_string_from_ascii() == "RIFF" and bytes.slice(8, 12).get_string_from_ascii() == "WEBP":
		error = image.load_webp_from_buffer(bytes)
	if error != OK or image.is_empty() or image.is_compressed():
		return
	var short_side: int = mini(image.get_width(), image.get_height())
	if image.get_width() > 8192 or image.get_height() > 8192 or image.get_width() * image.get_height() > 16777216:
		return
	if short_side < int(_portrait_best.get(username, 0)):
		return
	var digest: HashingContext = HashingContext.new()
	digest.start(HashingContext.HASH_SHA256)
	digest.update(bytes)
	var version: String = digest.finish().hex_encode()
	if not _textures.has(version):
		image.generate_mipmaps()
		_textures[version] = ImageTexture.create_from_image(image)
		if _textures.size() > MAX_PORTRAITS:
			_textures.erase(_textures.keys()[0])
	_portrait_best[username] = short_side
	if _portrait_best.size() > 1500:
		_portrait_best.erase(_portrait_best.keys()[0])
	portrait_updated.emit({"username": username, "texture": _textures[version],
		"qualityVersion": version, "width": image.get_width(), "height": image.get_height(),
		"shortSide": short_side, "hd": short_side >= 512})


func _stop_child() -> void:
	_owner.stop()
	if _poll != null:
		_poll.cancel_request()
	_busy = false
	if _child_pid > 0 and OS.is_process_running(_child_pid):
		OS.kill(_child_pid)
	# Do not delete a descriptor written by a different process.
	if not _descriptor.is_empty() and FileAccess.file_exists(_descriptor):
		var saved: Variant = JSON.parse_string(FileAccess.get_file_as_string(_descriptor))
		if saved is Dictionary and int(saved.get("pid", -1)) == _child_pid:
			DirAccess.remove_absolute(_descriptor)
	_child_pid = -1
	_url = ""
	_token = ""
	set_process(false)


func _exit_tree() -> void:
	_intent += 1
	_stop_child()
