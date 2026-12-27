"""FICO configuration guide: a small API over plain JSON content files.

Content (what to configure) lives in guide/content/modules/<id>.json, one file per module.
Progress (what you have learned, done and revised) lives in guide/content/progress.json.
The practice companies (each step is done once per company in ECC) live in guide/content/companies.json.
"""

from __future__ import annotations

import hashlib
import json
import os
import tempfile
from datetime import date
from pathlib import Path
from threading import Lock

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

GUIDE = Path(__file__).resolve().parent.parent
CONTENT = GUIDE / "content"
MODULES = CONTENT / "modules"
PROGRESS = CONTENT / "progress.json"
COMPANIES = CONTENT / "companies.json"
DIST = GUIDE / "frontend" / "dist"

_lock = Lock()

app = FastAPI(title="FICO configuration guide")


# ---------- models ----------

class Step(BaseModel):
    id: str = Field(pattern=r"^[a-z0-9][a-z0-9-]*\.[a-z0-9-]+$")
    title: str = Field(min_length=1)
    tcode: str = ""
    spro: str = ""
    why: str = ""
    needs: list[str] = []
    key_fields: str = ""
    check_table: str = ""
    example: str = ""
    optional: bool = False
    verified: bool = False
    my_notes: str = ""
    # Sub-heading in the step list (e.g. "Master data", "Vendor advance").
    section: str = ""
    # True for steps that go further than a first pass needs.
    advanced: bool = False


class Module(BaseModel):
    id: str
    title: str
    area: str
    summary: str = ""
    notes: str = ""
    steps: list[Step] = []


class ProgressPatch(BaseModel):
    learned: bool | None = None
    # Tick or untick a step as done in ECC for one practice company.
    company: str | None = None
    done: bool | None = None
    # ABAP steps aren't per company: one tick once tried in the system.
    done_system: bool | None = None


class Company(BaseModel):
    code: str = Field(min_length=1, max_length=4)
    name: str
    sector: str = ""
    city: str = ""
    region: str = ""
    country: str = ""
    currency: str = ""
    company: str = ""
    chart: str = ""
    fyv: str = ""
    ppv: str = ""
    fsv: str = ""
    controlling_area: str = ""
    plants: str = ""
    build: str = ""
    focus: str = ""
    modules: list[str] = []


class Companies(BaseModel):
    companies: list[Company]


class Review(BaseModel):
    knew: bool


# ---------- file helpers ----------

def _read(path: Path, default):
    if not path.exists():
        return default
    return json.loads(path.read_text(encoding="utf-8"))


def _write(path: Path, data) -> None:
    """Write atomically so a crash never leaves a half-written file."""
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=path.parent, suffix=".tmp")
    with os.fdopen(fd, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")
    os.replace(tmp, path)


def _plan() -> list[dict]:
    return _read(CONTENT / "plan.json", {"modules": []})["modules"]


def _version(path: Path) -> str:
    """Fingerprint of a file as it is on disk now. Changes on every save, by the app or by hand."""
    return hashlib.sha256(path.read_bytes()).hexdigest()[:16] if path.exists() else ""


STALE = ("This page is out of date: the {what} was changed after you opened it "
         "(in another tab, or in the file). Your edit was NOT saved. "
         "Reload the page (F5), then make the edit again.")


def _module(mid: str) -> Module | None:
    data = _read(MODULES / f"{mid}.json", None)
    return Module(**data) if data else None


def _all_modules() -> list[Module]:
    return [m for p in _plan() if (m := _module(p["id"]))]


def _progress() -> dict:
    return _read(PROGRESS, {})


def _companies() -> list[dict]:
    return _read(COMPANIES, {"companies": []})["companies"]


def _step_progress(prog: dict, sid: str) -> dict:
    base = {"learned": False, "done_in": [], "done_system": False, "revisions": 0, "misses": 0, "last_revised": None}
    cur = {**base, **prog.get(sid, {})}
    cur.pop("done_in_ecc", None)
    cur["done_in_ecc"] = bool(cur["done_in"]) or cur["done_system"]  # done somewhere
    return cur


# ---------- API ----------

@app.get("/api/plan")
def plan():
    prog = _progress()
    out = []
    for p in _plan():
        m = _module(p["id"])
        steps = m.steps if m else []
        sp = [_step_progress(prog, s.id) for s in steps]
        done_by = {c["code"]: sum(c["code"] in x["done_in"] for x in sp) for c in _companies()}
        out.append({
            **p,
            "ready": m is not None,
            "steps": len(steps),
            "verified": sum(s.verified for s in steps),
            "learned": sum(x["learned"] for x in sp),
            "done_in_ecc": sum(x["done_in_ecc"] for x in sp),
            "done_by_company": done_by,
            "revised": sum(x["revisions"] > 0 for x in sp),
        })
    return out


@app.get("/api/modules/{mid}")
def get_module(mid: str):
    m = _module(mid)
    if not m:
        raise HTTPException(404, "Module not built yet")
    prog = _progress()
    return {
        "module": m,
        "progress": {s.id: _step_progress(prog, s.id) for s in m.steps},
        "version": _version(MODULES / f"{mid}.json"),
    }


@app.put("/api/modules/{mid}")
def save_module(mid: str, body: Module, base: str | None = None):
    if body.id != mid:
        raise HTTPException(400, "Module id mismatch")
    ids = [s.id for s in body.steps]
    if len(ids) != len(set(ids)):
        raise HTTPException(400, "Two steps have the same id")
    bad_prefix = [i for i in ids if not i.startswith(f"{mid}.")]
    if bad_prefix:
        raise HTTPException(400, f"Step ids must start with '{mid}.': {', '.join(bad_prefix)}")
    known = set(ids) | {s.id for m in _all_modules() if m.id != mid for s in m.steps}
    unknown = sorted({n for s in body.steps for n in s.needs if n not in known})
    if unknown:
        raise HTTPException(400, f"'Needs first' refers to steps that don't exist: {', '.join(unknown)}")
    with _lock:
        path = MODULES / f"{mid}.json"
        if base is not None and base != _version(path):
            raise HTTPException(409, STALE.format(what="module"))
        _write(path, body.model_dump())
    return get_module(mid)


@app.get("/api/steps")
def all_steps():
    """Every step of every built module, with its module and progress (for revision)."""
    prog = _progress()
    return [
        {"module": m.id, "module_title": m.title, "position": i + 1, "step": s, "progress": _step_progress(prog, s.id)}
        for m in _all_modules()
        for i, s in enumerate(m.steps)
    ]


@app.patch("/api/progress/{sid}")
def patch_progress(sid: str, body: ProgressPatch):
    with _lock:
        prog = _progress()
        cur = _step_progress(prog, sid)
        if body.learned is not None:
            cur["learned"] = body.learned
        if body.done_system is not None:
            cur["done_system"] = body.done_system
        if body.company is not None and body.done is not None:
            if body.company not in {c["code"] for c in _companies()}:
                raise HTTPException(400, f"Unknown practice company: {body.company}")
            done = [c for c in cur["done_in"] if c != body.company]
            if body.done:
                done.append(body.company)
            cur["done_in"] = sorted(done)
        cur.pop("done_in_ecc", None)
        prog[sid] = cur
        cur = _step_progress(prog, sid)
        _write(PROGRESS, prog)
    return cur


@app.post("/api/progress/{sid}/review")
def review(sid: str, body: Review):
    with _lock:
        prog = _progress()
        cur = _step_progress(prog, sid)
        cur["revisions"] += 1
        if not body.knew:
            cur["misses"] += 1
        cur["last_revised"] = date.today().isoformat()
        prog[sid] = cur
        _write(PROGRESS, prog)
    return cur


@app.get("/api/companies")
def get_companies():
    return {"companies": _companies(), "version": _version(COMPANIES)}


@app.put("/api/companies")
def save_companies(body: Companies, base: str | None = None):
    codes = [c.code.strip().upper() for c in body.companies]
    if len(codes) != len(set(codes)):
        raise HTTPException(400, "Two companies have the same company code")
    mids = {p["id"] for p in _plan()}
    for c in body.companies:
        c.code = c.code.strip().upper()
        bad = [m for m in c.modules if m not in mids]
        if bad:
            raise HTTPException(400, f"{c.code}: unknown modules {', '.join(bad)}")
    with _lock:
        if base is not None and base != _version(COMPANIES):
            raise HTTPException(409, STALE.format(what="company list"))
        old = [c["code"] for c in _companies()]
        # A renamed code (same position) carries its ticks along, e.g. FMH1 -> DRH1.
        renames = {o: n for o, n in zip(old, codes) if o != n and o not in codes}
        if renames:
            prog = _progress()
            for v in prog.values():
                if "done_in" in v:
                    v["done_in"] = sorted({renames.get(c, c) for c in v["done_in"]})
            _write(PROGRESS, prog)
        _write(COMPANIES, body.model_dump())
    return get_companies()


@app.get("/api/map")
def integration_map():
    titles = {s.id: (m.id, s.title, s.tcode) for m in _all_modules() for s in m.steps}
    links = []
    # Links written by hand (mostly to modules not built yet).
    for ln in _read(CONTENT / "links.json", {"links": []})["links"]:
        to = ln["to"]
        mod = to.split(".")[0]
        links.append({**ln, "to_module": mod, "to_title": titles.get(to, (mod, None, None))[1], "derived": False})
    # Links that come from 'needs first' pointing into another module.
    for m in _all_modules():
        for s in m.steps:
            for n in s.needs:
                if n in titles and titles[n][0] != m.id:
                    links.append({
                        "from": m.id, "to": n, "to_module": titles[n][0], "to_title": titles[n][1],
                        "title": s.title, "tcode": s.tcode, "note": "", "verified": s.verified, "derived": True,
                    })
    return {"modules": plan(), "links": links}


# ---------- the built frontend (python -m uvicorn main:app) ----------

if DIST.exists():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str):
        f = DIST / path
        if path and f.is_file():
            return FileResponse(f)
        return FileResponse(DIST / "index.html")
