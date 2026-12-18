"""A Harbor agent that replays a run made outside Harbor, so Harbor scores it like any other trial.

The run itself happens in a Claude Code session (scripts/arena_here.py stages it, a subagent does the task, collect
turns the transcript into an ATIF trajectory). This agent then puts that run's answer at /app/answer.json in the task's
container and saves its trajectory and run record in the trial's agent folder. The verifier scores it as usual.

  PYTHONPATH=scripts harbor run -p datasets/userscript-arena-snapshot -a harbor_replay:ReplayAgent \
      -m anthropic/claude-haiku-5-5 --ak runs_dir=/abs/path/runs/snapshot-haiku-s1 ...

runs_dir holds one folder per task: <task>/answer.json, <task>/trajectory.json, <task>/run.json.
"""
import json
import shutil
from pathlib import Path
from typing import override

from harbor.agents.base import BaseAgent
from harbor.environments.base import BaseEnvironment
from harbor.models.agent.context import AgentContext


class ReplayAgent(BaseAgent):
    SUPPORTS_ATIF = True

    def __init__(self, logs_dir: Path, *args, runs_dir: str | None = None, **kwargs):
        super().__init__(logs_dir, *args, **kwargs)
        if not runs_dir:
            raise ValueError("ReplayAgent needs --ak runs_dir=<folder of runs>")
        self._runs_dir = Path(runs_dir)

    @property
    def _run(self) -> Path:
        # Harbor passes the task folder only to its oracle; every agent gets session_id "<task>__<id>__agent"
        return self._runs_dir / str(getattr(self, "session_id", "")).split("__")[0]

    @staticmethod
    @override
    def name() -> str:
        return "claude-code-subagent"

    @override
    def version(self) -> str:
        record = self._run / "run.json"
        if not getattr(self, "session_id", None):
            return "unknown"
        return json.loads(record.read_text()).get("claude_code_version") or "unknown" if record.exists() else "unknown"

    @override
    async def setup(self, environment: BaseEnvironment) -> None:
        return

    @override
    async def run(self, instruction: str, environment: BaseEnvironment, context: AgentContext) -> None:
        self.logs_dir.mkdir(parents=True, exist_ok=True)
        for name in ("trajectory.json", "run.json"):
            if (self._run / name).exists():
                shutil.copy(self._run / name, self.logs_dir / name)
        answer = self._run / "answer.json"
        if not answer.exists():
            # No answer handed in: the verifier scores the missing file as a failed run
            return
        await environment.upload_file(answer, "/app/answer.json")
        await environment.exec(command="chown node /app/answer.json", user="root")


class ReportedAgent(ReplayAgent):
    """Replays a run someone reported from their own harness (scripts/rollouts.py score).

    runs_dir is one <condition>/s<sample>/ folder of the bundle, report its run.toml. The trial's agent/run.json gets
    who reported the run and with what harness, which the site shows next to it.
    """

    def __init__(self, logs_dir: Path, *args, report: str | None = None, **kwargs):
        if not report:
            raise ValueError("ReportedAgent needs --ak report=<bundle>/run.toml")
        import tomllib
        self._report = tomllib.loads(Path(report).read_text())  # before the base class, which may ask for version()
        super().__init__(logs_dir, *args, **kwargs)

    @staticmethod
    @override
    def name() -> str:
        return "reported"

    @override
    def version(self) -> str:
        return str(self._report.get("harness_version") or "unknown")

    @override
    async def run(self, instruction: str, environment: BaseEnvironment, context: AgentContext) -> None:
        await super().run(instruction, environment, context)
        for log in self._run.glob("transcript.*"):
            shutil.copy(log, self.logs_dir / log.name)
        record = json.loads((self._run / "run.json").read_text()) if (self._run / "run.json").exists() else {}
        record["reported"] = {k: self._report.get(k) for k in
                              ("reported_by", "harness", "harness_version", "model", "model_name", "dataset_commit", "date", "notes")}
        (self.logs_dir / "run.json").write_text(json.dumps(record, indent=1))
