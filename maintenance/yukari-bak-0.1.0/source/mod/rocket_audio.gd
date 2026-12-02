extends RefCounted
## Original deterministic air/noise synthesis. No recordings or selected samples.
## Main owns launch() on Atış; RocketPool owns trail()/impact() on Efekt.

const RATE: int = 22050
static var _launch: AudioStreamWAV
static var _impact: AudioStreamWAV
static var _trail: AudioStreamWAV

static func launch() -> AudioStreamWAV:
	if _launch == null:
		_launch = _synthesize(0)
	return _launch

static func impact() -> AudioStreamWAV:
	if _impact == null:
		_impact = _synthesize(1)
	return _impact

static func trail() -> AudioStreamWAV:
	if _trail == null:
		_trail = _synthesize(2)
	return _trail

static func _synthesize(kind: int) -> AudioStreamWAV:
	var duration: float = [0.58, 0.90, 0.40][kind]
	var frames: int = int(duration * RATE)
	var bytes: PackedByteArray = PackedByteArray()
	bytes.resize(frames * 2)
	var rng: RandomNumberGenerator = RandomNumberGenerator.new()
	rng.seed = 0x715A + kind * 379
	var low: float = 0.0
	var body: float = 0.0
	var mid: float = 0.0
	for index in range(frames):
		var time: float = float(index) / RATE
		var phase: float = float(index) / (frames - 1)
		var noise: float = rng.randf_range(-1.0, 1.0)
		low = lerpf(low, noise, 0.16 if kind == 1 else 0.28)
		body = lerpf(body, noise, 0.025)
		mid = lerpf(mid, noise, 0.055)
		var envelope: float
		var sample: float
		if kind == 0:
			envelope = (1.0 - exp(-time * 100.0)) * pow(1.0 - phase, 1.6)
			var pressure: float = sin(TAU * (105.0 * time - 42.0 * time * time)) * exp(-time * 17.0)
			var whistle: float = sin(TAU * (390.0 * time - 155.0 * time * time)) * exp(-time * 6.0)
			# Rounded air pressure, a short toy-motor chirp and a longer airy tail.
			sample = (low * 0.92 + mid * 0.22 + body * 0.35 + pressure * 0.28 + whistle * 0.035) * envelope
		elif kind == 1:
			envelope = (1.0 - exp(-time * 170.0)) * exp(-time * 4.5) * pow(1.0 - phase, 1.3)
			var puff: float = sin(TAU * (78.0 * time - 26.0 * time * time)) * exp(-time * 8.5)
			var air_release: float = (1.0 - exp(-time * 25.0)) * exp(-time * 3.0)
			# Quiet staggered rubber flutter suggests many balloons without a
			# per-balloon sound loop or a hard/gunshot-like transient.
			var flutter: float = 0.0
			for onset in [0.045, 0.10, 0.17]:
				var elapsed: float = maxf(0.0, time - onset)
				flutter += (1.0 - exp(-elapsed * 220.0)) * exp(-elapsed * 48.0)
			sample = (low * 0.95 + mid * 0.4 + body * 0.65 + puff * 0.6 + (noise - low) * flutter * 0.08) * envelope
			sample += low * air_release * 0.25 * pow(1.0 - phase, 1.5)
		else:
			envelope = smoothstep(0.0, 0.06, phase) * (1.0 - smoothstep(0.94, 1.0, phase))
			var motor: float = 0.88 + 0.12 * sin(TAU * time * 15.0)
			sample = (low * 0.42 + mid * 0.18 + body * 0.25) * envelope * motor
		bytes.encode_s16(index * 2, roundi(tanh(sample) * 29000.0))
	var stream: AudioStreamWAV = AudioStreamWAV.new()
	stream.resource_name = ["Original toy rocket air launch", "Original toy balloon air burst", "Original soft rocket exhaust loop"][kind]
	stream.format = AudioStreamWAV.FORMAT_16_BITS
	stream.mix_rate = RATE
	stream.stereo = false
	stream.data = bytes
	if kind == 2:
		stream.loop_mode = AudioStreamWAV.LOOP_FORWARD
		stream.loop_begin = 0
		stream.loop_end = frames
	return stream
