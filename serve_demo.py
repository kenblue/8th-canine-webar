from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import os
import webbrowser


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, format, *args):
        print("[http] " + (format % args))


web_root = Path(__file__).resolve().parent
handler = partial(QuietHandler, directory=str(web_root))
pid_file = web_root / ".8thwall-server.pid"
server = ThreadingHTTPServer(("127.0.0.1", 0), handler)
pid_file.write_text(str(os.getpid()), encoding="ascii")
url = f"http://127.0.0.1:{server.server_address[1]}/"

print(f"8th Wall AR demo: {url}", flush=True)
print("Keep this window open. Press Ctrl+C to stop the server.", flush=True)
webbrowser.open(url)

try:
    server.serve_forever()
except KeyboardInterrupt:
    print("\n8th Wall AR demo server stopped.")
finally:
    server.server_close()
    pid_file.unlink(missing_ok=True)
