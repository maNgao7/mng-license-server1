extends Node
## Bounded asynchronous CDN portrait reads. Identity never waits for a picture.
signal portrait_ready(url: String, texture: Texture2D)

const LIMIT := 64
const PENDING_LIMIT := 16
var _cache: Dictionary = {}
var _queue: Array[String] = []
var _active := ""
var _request: HTTPRequest

func _ready() -> void:
	_request = HTTPRequest.new()
	_request.timeout = 4.0
	_request.body_size_limit = 524288
	_request.max_redirects = 2
	_request.use_threads = true
	add_child(_request)
	_request.request_completed.connect(_completed)

static func allowed_url(value: String) -> bool:
	if value.length() > 2048 or not value.begins_with("https://"):
		return false
	var authority := value.trim_prefix("https://").get_slice("/", 0).to_lower()
	if authority.contains("@") or authority.contains(":") or authority.contains("?") or authority.contains("#"):
		return false
	for domain in ["tiktokcdn.com", "tiktokcdn-us.com", "tiktokcdn-eu.com", "ibytedtos.com", "byteoversea.com", "muscdn.com", "tiktok.com"]:
		if authority == domain or authority.ends_with("." + domain):
			return true
	return false

func read(url: String) -> Texture2D:
	if _cache.has(url):
		return _cache[url] as Texture2D
	if allowed_url(url) and url != _active and not _queue.has(url) and _queue.size() < PENDING_LIMIT:
		_queue.append(url)
		_pump()
	return null

func _pump() -> void:
	if not is_instance_valid(_request) or not _active.is_empty() or _queue.is_empty():
		return
	_active = _queue.pop_front()
	if _request.request(_active) != OK:
		_store(null)

func _completed(result: int, status: int, _headers: PackedStringArray, bytes: PackedByteArray) -> void:
	var texture: Texture2D = null
	if result == HTTPRequest.RESULT_SUCCESS and status == 200 and bytes.size() > 12:
		var image := Image.new()
		var error := ERR_FILE_UNRECOGNIZED
		if bytes[0] == 137 and bytes[1] == 80 and bytes[2] == 78 and bytes[3] == 71:
			error = image.load_png_from_buffer(bytes)
		elif bytes[0] == 255 and bytes[1] == 216:
			error = image.load_jpg_from_buffer(bytes)
		elif bytes.slice(0, 4).get_string_from_ascii() == "RIFF" and bytes.slice(8, 12).get_string_from_ascii() == "WEBP":
			error = image.load_webp_from_buffer(bytes)
		if error == OK and image.get_width() <= 4096 and image.get_height() <= 4096:
			image.resize(128, 128, Image.INTERPOLATE_LANCZOS)
			texture = ImageTexture.create_from_image(image)
	_store(texture)

func _store(texture: Texture2D) -> void:
	var completed := _active
	_active = ""
	if _cache.size() >= LIMIT:
		_cache.erase(_cache.keys()[0])
	_cache[completed] = texture
	portrait_ready.emit(completed, texture)
	_pump()

func _exit_tree() -> void:
	if is_instance_valid(_request):
		_request.cancel_request()
