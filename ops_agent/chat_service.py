"""Private SideDo operator chat API. Plain HTTP is restricted to loopback."""
import argparse
import asyncio
import hmac
import json
import math
import os
import re
import sqlite3
import threading
from contextlib import contextmanager
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from uuid import uuid4

from .claude_runner import run_claude

CHAT_ROUTE = re.compile(r"/chats/([0-9a-f]{32})(/messages)?$")
MAX_BODY = 32768


class ChatStore:
    def __init__(self, path):
        self.path = path
        with self.connect() as db:
            db.executescript("""
                PRAGMA journal_mode=WAL;
                CREATE TABLE IF NOT EXISTS chats (
                    id TEXT PRIMARY KEY, title TEXT NOT NULL, claude_session TEXT,
                    updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
                );
                CREATE TABLE IF NOT EXISTS messages (
                    id INTEGER PRIMARY KEY, chat_id TEXT NOT NULL REFERENCES chats(id),
                    role TEXT NOT NULL, text TEXT NOT NULL
                );
                CREATE INDEX IF NOT EXISTS messages_chat ON messages(chat_id,id);
            """)
        self.active = set()
        self.state_guard = threading.Lock()
        self.capacity = threading.BoundedSemaphore(2)

    @contextmanager
    def connect(self):
        db = sqlite3.connect(self.path, timeout=5)
        db.row_factory = sqlite3.Row
        db.execute("PRAGMA foreign_keys=ON")
        try:
            with db:
                yield db
        finally:
            db.close()

    def create(self, title):
        key = uuid4().hex
        with self.connect() as db:
            db.execute("INSERT INTO chats(id,title) VALUES(?,?)", (key, title))
        return {"id": key, "title": title}

    def list_chats(self):
        with self.connect() as db:
            return [dict(row) for row in db.execute(
                "SELECT id,title,updated FROM chats ORDER BY updated DESC,rowid DESC LIMIT 100"
            )]

    def read(self, key):
        with self.connect() as db:
            row = db.execute("SELECT id,title,updated FROM chats WHERE id=?", (key,)).fetchone()
            if not row:
                return None
            recent = db.execute(
                "SELECT role,text FROM messages WHERE chat_id=? ORDER BY id DESC LIMIT 100", (key,)
            ).fetchall()
            return {**dict(row), "messages": [dict(message) for message in reversed(recent)]}

    @contextmanager
    def claim_turn(self, key):
        with self.state_guard:
            if key in self.active or not self.capacity.acquire(blocking=False):
                raise BlockingIOError
            self.active.add(key)
        try:
            yield
        finally:
            with self.state_guard:
                self.active.remove(key)
                self.capacity.release()

    def turn(self, key, text, staging, runner=run_claude):
        with self.claim_turn(key):
            with self.connect() as db:
                row = db.execute("SELECT claude_session FROM chats WHERE id=?", (key,)).fetchone()
            if not row:
                raise KeyError(key)
            session, answer = asyncio.run(runner(text, row["claude_session"], staging))
            with self.connect() as db:
                db.executemany("INSERT INTO messages(chat_id,role,text) VALUES(?,?,?)",
                               [(key, "user", text), (key, "assistant", answer)])
                db.execute("UPDATE chats SET claude_session=?,updated=CURRENT_TIMESTAMP WHERE id=?", (session, key))
            return {"role": "assistant", "text": answer}


def handler_for(store, staging, secret):
    class Handler(BaseHTTPRequestHandler):
        def emit(self, status, body):
            data = json.dumps(body, ensure_ascii=False).encode()
            self.send_response(status)
            self.send_header("Content-Type", "application/json; charset=utf-8")
            self.send_header("Cache-Control", "no-store")
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

        def authorized(self):
            auth = self.headers.get("Authorization", "")
            return hmac.compare_digest(auth.encode(), ("Bearer " + secret).encode())

        def do_GET(self):
            if not self.authorized():
                return self.emit(401, {"error": "Unauthorized"})
            if self.path == "/chats":
                return self.emit(200, {"items": store.list_chats()})
            match = CHAT_ROUTE.fullmatch(self.path)
            result = store.read(match[1]) if match and not match[2] else None
            return self.emit(200 if result else 404, result or {"error": "Chat not found"})

        def do_POST(self):
            if not self.authorized():
                return self.emit(401, {"error": "Unauthorized"})
            try:
                if self.headers.get_content_type() != "application/json":
                    raise ValueError
                length = int(self.headers.get("Content-Length", "0"))
                if not 0 < length <= MAX_BODY:
                    raise ValueError
                payload = json.loads(self.rfile.read(length))
                if not isinstance(payload, dict):
                    raise ValueError
                if self.path == "/chats":
                    title = payload.get("title", "新对话")
                    if not isinstance(title, str) or not 0 < len(title.strip()) <= 80:
                        raise ValueError
                    return self.emit(201, store.create(title.strip()))
                match = CHAT_ROUTE.fullmatch(self.path)
                if not match or not match[2]:
                    return self.emit(404, {"error": "Route not found"})
                prompt = payload.get("text")
                if not isinstance(prompt, str) or not 0 < len(prompt.strip()) <= 8000:
                    raise ValueError
            except (ValueError, TypeError):
                return self.emit(400, {"error": "Invalid request"})
            try:
                reply = store.turn(match[1], prompt.strip(), staging)
            except KeyError:
                return self.emit(404, {"error": "Chat not found"})
            except BlockingIOError:
                return self.emit(409, {"error": "Agent busy; retry after the current reply"})
            except Exception:
                return self.emit(502, {"error": "Claude did not complete the turn; retry from the last saved reply"})
            return self.emit(200, reply)

    return Handler


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--data-dir", required=True, type=Path)
    parser.add_argument("--port", default=8791, type=int)
    args = parser.parse_args()
    secret = os.environ.get("SIDEDO_AGENT_TOKEN", "")
    budget = float(os.environ.get("SIDEDO_CLAUDE_TURN_BUDGET", "0"))
    if len(secret) < 32 or not math.isfinite(budget) or not 0 < budget <= 2 or not os.environ.get("SIDEDO_CLAUDE_MODEL"):
        parser.error("Configure a private service token, model, and an approved per-turn USD budget up to 2")
    if not os.environ.get("ANTHROPIC_API_KEY"):
        parser.error("Configure the service's Anthropic API credential")
    import claude_agent_sdk  # Validate the runtime before opening the local port.
    os.umask(0o077)
    data = args.data_dir.resolve()
    os.environ.setdefault("CLAUDE_CONFIG_DIR", str(data / "claude"))
    staging = data / "approved"
    staging.mkdir(parents=True, exist_ok=True, mode=0o700)
    handler = handler_for(ChatStore(data / "chats.sqlite3"), staging, secret)
    with ThreadingHTTPServer(("127.0.0.1", args.port), handler) as server:
        server.serve_forever()
