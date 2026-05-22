from __future__ import annotations

import asyncio
import json
import os
import uuid
from dataclasses import dataclass, field
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, UploadFile, File, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import StreamingResponse, Response
from pydantic import BaseModel

from csv_handler import parse_csv, generate_csv
from processing import process_all_images

load_dotenv(Path(__file__).resolve().parent.parent / ".env")

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@dataclass
class JobState:
    rows: list[dict[str, str]]
    attributes: list[str]
    batch_size: int
    total_count: int
    provider: str = "gemini"
    model: str = "gemini-2.5-flash"
    api_key: str = ""
    processed_count: int = 0
    error_count: int = 0
    completed: bool = False
    cancelled: bool = False
    error_message: str = ""
    result_csv: str = ""
    cancel_event: asyncio.Event = field(default_factory=asyncio.Event)
    recent_results: list[dict[str, str]] = field(default_factory=list)


sessions: dict[str, list[dict[str, str]]] = {}
jobs: dict[str, JobState] = {}


class ProcessRequest(BaseModel):
    session_id: str
    attributes: list[str]
    batch_size: int = 5
    provider: str = "gemini"
    model: str = "gemini-2.5-flash"
    api_key: str = ""


ENV_KEY_MAP = {
    "gemini": "GEMINI_API_KEY",
    "openai": "OPENAI_API_KEY",
    "anthropic": "ANTHROPIC_API_KEY",
}


@app.get("/api/keys")
async def get_keys():
    """Return which providers have keys configured in .env (sends actual keys to local UI)."""
    keys = {}
    for provider, env_var in ENV_KEY_MAP.items():
        val = os.environ.get(env_var, "")
        keys[provider] = val
    return {"keys": keys}


@app.post("/api/upload")
async def upload_csv(file: UploadFile = File(...)):
    if not file.filename or not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="File must be a .csv")

    content = await file.read()
    try:
        rows = parse_csv(content)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))

    session_id = str(uuid.uuid4())
    sessions[session_id] = rows

    return {"sessionId": session_id, "rowCount": len(rows)}


@app.post("/api/process")
async def start_processing(req: ProcessRequest):
    if req.session_id not in sessions:
        raise HTTPException(status_code=404, detail="Session not found")

    api_key = req.api_key or os.environ.get(ENV_KEY_MAP.get(req.provider, ""), "")
    if not api_key:
        raise HTTPException(status_code=400, detail="API key is required. Enter it in the UI or add it to .env.")

    rows = sessions[req.session_id]
    job_id = str(uuid.uuid4())

    job = JobState(
        rows=rows,
        attributes=req.attributes,
        batch_size=max(1, min(20, req.batch_size)),
        total_count=len(rows),
        provider=req.provider,
        model=req.model,
        api_key=api_key,
    )
    jobs[job_id] = job

    asyncio.create_task(_run_job(job_id, job))

    return {"jobId": job_id}


@app.post("/api/cancel/{job_id}")
async def cancel_job(job_id: str):
    if job_id not in jobs:
        raise HTTPException(status_code=404, detail="Job not found")

    job = jobs[job_id]
    if job.completed:
        raise HTTPException(status_code=400, detail="Job already completed")

    job.cancel_event.set()
    job.cancelled = True
    return {"status": "cancelled"}


async def _run_job(job_id: str, job: JobState):
    def progress_callback(index: int, row: dict[str, str]):
        job.processed_count += 1
        job.recent_results.append({
            "imageId": row.get("imageId", ""),
            "imageUrl": row.get("imageUrl", ""),
            "groundTruthLabel": row.get("groundTruthLabel", ""),
            "attributes": row.get("attributes", ""),
        })

    try:
        await process_all_images(
            job.rows, job.attributes, job.batch_size,
            job.provider, job.model, job.api_key,
            progress_callback, job.cancel_event,
        )
    except Exception as e:
        job.error_count += 1
        job.error_message = str(e)
    finally:
        job.result_csv = generate_csv(job.rows)
        job.completed = True


@app.get("/api/progress/{job_id}")
async def progress(job_id: str):
    if job_id not in jobs:
        raise HTTPException(status_code=404, detail="Job not found")

    async def event_stream():
        job = jobs[job_id]
        while not job.completed:
            results_batch = []
            if job.recent_results:
                results_batch = list(job.recent_results)
                job.recent_results.clear()

            data = {
                "processed": job.processed_count,
                "total": job.total_count,
                "errors": job.error_count,
                "cancelled": job.cancelled,
                "results": results_batch,
            }
            yield f"data: {json.dumps(data)}\n\n"

            if job.cancelled:
                break

            await asyncio.sleep(0.3)

        data = {
            "processed": job.processed_count,
            "total": job.total_count,
            "errors": job.error_count,
            "cancelled": job.cancelled,
            "done": True,
            "error_message": job.error_message,
            "results": list(job.recent_results),
        }
        job.recent_results.clear()
        yield f"data: {json.dumps(data)}\n\n"

    return StreamingResponse(event_stream(), media_type="text/event-stream")


@app.get("/api/download/{job_id}")
async def download(job_id: str):
    if job_id not in jobs:
        raise HTTPException(status_code=404, detail="Job not found")

    job = jobs[job_id]
    if not job.completed and not job.cancelled:
        raise HTTPException(status_code=400, detail="Job not yet completed")

    if not job.result_csv:
        job.result_csv = generate_csv(job.rows)

    return Response(
        content=job.result_csv,
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=results.csv"},
    )
