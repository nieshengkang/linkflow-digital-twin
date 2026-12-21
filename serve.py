"""Zero-dependency local HTTP server for LINKFLOW Digital Twin (no-store headers + video Range support)."""
import functools
import http.server
import os
import re
import socketserver
import sys
import webbrowser
from threading import Timer

PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 4173
DIST_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "dist")


class RangeNoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        self.send_header("Pragma", "no-cache")
        self.send_header("Accept-Ranges", "bytes")
        super().end_headers()

    def send_head(self):
        path = self.translate_path(self.path)
        if os.path.isdir(path):
            return super().send_head()
        range_header = self.headers.get("Range")
        if range_header and os.path.isfile(path):
            match = re.match(r"bytes=(\d*)-(\d*)", range_header)
            if match:
                file_size = os.path.getsize(path)
                start_s, end_s = match.groups()
                start = int(start_s) if start_s else 0
                end = int(end_s) if end_s else file_size - 1
                end = min(end, file_size - 1)
                if start <= end and start < file_size:
                    f = open(path, "rb")
                    f.seek(start)
                    self.send_response(206)
                    ctype = self.guess_type(path)
                    self.send_header("Content-Type", ctype)
                    self.send_header("Content-Range", f"bytes {start}-{end}/{file_size}")
                    self.send_header("Content-Length", str(end - start + 1))
                    self.end_headers()
                    return _RangeFileWrapper(f, end - start + 1)
        return super().send_head()


class _RangeFileWrapper:
    def __init__(self, f, remaining):
        self._f = f
        self._remaining = remaining

    def read(self, size=-1):
        if self._remaining <= 0:
            return b""
        if size < 0 or size > self._remaining:
            size = self._remaining
        data = self._f.read(size)
        self._remaining -= len(data)
        return data

    def close(self):
        self._f.close()


class ReusableTCPServer(socketserver.TCPServer):
    allow_reuse_address = True


if __name__ == "__main__":
    if not os.path.isdir(DIST_DIR):
        print(f"[ERROR] dist directory not found: {DIST_DIR}. Please run 'npm run build' first.")
        sys.exit(1)
    handler = functools.partial(RangeNoCacheHandler, directory=DIST_DIR)
    with ReusableTCPServer(("0.0.0.0", PORT), handler) as httpd:
        url = f"http://127.0.0.1:{PORT}"
        print(f"LINKFLOW Digital Twin running at {url} (LAN enabled on port {PORT})")
        print("Press Ctrl+C to stop.")
        if "--no-browser" not in sys.argv:
            Timer(0.6, lambda: webbrowser.open(url)).start()
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")
