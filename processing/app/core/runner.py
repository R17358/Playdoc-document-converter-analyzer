"""Runs each job in its own short-lived process: hard timeout, memory cap, crash isolation."""
import multiprocessing as mp
import threading

from app.core.config import settings
from app.core.errors import ToolError
from app.core import storage

_ctx = mp.get_context("spawn")  # fresh interpreter per job (no inherited threads or state)
_slots = threading.BoundedSemaphore(settings.PROCESSING_MAX_WORKERS)
NO_MEM_LIMIT = {"document-to-pdf"}  # LibreOffice needs a large address space; use container limits


def execute(tool_id: str, inputs: list, options: dict) -> dict:
    """Runs in the child process (also called directly by unit tests)."""
    from app.engines import TOOLS
    from app.engines.common import InputFile, Opts

    fn = TOOLS.get(tool_id)
    if fn is None:
        raise ToolError(f"Unknown tool '{tool_id}'", 404)
    files = [InputFile(storage.path_for(i["key"]), str(i.get("name") or "file")[:200],
                       str(i.get("ext") or "").lower()) for i in inputs]
    res = fn(files, Opts(options))
    outs = []
    for f in res.outputs:
        outs.append({"key": storage.write_output(f.data), "filename": f.filename,
                     "mime": f.mime, "size": len(f.data)})
    return {"outputs": outs, "meta": res.meta}


def _child(conn, tool_id, inputs, options, mem_mb):
    try:
        if mem_mb:
            try:  # the `resource` module (memory cap) does not exist on Windows
                import resource
                lim = mem_mb * 1024 * 1024
                resource.setrlimit(resource.RLIMIT_AS, (lim, lim))
            except (ImportError, ValueError, OSError):
                pass
        conn.send(("ok", execute(tool_id, inputs, options)))
    except ToolError as e:
        conn.send(("tool_error", {"message": e.message, "status": e.status}))
    except MemoryError:
        conn.send(("tool_error", {"message": "This file needs more memory than is allowed", "status": 422}))
    except BaseException:  # noqa: BLE001 - never leak internals to callers
        conn.send(("error", {"message": "Processing failed unexpectedly"}))
    finally:
        conn.close()


def run_isolated(tool_id: str, inputs: list, options: dict) -> dict:
    if not _slots.acquire(timeout=30):
        raise ToolError("The server is busy. Please try again shortly.", 503)
    try:
        mem = 0 if tool_id in NO_MEM_LIMIT else settings.PROCESSING_MEMORY_MB
        parent, child = _ctx.Pipe(duplex=False)
        proc = _ctx.Process(target=_child, args=(child, tool_id, inputs, options, mem), daemon=True)
        proc.start()
        child.close()
        try:
            if parent.poll(settings.PROCESSING_JOB_TIMEOUT):
                kind, payload = parent.recv()
            else:
                proc.kill()
                raise ToolError("Processing took too long and was stopped", 504)
        except EOFError:
            raise ToolError("Processing stopped unexpectedly (the file may be too complex)", 422)
        finally:
            proc.join(5)
            if proc.is_alive():
                proc.kill()
            parent.close()
        if kind == "ok":
            return payload
        if kind == "tool_error":
            raise ToolError(payload["message"], payload["status"])
        raise ToolError(payload["message"], 500)
    finally:
        _slots.release()
