"""Loopback tutor service. Start with python3 -m academy.tutor_server."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from subprocess import PIPE, TimeoutExpired, run

from academy import rock
from academy.tutor import teach, grade_open, draft
from academy.knowledge import retrieve
from academy.mastery import review

PROJECT = Path(__file__).resolve().parents[1]


def protocol_grade(payload):
    result = run(
        ["node", str(PROJECT / "tools/protocol-grade.mjs")],
        input=json.dumps(payload).encode(), stdout=PIPE, stderr=PIPE, timeout=4, check=False,
    )
    if result.returncode:
        if not (PROJECT / "dist/tools/protocol-grade.js").is_file():
            raise OSError("Build the protocol evaluator first.")
        raise ValueError("The attempt could not be evaluated.")
    return json.loads(result.stdout)


class TutorHandler(BaseHTTPRequestHandler):
    def permitted(self):
        return self.headers.get("Host") in (f"localhost:{self.server.server_port}", f"127.0.0.1:{self.server.server_port}")

    def reply(self, status, result):
        data = json.dumps(result, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        try:
            self.wfile.write(data)
        except OSError:
            pass

    def do_GET(self):
        if not self.permitted():
            return self.reply(403, {"error": "host"})
        if self.path == "/rock-health":
            return self.reply(200, rock.health())
        if self.path == "/health":
            return self.reply(200, {"status": "ready", "retrieval": "lesson passages"})
        return self.reply(404, {"error": "route"})

    def do_POST(self):
        if not self.permitted() or self.headers.get("Origin"):
            return self.reply(403, {"error": "origin"})
        try:
            length = int(self.headers.get("Content-Length", "0"))
            if not 0 < length <= 2_000_000 or self.headers.get_content_type() != "application/json":
                raise ValueError("Expected a JSON request.")
            data = json.loads(self.rfile.read(length))
            if not isinstance(data, dict):
                raise ValueError("Expected a JSON object.")
            if self.path == "/ask":
                with rock.ask_slot():
                    return self.reply(200, rock.ask(data))
            if self.path == "/react":
                return self.reply(200, rock.react(data))
            if self.path == "/teach":
                return self.reply(200, teach(data.get("lesson"), data.get("question"), data.get("segment"),
                                             data.get("active_check"),data.get("selection")))
            if self.path == "/retrieve":
                query=data.get("question")
                if not isinstance(query,str) or not 1<=len(query.strip())<=900:raise ValueError("Enter a retrieval question.")
                filters={key:data.get(key) for key in ("lesson","course","language","objective")
                         if isinstance(data.get(key),str)}
                return self.reply(200,{"passages":retrieve(query,**filters)})
            if self.path == "/grade":
                return self.reply(200,grade_open(data.get("lesson"),data.get("check"),data.get("answer")))
            if self.path in ("/author","/mastery"):
                if self.path=="/author":
                    return self.reply(200,draft(data.get("lesson"),data.get("brief")))
                observations=data.get("observations",{})
                if not isinstance(observations,dict) or len(observations)>100:raise ValueError("Invalid objective history.")
                return self.reply(200,{"objectives":review(observations)})
            if self.path == "/grade/protocol":
                return self.reply(200, protocol_grade(data))
            return self.reply(404, {"error": "route"})
        except rock.Busy:
            return self.reply(429, {"error": "tutor_busy"})
        except rock.MissingBeat as error:
            return self.reply(404, {"error": str(error)})
        except ValueError as error:
            return self.reply(400, {"error": str(error)})
        except (OSError, TimeoutExpired):
            return self.reply(503, {"error": "local_service_unavailable"})


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8011)
    args = parser.parse_args()
    server = ThreadingHTTPServer(("127.0.0.1", args.port), TutorHandler)
    print(f"TIVES Tutor · http://localhost:{server.server_port}", flush=True)
    server.serve_forever()


if __name__ == "__main__":
    main()
