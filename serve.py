"""Run the TIVES Academy catalog, classroom and virtual lab on loopback."""
import argparse
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
import os
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
import webbrowser

from academy import server as academy

ROOT = Path(__file__).resolve().parent
LAB_QUERY = {"station", "protocol", "notebook", "embed", "tour"}


class LabServer(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT / "web"), **kwargs)

    def end_headers(self):
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Cache-Control", "no-cache")
        path = urlsplit(self.path).path
        if path.startswith('/rock/api/'):
            path = '/api/' + path[len('/rock/api/'):]
        elif path.startswith('/tives-player/api/'):
            path = '/api/' + path[len('/tives-player/api/'):]
        origin = self.headers.get('Origin')
        allowed = {item.strip().rstrip('/') for item in os.getenv('TIVES_ROCK_CLIENT_ORIGINS', '').split(',') if item.strip()}
        if path in {'/api/health', '/api/tutor/ask', '/api/tutor/react', '/api/tts'} and origin in allowed:
            self.send_header('Access-Control-Allow-Origin', origin)
            self.send_header('Vary', 'Origin')
        super().end_headers()

    def allowed(self):
        return self.headers.get("Host") in {
            f"127.0.0.1:{self.server.server_port}", f"localhost:{self.server.server_port}"}

    def do_GET(self):
        if not self.allowed():
            return self.send_error(403)
        target = urlsplit(self.path)
        api_path = target.path
        if api_path.startswith('/rock/api/'):
            api_path = '/api/' + api_path[len('/rock/api/'):]
        elif api_path.startswith('/tives-player/api/'):
            api_path = '/api/' + api_path[len('/tives-player/api/'):]
        if target.path in ("/", "/index.html"):
            lab = LAB_QUERY.intersection(parse_qs(target.query, keep_blank_values=True))
            self.path = ("/lab.html" if lab else "/academy.html") + ("?" + target.query if target.query else "")
        if academy.get(self, api_path):
            return
        if target.path == "/api/status":
            return self.reply(200, {"product": "Fahim", "tutor": "local"})
        return super().do_GET()

    def list_directory(self, path):
        return self.send_error(404)

    def reply(self, status, data):
        body = json.dumps(data, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        try:
            self.wfile.write(body)
        except (BrokenPipeError, ConnectionResetError):
            pass

    def do_POST(self):
        if not self.allowed():
            return self.reply(403, {"error": "origin"})
        path = urlsplit(self.path).path
        if path.startswith('/rock/api/'):
            path = '/api/' + path[len('/rock/api/'):]
        elif path.startswith('/tives-player/api/'):
            path = '/api/' + path[len('/tives-player/api/'):]
        if path.startswith(("/api/academy/", "/api/tutor/")) or path == "/api/tts":
            return academy.post(self, path)
        return self.reply(404, {"error": "route"})

    def do_OPTIONS(self):
        path = urlsplit(self.path).path
        if path.startswith('/rock/api/'):
            path = '/api/' + path[len('/rock/api/'):]
        elif path.startswith('/tives-player/api/'):
            path = '/api/' + path[len('/tives-player/api/'):]
        origin = self.headers.get('Origin')
        allowed = {item.strip().rstrip('/') for item in os.getenv('TIVES_ROCK_CLIENT_ORIGINS', '').split(',') if item.strip()}
        if path not in {'/api/tutor/ask', '/api/tutor/react', '/api/tts'} or origin not in allowed:
            return self.reply(403, {"error": "origin"})
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', origin)
        self.send_header('Access-Control-Allow-Methods', 'POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')
        self.send_header('Vary', 'Origin')
        self.send_header('Content-Length', '0')
        self.end_headers()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8784)
    parser.add_argument("--open", action="store_true")
    args = parser.parse_args()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), LabServer)
    url = f"http://127.0.0.1:{server.server_port}/"
    print(f"TIVES Academy · {url}", flush=True)
    if args.open:
        webbrowser.open(url)
    server.serve_forever()
