extends FileDialog
## The opaque binary is the supplied PNG, kept raw even in exported PCKs.
signal download_finished(path: String, success: bool)

const SOURCE := "res://mod/art/ready-gift-image.png.bin"

func _ready() -> void:
	title = "Hazır hediye görseli indir"
	file_mode = FileDialog.FILE_MODE_SAVE_FILE
	access = FileDialog.ACCESS_FILESYSTEM
	filters = PackedStringArray(["*.png ; PNG görseli"])
	current_dir = OS.get_system_dir(OS.SYSTEM_DIR_DOWNLOADS)
	current_file = "Yukari-Bak-Hediyeler.png"
	file_selected.connect(_save_image)

func _save_image(path: String) -> bool:
	if not path.to_lower().ends_with(".png"):
		path += ".png"
	var success := _copy_image(path)
	download_finished.emit(path, success)
	return success

func _copy_image(path: String) -> bool:
	var data := FileAccess.get_file_as_bytes(SOURCE)
	if data.is_empty():
		return false
	var temporary := path + ".tmp"
	var file := FileAccess.open(temporary, FileAccess.WRITE)
	if file == null:
		return false
	file.store_buffer(data)
	file.flush()
	var error := file.get_error()
	file.close()
	if error == OK:
		error = DirAccess.rename_absolute(temporary, path)
	if error != OK:
		DirAccess.remove_absolute(temporary)
	return error == OK
