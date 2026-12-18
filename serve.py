"""Local preview server that never caches, so edits show up on a normal refresh.

Usage:  python3 serve.py          (then open http://localhost:8765)
        python3 serve.py 8000     (pick another port)
"""
import http.server
import os
import sys


class NoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store, must-revalidate")
        super().end_headers()


if __name__ == "__main__":
    os.chdir(os.path.dirname(os.path.abspath(__file__)))  # always serve this folder
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8765
    print(f"Serving the site at http://localhost:{port}  (Ctrl+C to stop)")
    http.server.ThreadingHTTPServer(("", port), NoCacheHandler).serve_forever()
