# Local encoder for the promo video: the game page POSTs JPEG frames (piped straight into ffmpeg),
# a few preview stills, and finally a WAV soundtrack which is muxed into the finished MP4.
import json, os, subprocess, sys
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse, parse_qs

FFMPEG, WORK, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
os.makedirs(WORK, exist_ok=True)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
state = {"proc": None, "frames": 0}

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def cors(self):
        self.send_header("Access-Control-Allow-Origin", "http://localhost:8000")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
    def reply(self, obj):
        b = json.dumps(obj).encode()
        self.send_response(200); self.cors(); self.send_header("Content-Type", "application/json"); self.end_headers(); self.wfile.write(b)
    def do_OPTIONS(self):
        self.send_response(204); self.cors(); self.end_headers()
    def do_POST(self):
        u = urlparse(self.path); q = parse_qs(u.query)
        body = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        if u.path == "/start":
            fps = q.get("fps", ["30"])[0]
            state["proc"] = subprocess.Popen([FFMPEG, "-y", "-loglevel", "error", "-f", "image2pipe", "-framerate", fps, "-c:v", "mjpeg", "-i", "-",
                "-vf", "scale=in_range=pc:out_range=tv,format=yuv420p", "-c:v", "libx264", "-preset", "medium", "-crf", "19", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-r", fps, os.path.join(WORK, "video.mp4")], stdin=subprocess.PIPE)
            state["frames"] = 0
            return self.reply({"ok": True})
        if u.path == "/frame":
            state["proc"].stdin.write(body); state["frames"] += 1
            return self.reply({"n": state["frames"]})
        if u.path == "/snap":  # preview still for review
            name = os.path.basename(q.get("name", ["snap.jpg"])[0])
            open(os.path.join(WORK, name), "wb").write(body)
            return self.reply({"saved": name})
        if u.path == "/end":
            p = state["proc"]; p.stdin.close(); code = p.wait()
            return self.reply({"frames": state["frames"], "code": code})
        if u.path == "/audio":
            open(os.path.join(WORK, "audio.wav"), "wb").write(body)
            return self.reply({"bytes": len(body)})
        if u.path == "/mux":
            r = subprocess.run([FFMPEG, "-y", "-loglevel", "error", "-i", os.path.join(WORK, "video.mp4"), "-i", os.path.join(WORK, "audio.wav"),
                "-c:v", "copy", "-c:a", "aac", "-b:a", "192k", "-shortest", "-movflags", "+faststart", OUT], capture_output=True, text=True)
            return self.reply({"code": r.returncode, "err": r.stderr[-800:]})
        self.send_response(404); self.cors(); self.end_headers()

ThreadingHTTPServer(("127.0.0.1", 8765), H).serve_forever()
