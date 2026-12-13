"""零第三方依赖的 Demo HTTP 服务。"""

from __future__ import annotations

import json
from dataclasses import asdict, is_dataclass
from datetime import datetime, timezone
from http import HTTPStatus
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

from .config import FIELD_HELP, EloConfig
from .fixtures import build_demo_engine
from .models import Attempt


ROOT = Path(__file__).resolve().parents[1]
WEB_ROOT = ROOT / "web"


class DemoState:
    def __init__(self) -> None:
        self.config = EloConfig()
        self.engine = build_demo_engine(self.config)

    def reset(self, config: EloConfig) -> None:
        self.config = config
        self.engine = build_demo_engine(config)


STATE = DemoState()


def to_json(value: object) -> object:
    if is_dataclass(value):
        return {key: to_json(item) for key, item in asdict(value).items()}
    if isinstance(value, dict):
        return {key: to_json(item) for key, item in value.items()}
    if isinstance(value, (list, tuple)):
        return [to_json(item) for item in value]
    return value


class DemoRequestHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args: object, **kwargs: object) -> None:
        super().__init__(*args, directory=str(WEB_ROOT), **kwargs)

    def do_GET(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        if path == "/api/config/defaults":
            return self._json(HTTPStatus.OK, {"config": EloConfig().snapshot(), "help": FIELD_HELP})
        if path == "/api/state":
            return self._json(HTTPStatus.OK, self._state_payload())
        if path.startswith("/api/students/") and path.endswith("/report"):
            student_id = path.split("/")[3]
            return self._guard(lambda: self._json(HTTPStatus.OK, STATE.engine.student_report(student_id)))
        if path.startswith("/api/students/") and path.endswith("/placement/next"):
            student_id = path.split("/")[3]
            return self._guard(lambda: self._json(HTTPStatus.OK, to_json(STATE.engine.recommend_placement_question(student_id))))
        if path == "/api/questions/report":
            return self._json(HTTPStatus.OK, STATE.engine.questions_report())
        if path == "/":
            self.path = "/index.html"
        return super().do_GET()

    def do_POST(self) -> None:  # noqa: N802
        path = urlparse(self.path).path
        body = self._body()
        if path == "/api/config/validate":
            return self._validate_config(body)
        if path == "/api/simulation/run":
            def run() -> None:
                config = EloConfig.from_dict(body.get("config", {}))
                STATE.reset(config)
                self._json(HTTPStatus.OK, self._state_payload())
            return self._guard(run)
        if path.startswith("/api/students/") and path.endswith("/placement/start"):
            student_id = path.split("/")[3]
            return self._guard(lambda: self._start_placement(student_id))
        if path == "/api/attempts":
            return self._guard(lambda: self._submit_attempt(body))
        self._json(HTTPStatus.NOT_FOUND, {"error": "接口不存在"})

    def _validate_config(self, body: dict[str, object]) -> None:
        try:
            config = EloConfig.from_dict(body.get("config", {}))
            self._json(HTTPStatus.OK, {"valid": True, "errors": {}, "warnings": config.warnings(), "config": config.snapshot()})
        except (TypeError, ValueError) as exc:
            candidate = self._coerce_config_without_validation(body.get("config", {}))
            errors = candidate.validation_errors() if candidate else {"config": str(exc)}
            self._json(HTTPStatus.OK, {"valid": False, "errors": errors, "warnings": []})

    @staticmethod
    def _coerce_config_without_validation(raw: object) -> EloConfig | None:
        try:
            return EloConfig.coerce(raw if isinstance(raw, dict) else {})
        except (TypeError, ValueError):
            return None

    def _start_placement(self, student_id: str) -> None:
        STATE.engine.start_placement(student_id)
        self._json(HTTPStatus.OK, STATE.engine.student_report(student_id))

    def _submit_attempt(self, body: dict[str, object]) -> None:
        student_id = str(body["student_id"])
        question_id = str(body["question_id"])
        correct = bool(body["correct"])
        event_id = str(body.get("event_id") or f"web-{datetime.now(timezone.utc).timestamp()}")
        attempt = Attempt(
            event_id=event_id,
            student_id=student_id,
            question_id=question_id,
            correct=correct,
            answered_at=datetime.now(timezone.utc),
            duration_seconds=int(body.get("duration_seconds", 0)),
        )
        result = STATE.engine.submit_attempt(attempt)
        self._json(HTTPStatus.OK, {"result": to_json(result), "state": self._state_payload()})

    def _state_payload(self) -> dict[str, object]:
        reports = [STATE.engine.student_report(student_id) for student_id in STATE.engine.students]
        return {
            "config": STATE.config.snapshot(),
            "students": reports,
            "questions": STATE.engine.questions_report(),
        }

    def _body(self) -> dict[str, object]:
        length = int(self.headers.get("Content-Length", "0"))
        if not length:
            return {}
        parsed = json.loads(self.rfile.read(length).decode("utf-8"))
        if not isinstance(parsed, dict):
            raise ValueError("请求体必须是 JSON 对象")
        return parsed

    def _guard(self, fn: object) -> None:
        try:
            fn()  # type: ignore[operator]
        except (KeyError, TypeError, ValueError, json.JSONDecodeError) as exc:
            self._json(HTTPStatus.BAD_REQUEST, {"error": str(exc)})

    def _json(self, status: HTTPStatus, payload: object) -> None:
        data = json.dumps(to_json(payload), ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def log_message(self, format: str, *args: object) -> None:
        return


def serve(port: int = 8080) -> None:
    server = ThreadingHTTPServer(("127.0.0.1", port), DemoRequestHandler)
    print(f"教育 ELO Demo 已启动：http://127.0.0.1:{port}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n服务已停止")
    finally:
        server.server_close()
