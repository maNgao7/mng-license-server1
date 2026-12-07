using System;
using System.Collections;
using System.Collections.Generic;
using System.IO;
using System.Security.Cryptography;
using System.Text;
using System.Threading.Tasks;
using UnityEngine;
using UnityEngine.Networking;

namespace TikMnG.Market {
 // Presentation only. URLs already normalized by the existing LIVE bridge
 // still pass the same HTTPS/CDN policy here; no identity or LIVE owner logic.
 internal sealed class MarketAvatarCache : MonoBehaviour {
  const int Capacity = 16, MaxBytes = 2 * 1024 * 1024, MaxSide = 4096, CachedSide = 512, MaxActive = 2;
  const float RetrySeconds = 30f;
  static readonly string[] Hosts = { "tiktokcdn.com", "tiktokcdn-us.com", "tiktokcdn-eu.com", "byteoversea.com", "ibytedtos.com", "muscdn.com", "tiktok.com" };
  sealed class Entry {
   internal string Key, Url;
   internal Texture2D Texture;
   internal bool Loading;
   internal float RetryAt;
   internal long Used;
   internal long HttpStatus;
   internal int ResponseBytes;
   internal string Failure = "", RequestResult = "", UnityError = "", ContentType = "", Format = "", Magic = "";
  }
  // A streaming hard cap: never let DownloadHandlerBuffer/Texture allocate an
  // unbounded response before checking its size or decoded dimensions.
  sealed class LimitedDownload : DownloadHandlerScript {
   internal readonly MemoryStream Bytes = new MemoryStream();
   internal bool TooLarge;
   internal LimitedDownload() : base(new byte[16384]) { }
   protected override bool ReceiveData(byte[] data, int count) {
    if (data == null || count < 0 || count > data.Length || Bytes.Length + count > MaxBytes) { TooLarge = true; return false; }
    Bytes.Write(data, 0, count);
    return true;
   }
  }
  readonly Dictionary<string, Entry> entries = new Dictionary<string, Entry>();
  readonly Queue<Entry> pending = new Queue<Entry>();
  readonly HashSet<UnityWebRequest> requests = new HashSet<UnityWebRequest>();
  readonly object diskLock = new object();
  string root, lastError = "";
  int active, downloaded, diskHits, failures, rejected, qaInstalled;
  long clock;
  bool initialized, destroying;

  internal void Initialize(string dataRoot) {
   if (initialized) return;
   if (String.IsNullOrEmpty(dataRoot)) throw new ArgumentException("Portrait data root is missing.");
   root = Path.Combine(Path.GetFullPath(dataRoot), "portraits");
   // Directory I/O and image reads/writes happen in the bounded worker jobs.
   initialized = true;
  }
  internal void Prefetch(string url) {
   if (!initialized || destroying) return;
   string clean;
   if (!Allowed(url, out clean)) { rejected++; return; }
   string key = Key(clean);
   Entry entry;
   if (!entries.TryGetValue(key, out entry)) {
    if (!MakeRoom()) return;
    entry = new Entry { Key = key, Url = clean };
    entries.Add(key, entry);
   }
   entry.Used = ++clock;
   if (entry.Texture != null || entry.Loading || Time.unscaledTime < entry.RetryAt) return;
   entry.Loading = true;
   pending.Enqueue(entry);
  }
  // Borrowed texture: consumers retaining it across frames must Instantiate
  // their own copy. An LRU replacement or component destruction owns Destroy.
  internal Texture2D Get(string url) {
   string clean;
   if (!initialized || destroying || !Allowed(url, out clean)) return null;
   Entry entry;
   if (!entries.TryGetValue(Key(clean), out entry) || entry.Texture == null) return null;
   entry.Used = ++clock;
   return entry.Texture;
  }
  internal object Diagnostics {
   get {
    int textures = 0,maxCachedWidth=0,maxCachedHeight=0;
    var attempts = new List<object>();
    foreach (var entry in entries.Values) if (entry.Texture != null){textures++;maxCachedWidth=Math.Max(maxCachedWidth,entry.Texture.width);maxCachedHeight=Math.Max(maxCachedHeight,entry.Texture.height);}
    foreach (var entry in entries.Values) if (entry.RequestResult.Length > 0 || entry.Failure.Length > 0) attempts.Add(new {
     key = entry.Key.Substring(0, 12), loading = entry.Loading, httpStatus = entry.HttpStatus,
     requestResult = entry.RequestResult, unityError = entry.UnityError, contentType = entry.ContentType,
     bytes = entry.ResponseBytes, format = entry.Format, magic = entry.Magic, error = entry.Failure });
    return new { initialized = initialized, textures = textures, entries = entries.Count,
     queued = pending.Count, inFlight = active, capacity = Capacity, maxBytes = MaxBytes,
     maxSide = MaxSide, cachedSide = CachedSide, timeoutSeconds = 4, retrySeconds = RetrySeconds,
     downloads = downloaded, diskHits = diskHits, failures = failures, rejected = rejected,
     qaInstalled = qaInstalled,maxCachedWidth=maxCachedWidth,maxCachedHeight=maxCachedHeight,
     attempts = attempts.ToArray(), error = lastError };
   }
  }
  internal void InstallQaPortrait(string url, byte[] bytes) {
   if (Environment.GetEnvironmentVariable("MARKET_QA") != "1") throw new InvalidOperationException("Portrait fixture requires MARKET_QA=1.");
   string clean;
   if (!initialized || destroying) throw new InvalidOperationException("Portrait cache is not initialized.");
   if (!Allowed(url, out clean)) throw new ArgumentException("Portrait fixture URL is invalid.");
   string key = Key(clean);
   Entry entry;
   if (entries.TryGetValue(key, out entry) && entry.Loading) throw new InvalidOperationException("Portrait fixture is loading.");
   Texture2D texture = Decode(bytes);
   if (texture == null) throw new ArgumentException("Portrait fixture image is invalid.");
   if (entry == null) {
    if (!MakeRoom()) { Destroy(texture); throw new InvalidOperationException("Portrait cache is busy."); }
    entry = new Entry { Key = key, Url = clean };
    entries.Add(key, entry);
   }
   if (entry.Texture != null) Destroy(entry.Texture);
   entry.Texture = texture; entry.Used = ++clock; entry.RetryAt = 0;
   qaInstalled++;
  }
  void Update() {
   while (!destroying && active < MaxActive && pending.Count > 0) {
    var entry = pending.Dequeue(); active++;
    StartCoroutine(Load(entry));
   }
  }
  bool MakeRoom() {
   if (entries.Count < Capacity) return true;
   Entry oldest = null;
   foreach (var entry in entries.Values) if (!entry.Loading && (oldest == null || entry.Used < oldest.Used)) oldest = entry;
   if (oldest == null) return false;
   entries.Remove(oldest.Key);
   if (oldest.Texture != null) Destroy(oldest.Texture);
   return true;
  }
  IEnumerator Load(Entry entry) {
   bool success = false;
   string failure = "portrait-unavailable";
   UnityWebRequest request = null;
   LimitedDownload handler = null;
   try {
    string file = Path.Combine(root, entry.Key + ".img");
    var reading = Task.Run(delegate { return ReadFile(file); });
    while (!reading.IsCompleted) yield return null;
    byte[] bytes = reading.IsFaulted || reading.IsCanceled ? null : reading.Result;
    // Observe worker errors without publishing signed URLs or local paths.
    if (reading.IsFaulted) { var ignored = reading.Exception; }
    if (bytes != null) {
     entry.Texture = Decode(bytes);
     if (entry.Texture != null) { diskHits++; success = true; yield break; }
    }
    handler = new LimitedDownload();
    entry.HttpStatus = 0; entry.ResponseBytes = 0;
    entry.Failure = entry.RequestResult = entry.UnityError = entry.ContentType = entry.Format = entry.Magic = "";
    request = new UnityWebRequest(entry.Url, "GET", handler, null);
    request.timeout = 4; request.redirectLimit = 0;
    request.SetRequestHeader("Accept", "image/png,image/jpeg");
    requests.Add(request);
    var operation = request.SendWebRequest();
    float deadline = Time.realtimeSinceStartup + 4f;
    while (!operation.isDone && Time.realtimeSinceStartup < deadline) yield return null;
    bool timedOut = !operation.isDone;
    if (timedOut) request.Abort();
    entry.HttpStatus = request.responseCode;
    entry.RequestResult = request.result.ToString();
    entry.UnityError = SafeRequestError(request.error);
    entry.ContentType = SafeContentType(request.GetResponseHeader("Content-Type"));
    entry.ResponseBytes = (int)handler.Bytes.Length;
    bytes = handler.Bytes.ToArray();
    entry.Format = ImageFormat(bytes); entry.Magic = Magic(bytes);
    if (handler.TooLarge) { failure = "portrait-size"; yield break; }
    if (timedOut) { failure = "portrait-timeout"; yield break; }
    if (request.responseCode != 200) { failure = request.responseCode == 0 ? "portrait-transport" : "portrait-http-" + request.responseCode; yield break; }
    if (request.result != UnityWebRequest.Result.Success) { failure = "portrait-request-" + entry.RequestResult; yield break; }
    if (entry.Format == "webp") {
     // The existing LIVE owner prepares a bounded PNG in parallel with command
     // delivery. Unity cannot decode WebP; never block the action or main thread.
     float convertedDeadline = Time.realtimeSinceStartup + 2f;
     while (!destroying && Time.realtimeSinceStartup < convertedDeadline) {
      var converted = Task.Run(delegate { return ReadFile(file); });
      while (!converted.IsCompleted) yield return null;
      if (converted.IsFaulted) { var ignored = converted.Exception; }
      byte[] png = converted.IsFaulted || converted.IsCanceled ? null : converted.Result;
      if (png != null) {
       entry.Texture = Decode(png);
       if (entry.Texture != null) { success = true; diskHits++; entry.Failure = ""; lastError = ""; yield break; }
      }
      yield return new WaitForSecondsRealtime(.1f);
     }
     failure = "portrait-webp-conversion-pending"; yield break;
    }
    if (entry.Format != "png" && entry.Format != "jpeg") { failure = "portrait-format-" + entry.Format; yield break; }
    int imageWidth, imageHeight;
    if (!Dimensions(bytes, out imageWidth, out imageHeight)) { failure = "portrait-header-or-bounds"; yield break; }
    entry.Texture = Decode(bytes);
    if (entry.Texture == null) { failure = "portrait-unity-decode"; yield break; }
    success = true; downloaded++;
    entry.Failure = ""; lastError = "";
    var writing = Task.Run(delegate { return WriteFile(file, bytes); });
    while (!writing.IsCompleted) yield return null;
    if (writing.IsFaulted) { var ignored = writing.Exception; lastError = "portrait-disk-write"; }
    else if (!writing.IsCanceled && !writing.Result) lastError = "portrait-disk-write";
   } finally {
    if (request != null) { requests.Remove(request); request.Dispose(); }
    if (handler != null) handler.Bytes.Dispose();
    entry.Loading = false; active--;
    if (!success && !destroying) { entry.RetryAt = Time.unscaledTime + RetrySeconds; failures++; entry.Failure = failure; lastError = failure; }
   }
  }
  // Return categories only: Unity transport errors and HTTP response headers
  // can include signed URLs. Never expose those strings, redirects or bodies.
  static string SafeRequestError(string value) {
   if (String.IsNullOrEmpty(value)) return "";
   string lower = value.ToLowerInvariant();
   if (lower.Contains("timed out") || lower.Contains("timeout")) return "timeout";
   if (lower.Contains("certificate") || lower.Contains("ssl") || lower.Contains("tls")) return "tls-certificate";
   if (lower.Contains("resolve")) return "dns";
   if (lower.Contains("redirect")) return "redirect";
   if (lower.Contains("abort")) return "aborted";
   if (lower.Contains("connect")) return "connection";
   if (lower.Contains("403") || lower.Contains("forbidden")) return "http-forbidden";
   if (lower.Contains("404") || lower.Contains("not found")) return "http-not-found";
   if (lower.Contains("http")) return "http-error";
   if (lower.Contains("data") || lower.Contains("handler")) return "data-processing";
   return "request-error";
  }
  static string SafeContentType(string value) {
   if (String.IsNullOrEmpty(value)) return "";
   string media = value.Split(';')[0].Trim().ToLowerInvariant();
   switch (media) {
    case "image/png": case "image/jpeg": case "image/jpg": case "image/webp": case "image/gif":
    case "image/avif": case "image/heic": case "image/heif": case "application/octet-stream":
    case "text/html": case "text/plain": case "application/json": return media;
    default: return "other";
   }
  }
  static string ImageFormat(byte[] bytes) {
   if (bytes == null || bytes.Length == 0) return "empty";
   if (bytes.Length >= 8 && bytes[0] == 137 && bytes[1] == 80 && bytes[2] == 78 && bytes[3] == 71 && bytes[4] == 13 && bytes[5] == 10 && bytes[6] == 26 && bytes[7] == 10) return "png";
   if (bytes.Length >= 3 && bytes[0] == 255 && bytes[1] == 216 && bytes[2] == 255) return "jpeg";
   if (bytes.Length >= 12 && bytes[0] == 82 && bytes[1] == 73 && bytes[2] == 70 && bytes[3] == 70 && bytes[8] == 87 && bytes[9] == 69 && bytes[10] == 66 && bytes[11] == 80) return "webp";
   if (bytes.Length >= 6 && bytes[0] == 71 && bytes[1] == 73 && bytes[2] == 70 && bytes[3] == 56 && (bytes[4] == 55 || bytes[4] == 57) && bytes[5] == 97) return "gif";
   if (bytes.Length >= 12 && bytes[4] == 102 && bytes[5] == 116 && bytes[6] == 121 && bytes[7] == 112) return "isobmff";
   if (bytes[0] == 60) return "html-or-xml";
   return "unknown";
  }
  static string Magic(byte[] bytes) {
   if (bytes == null) return "";
   // Only image signatures go to diagnostics; error pages can begin with PII.
   string format = ImageFormat(bytes);
   if (format != "png" && format != "jpeg" && format != "webp" && format != "gif" && format != "isobmff") return "";
   var text = new StringBuilder(32);
   for (int i = 0; i < Math.Min(16, bytes.Length); i++) text.Append(bytes[i].ToString("x2"));
   return text.ToString();
  }
  static byte[] ReadFile(string file) {
   try {
    using (var stream = new FileStream(file, FileMode.Open, FileAccess.Read, FileShare.Read)) {
     if (stream.Length < 1 || stream.Length > MaxBytes) return null;
     var bytes = new byte[(int)stream.Length]; int read = 0;
     while (read < bytes.Length) { int n = stream.Read(bytes, read, bytes.Length - read); if (n == 0) return null; read += n; }
     return bytes;
    }
   } catch (IOException) { return null; } catch (UnauthorizedAccessException) { return null; }
  }
  bool WriteFile(string file, byte[] bytes) {
   string temporary = file + ".tmp";
   lock (diskLock) {
    try {
     Directory.CreateDirectory(root);
     // Only this cache's hash-named images are eligible for bounded pruning.
     var files = new List<FileInfo>();
     foreach (string candidate in Directory.GetFiles(root, "*.img")) if (HashName(Path.GetFileNameWithoutExtension(candidate))) files.Add(new FileInfo(candidate));
     files.Sort(delegate(FileInfo a, FileInfo b) { return a.LastWriteTimeUtc.CompareTo(b.LastWriteTimeUtc); });
     int remaining = files.Count;
     foreach (var old in files) { if (remaining < Capacity) break; if (old.FullName == file) continue; old.Delete(); remaining--; }
     File.WriteAllBytes(temporary, bytes);
     if (File.Exists(file)) File.Replace(temporary, file, null); else File.Move(temporary, file);
     return true;
    } catch (IOException) { return false; } catch (UnauthorizedAccessException) { return false; }
    finally { try { if (File.Exists(temporary)) File.Delete(temporary); } catch (IOException) { } catch (UnauthorizedAccessException) { } }
   }
  }
  static bool HashName(string name) {
   if (name.Length != 64) return false;
   foreach (char c in name) if (!(c >= '0' && c <= '9') && !(c >= 'a' && c <= 'f')) return false;
   return true;
  }
  static bool Allowed(string value, out string clean) {
   clean = null;
   if (String.IsNullOrEmpty(value) || value.Length > 2048) return false;
   foreach (char c in value) if (Char.IsControl(c) || Char.IsWhiteSpace(c) || c == '\\') return false;
   Uri uri;
   if (!Uri.TryCreate(value, UriKind.Absolute, out uri) || uri.Scheme != Uri.UriSchemeHttps || !uri.IsDefaultPort || uri.UserInfo.Length != 0 || uri.IsLoopback || uri.Fragment.Length != 0 || uri.HostNameType != UriHostNameType.Dns) return false;
   string host = uri.DnsSafeHost;
   foreach (string suffix in Hosts) if (String.Equals(host, suffix, StringComparison.OrdinalIgnoreCase) || host.EndsWith("." + suffix, StringComparison.OrdinalIgnoreCase)) { clean = uri.AbsoluteUri; return true; }
   return false;
  }
  static string Key(string url) {
   using (var hash = SHA256.Create()) {
    var bytes = hash.ComputeHash(Encoding.UTF8.GetBytes(url));
    var text = new StringBuilder(64);
    foreach (byte b in bytes) text.Append(b.ToString("x2"));
    return text.ToString();
   }
  }
  static bool Dimensions(byte[] bytes, out int width, out int height) {
   width = height = 0;
   if (bytes == null || bytes.Length < 24 || bytes.Length > MaxBytes) return false;
   if (bytes[0] == 137 && bytes[1] == 80 && bytes[2] == 78 && bytes[3] == 71 && bytes[4] == 13 && bytes[5] == 10 && bytes[6] == 26 && bytes[7] == 10) {
    if (bytes.Length < 33 || Big32(bytes, 8) != 13 || bytes[12] != 73 || bytes[13] != 72 || bytes[14] != 68 || bytes[15] != 82) return false;
    uint w = Big32(bytes, 16), h = Big32(bytes, 20);
    if (w == 0 || h == 0 || w > MaxSide || h > MaxSide) return false;
    width = (int)w; height = (int)h; return true;
   }
   if (bytes[0] != 255 || bytes[1] != 216) return false;
   int offset = 2;
   while (offset + 3 < bytes.Length) {
    if (bytes[offset++] != 255) return false;
    while (offset < bytes.Length && bytes[offset] == 255) offset++;
    if (offset >= bytes.Length) return false;
    int marker = bytes[offset++];
    if (marker == 217 || marker == 218) return false;
    if (marker == 0 || marker == 216) return false;
    if (marker == 1 || marker >= 208 && marker <= 215) continue;
    if (offset + 1 >= bytes.Length) return false;
    int length = (bytes[offset] << 8) | bytes[offset + 1];
    if (length < 2 || length > bytes.Length - offset) return false;
    if (marker == 192 || marker == 193 || marker == 194) {
     if (length < 8) return false;
     height = (bytes[offset + 3] << 8) | bytes[offset + 4];
     width = (bytes[offset + 5] << 8) | bytes[offset + 6];
     return width > 0 && height > 0 && width <= MaxSide && height <= MaxSide;
    }
    // Reject other SOF encodings before a later marker could disguise bounds.
    if (marker >= 192 && marker <= 207 && marker != 196 && marker != 200 && marker != 204) return false;
    offset += length;
   }
   return false;
  }
  static uint Big32(byte[] bytes, int offset) {
   return ((uint)bytes[offset] << 24) | ((uint)bytes[offset + 1] << 16) | ((uint)bytes[offset + 2] << 8) | bytes[offset + 3];
  }
  static Texture2D Decode(byte[] bytes) {
   int width, height;
   if (!Dimensions(bytes, out width, out height)) return null;
   Texture2D texture = null;
   try {
    texture = new Texture2D(2, 2, TextureFormat.RGBA32, false);
    if (ImageConversion.LoadImage(texture, bytes, false) && texture.width == width && texture.height == height) {
     if(width>CachedSide||height>CachedSide){
      float scale=(float)CachedSide/Math.Max(width,height);int targetWidth=Math.Max(1,(int)Math.Round(width*scale)),targetHeight=Math.Max(1,(int)Math.Round(height*scale));
      var temporary=RenderTexture.GetTemporary(targetWidth,targetHeight,0,RenderTextureFormat.ARGB32);var previous=RenderTexture.active;Texture2D resized=null;
      try{Graphics.Blit(texture,temporary);RenderTexture.active=temporary;resized=new Texture2D(targetWidth,targetHeight,TextureFormat.RGBA32,false);resized.ReadPixels(new Rect(0,0,targetWidth,targetHeight),0,0);resized.Apply(false,false);Destroy(texture);texture=resized;resized=null;}
      finally{RenderTexture.active=previous;RenderTexture.ReleaseTemporary(temporary);if(resized!=null)Destroy(resized);}
     }
     texture.name = "TikMnG cached portrait"; texture.wrapMode = TextureWrapMode.Clamp;
     return texture;
    }
   } catch (Exception) { }
   if (texture != null) Destroy(texture);
   return null;
  }
  void OnDestroy() {
   destroying = true;
   foreach (var request in requests) request.Abort();
   StopAllCoroutines();
   foreach (var request in requests) request.Dispose();
   requests.Clear(); pending.Clear();
   foreach (var entry in entries.Values) if (entry.Texture != null) Destroy(entry.Texture);
   entries.Clear(); active = 0;
  }
 }
}
