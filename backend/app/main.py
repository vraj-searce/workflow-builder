import logging
import threading
from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.api import misc, runs, workflows
from app.config import settings
from app.db import SessionLocal
from app.engine.engine import WorkflowEngine

log = logging.getLogger("scheduler")


def _scheduler_loop(stop: threading.Event) -> None:
    """Resumes runs whose Delay has elapsed. One thread is plenty for a prototype; with several API
    replicas the SKIP LOCKED query keeps them from resuming the same run twice."""
    while not stop.wait(settings.scheduler_interval_seconds):
        for _ in range(100):  # cap per tick
            run_id = None
            try:
                with SessionLocal() as db:
                    run_id = WorkflowEngine(db).next_due_run_id()
                    if run_id is None:
                        break
                    resumed = WorkflowEngine(db).resume_delayed_run(run_id)
                    db.commit()
                    if not resumed:
                        break  # another worker holds it; try again next tick
                    log.info("resumed delayed run %s", run_id)
            except Exception as exc:
                log.exception("could not resume run %s", run_id)
                if run_id is None:
                    break
                # Fail it so it doesn't block every other due run on the next tick.
                try:
                    with SessionLocal() as db:
                        WorkflowEngine(db).fail_run(run_id, f"Scheduler could not resume: {exc}")
                        db.commit()
                except Exception:
                    log.exception("could not mark run %s failed", run_id)
                    break


@asynccontextmanager
async def lifespan(app: FastAPI):
    stop = threading.Event()
    if settings.enable_scheduler:
        threading.Thread(target=_scheduler_loop, args=(stop,), daemon=True).start()
    yield
    stop.set()


app = FastAPI(title="Workflow Builder", lifespan=lifespan)
app.include_router(workflows.router)
app.include_router(runs.router)
app.include_router(misc.router)


@app.get("/api/health")
def health():
    return {"ok": True}
