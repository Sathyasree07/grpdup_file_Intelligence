
from pathlib import Path
from collections import defaultdict
import mimetypes

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from pydantic import BaseModel, Field
from fastapi import HTTPException
from pydantic import BaseModel
from database import (
    initialize_database,
    create_workspace,
    find_workspace,
    save_scan,
    get_scan_history,
    get_saved_scan,
    delete_saved_scan
)
from core.scanner import scan_folder
from fastapi import Header
from typing import Any
from core.analyzer import analyze_records
from core.similarity import compare_documents
from core.grouping import build_families
from core.ranking import rank_latest_candidates
from core.hasher import sha256_file


app = FastAPI(title="GrpDup - File Intelligence API", version="2.0.0", description='File inventory, duplicate detection, safe cleanup and storage insights.')
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://grpdupfileintelligence-git-main-sathya-sree.vercel.app",
        "https://grpdupfileintelligence.vercel.app",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
# Create database tables when the backend starts
initialize_database()
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

@app.get("/api/file")
def view_file(folder_path: str, file_path: str):
    root = Path(folder_path).expanduser().resolve()
    target = Path(file_path).expanduser().resolve()

    if not root.is_dir():
        raise HTTPException(status_code=400, detail="Selected folder does not exist.")

    try:
        target.relative_to(root)
    except ValueError:
        raise HTTPException(
            status_code=403,
            detail="The requested file is outside the selected folder."
        )

    if not target.is_file():
        raise HTTPException(status_code=404, detail="File not found.")

    media_type, _ = mimetypes.guess_type(str(target))

    return FileResponse(
        path=str(target),
        media_type=media_type or "application/octet-stream",
        headers={
            "Content-Disposition": f'inline; filename="{target.name}"'
        }
    )
class ScanSaveRequest(BaseModel):
    folder_name: str
    total_files: int = 0
    exact_duplicates: int = 0
    near_duplicates: int = 0
    storage_savings: str = "0 B"
    scan_results: dict[str, Any]
def get_authorized_workspace(
    x_recovery_code: str = Header(...)
):
    workspace_id = find_workspace(x_recovery_code.strip())

    if workspace_id is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid workspace recovery code"
        )

    return workspace_id


class FolderRequest(BaseModel):
    folder_path: str


class AnalyzeRequest(BaseModel):
    folder_path: str
    threshold: float = Field(default=0.80, ge=0.50, le=0.99)
    filename_threshold: float = Field(default=0.72, ge=0.50, le=0.99)


class DeleteRequest(BaseModel):
    folder_path: str
    file_path: str
    keep_file_path: str


def is_inside_folder(file_path, root):
    try:
        file_path.relative_to(root)
        return True
    except ValueError:
        return False


def cleanup_suggestions(records):
    groups = defaultdict(list)

    for record in records:
        digest = record.get("file_hash")
        if digest:
            groups[digest].append(record)

    suggestions = []

    for digest, items in groups.items():
        if len(items) < 2:
            continue

        items.sort(
            key=lambda x: x.get("modified", ""),
            reverse=True
        )

        keep = items[0]

        for duplicate in items[1:]:
            suggestions.append({
                "file_name": duplicate["name"],
                "file_path": duplicate["path"],
                "size_bytes": duplicate["size_bytes"],
                "keep_file_path": keep["path"],
                "reason": (
                    "Byte-for-byte identical file. "
                    "Verify and confirm before deletion."
                ),
                "hash": digest
            })

    return suggestions


def summary(records):
    formats = defaultdict(
        lambda: {"count": 0, "size_bytes": 0}
    )

    for record in records:
        key = record.get("format", "unknown").upper()
        formats[key]["count"] += 1
        formats[key]["size_bytes"] += record.get("size_bytes", 0)

    return {
        "file_count": len(records),
        "total_bytes": sum(
            record.get("size_bytes", 0) for record in records
        ),
        "formats": dict(formats)
    }


@app.get("/api/health")
def health():
    return {"status": "ok", "service": "GrpDup API"}


@app.get("/api/browse")
def browse_folder():
    import tkinter as tk
    from tkinter import filedialog

    root = tk.Tk()
    root.withdraw()
    root.attributes("-topmost", True)

    try:
        selected = filedialog.askdirectory(
            title="Choose folder to scan"
        )
    finally:
        root.destroy()

    return {"folder_path": selected or ""}


@app.get("/api/file")
def view_file(folder_path: str, file_path: str):
    root = Path(folder_path).expanduser().resolve()
    target = Path(file_path).expanduser().resolve()

    if not root.is_dir():
        raise HTTPException(400, "Selected folder does not exist.")

    if not is_inside_folder(target, root):
        raise HTTPException(
            403,
            "The requested file is outside the selected folder."
        )

    if not target.is_file():
        raise HTTPException(404, "File not found.")

    media_type, _ = mimetypes.guess_type(str(target))

    return FileResponse(
        path=str(target),
        media_type=media_type or "application/octet-stream",
        filename=target.name,
        content_disposition_type="inline"
    )


@app.post("/api/scan")
def scan(request: FolderRequest):
    folder = Path(request.folder_path).expanduser().resolve()

    if not folder.is_dir():
        raise HTTPException(400, "Folder path does not exist.")

    records, errors = scan_folder(str(folder))

    return {
        "records": records,
        "errors": errors,
        "count": len(records),
        "summary": summary(records)
    }


@app.post("/api/analyze")
def analyze(request: AnalyzeRequest):
    folder = Path(request.folder_path).expanduser().resolve()

    if not folder.is_dir():
        raise HTTPException(400, "Folder path does not exist.")

    records, scan_errors = scan_folder(str(folder))
    analyzed, extraction_errors = analyze_records(records)

    pairs = compare_documents(
        analyzed,
        request.threshold,
        filename_threshold=request.filename_threshold
    )

    families = build_families(analyzed, pairs)
    families = rank_latest_candidates(families, analyzed)

    suggestions = cleanup_suggestions(analyzed)

    before = summary(records)

    recoverable = sum(
        item["size_bytes"] for item in suggestions
    )

    safe_records = [
        {
            **{
                key: value
                for key, value in record.items()
                if key not in {"text", "file_hash"}
            },
            "content_preview": record.get("content_preview", "")
        }
        for record in analyzed
    ]

    return {
        "records": safe_records,
        "pairs": pairs,
        "families": families,
        "suggestions": suggestions,
        "potential_recovery_bytes": recoverable,
        "scan_errors": scan_errors,
        "extraction_errors": extraction_errors,
        "before": before,
        "after_estimate": {
            "file_count": max(
                0, before["file_count"] - len(suggestions)
            ),
            "total_bytes": max(
                0, before["total_bytes"] - recoverable
            )
        },
        "deleted": []
    }


@app.delete("/api/delete")
def delete_duplicate(request: DeleteRequest):
    root = Path(request.folder_path).expanduser().resolve()
    target = Path(request.file_path).expanduser().resolve()
    keep = Path(request.keep_file_path).expanduser().resolve()

    if not root.is_dir():
        raise HTTPException(400, "Folder path does not exist.")

    if not is_inside_folder(target, root) or not is_inside_folder(keep, root):
        raise HTTPException(
            403,
            "Both files must be inside the selected folder."
        )

    if not target.is_file() or not keep.is_file():
        raise HTTPException(
            404,
            "The target or retained file no longer exists."
        )

    try:
        if sha256_file(target) != sha256_file(keep):
            raise HTTPException(
                409,
                "Files are no longer byte-identical. Nothing was deleted."
            )

        bytes_freed = target.stat().st_size
        target.unlink()

        return {
            "deleted": True,
            "deleted_path": str(target),
            "bytes_freed": bytes_freed,
            "message": "Duplicate deleted successfully."
        }

    except HTTPException:
        raise
    except OSError as exc:
        raise HTTPException(
            500,
            f"Could not delete file: {exc}"
        )
class RecoveryRequest(BaseModel):
    recovery_code: str


@app.post("/api/workspace")
def new_workspace():
    try:
        workspace = create_workspace()

        return {
            "success": True,
            "message": "Workspace created successfully",
            "workspace_id": workspace["workspace_id"],
            "recovery_code": workspace["recovery_code"]
        }

    except Exception as error:
        raise HTTPException(
            status_code=500,
            detail="Could not create workspace"
        )


@app.post("/api/workspace/recover")
def recover_workspace(data: RecoveryRequest):

    if not data.recovery_code.strip():
        raise HTTPException(
            status_code=400,
            detail="Recovery code is required"
        )

    workspace_id = find_workspace(data.recovery_code.strip())

    if workspace_id is None:
        raise HTTPException(
            status_code=401,
            detail="Invalid recovery code"
        )

    return {
        "success": True,
        "message": "Workspace recovered successfully",
        "workspace_id": workspace_id,
        "recovery_code": data.recovery_code.strip()
    }

@app.post("/api/history")
def create_scan_history(
    data: ScanSaveRequest,
    x_recovery_code: str = Header(...)
):
    workspace_id = get_authorized_workspace(x_recovery_code)

    if not data.folder_name.strip():
        raise HTTPException(
            status_code=400,
            detail="Folder name is required"
        )

    scan_id = save_scan(
        workspace_id=workspace_id,
        folder_name=data.folder_name,
        total_files=data.total_files,
        exact_duplicates=data.exact_duplicates,
        near_duplicates=data.near_duplicates,
        storage_savings=data.storage_savings,
        scan_results=data.scan_results
    )

    return {
        "success": True,
        "message": "Scan saved successfully",
        "scan_id": scan_id
    }


@app.get("/api/history")
def list_scan_history(
    x_recovery_code: str = Header(...)
):
    workspace_id = get_authorized_workspace(x_recovery_code)

    history = get_scan_history(workspace_id)

    return {
        "success": True,
        "history": history
    }


@app.get("/api/history/{scan_id}")
def open_scan_history(
    scan_id: str,
    x_recovery_code: str = Header(...)
):
    workspace_id = get_authorized_workspace(x_recovery_code)

    scan = get_saved_scan(scan_id, workspace_id)

    if scan is None:
        raise HTTPException(
            status_code=404,
            detail="Saved scan not found"
        )

    return {
        "success": True,
        "scan": scan
    }


@app.delete("/api/history/{scan_id}")
def remove_scan_history(
    scan_id: str,
    x_recovery_code: str = Header(...)
):
    workspace_id = get_authorized_workspace(x_recovery_code)

    deleted = delete_saved_scan(scan_id, workspace_id)

    if not deleted:
        raise HTTPException(
            status_code=404,
            detail="Saved scan not found"
        )

    return {
        "success": True,
        "message": "Scan history deleted successfully"
    }
