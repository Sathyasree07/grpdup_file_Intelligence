
import sqlite3
from pathlib import Path
import secrets
import hashlib

# Database will be created inside the backend folder
BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "scan_history.db"


def get_connection():
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def initialize_database():
    connection = get_connection()

    connection.execute("""
        CREATE TABLE IF NOT EXISTS workspaces (
            workspace_id TEXT PRIMARY KEY,
            recovery_hash TEXT NOT NULL UNIQUE,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP
        )
    """)

    connection.execute("""
        CREATE TABLE IF NOT EXISTS scans (
            scan_id TEXT PRIMARY KEY,
            workspace_id TEXT NOT NULL,
            folder_name TEXT NOT NULL,
            total_files INTEGER DEFAULT 0,
            exact_duplicates INTEGER DEFAULT 0,
            near_duplicates INTEGER DEFAULT 0,
            storage_savings TEXT DEFAULT '0 B',
            scan_results TEXT NOT NULL,
            created_at TEXT DEFAULT CURRENT_TIMESTAMP,
            FOREIGN KEY (workspace_id)
                REFERENCES workspaces(workspace_id)
                ON DELETE CASCADE
        )
    """)

    connection.commit()
    connection.close()


def hash_recovery_code(recovery_code):
    return hashlib.sha256(
        recovery_code.encode("utf-8")
    ).hexdigest()


def create_workspace():
    workspace_id = secrets.token_urlsafe(16)
    recovery_code = secrets.token_urlsafe(32)

    recovery_hash = hash_recovery_code(recovery_code)

    connection = get_connection()

    connection.execute("""
        INSERT INTO workspaces (workspace_id, recovery_hash)
        VALUES (?, ?)
    """, (workspace_id, recovery_hash))

    connection.commit()
    connection.close()

    # Show the recovery code only once to the user
    return {
        "workspace_id": workspace_id,
        "recovery_code": recovery_code
    }


def find_workspace(recovery_code):
    recovery_hash = hash_recovery_code(recovery_code)

    connection = get_connection()

    workspace = connection.execute("""
        SELECT workspace_id
        FROM workspaces
        WHERE recovery_hash = ?
    """, (recovery_hash,)).fetchone()

    connection.close()

    if workspace is None:
        return None

    return workspace["workspace_id"]



import json


def save_scan(
    workspace_id,
    folder_name,
    total_files,
    exact_duplicates,
    near_duplicates,
    storage_savings,
    scan_results
):
    scan_id = secrets.token_urlsafe(16)

    connection = get_connection()

    connection.execute("""
        INSERT INTO scans (
            scan_id,
            workspace_id,
            folder_name,
            total_files,
            exact_duplicates,
            near_duplicates,
            storage_savings,
            scan_results
        )
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (
        scan_id,
        workspace_id,
        folder_name,
        total_files,
        exact_duplicates,
        near_duplicates,
        str(storage_savings),
        json.dumps(scan_results)
    ))

    connection.commit()
    connection.close()

    return scan_id


def get_scan_history(workspace_id):
    connection = get_connection()

    records = connection.execute("""
        SELECT
            scan_id,
            folder_name,
            total_files,
            exact_duplicates,
            near_duplicates,
            storage_savings,
            created_at
        FROM scans
        WHERE workspace_id = ?
        ORDER BY created_at DESC
    """, (workspace_id,)).fetchall()

    connection.close()

    return [dict(record) for record in records]


def get_saved_scan(scan_id, workspace_id):
    connection = get_connection()

    record = connection.execute("""
        SELECT *
        FROM scans
        WHERE scan_id = ? AND workspace_id = ?
    """, (scan_id, workspace_id)).fetchone()

    connection.close()

    if record is None:
        return None

    result = dict(record)
    result["scan_results"] = json.loads(result["scan_results"])

    return result


def delete_saved_scan(scan_id, workspace_id):
    connection = get_connection()

    cursor = connection.execute("""
        DELETE FROM scans
        WHERE scan_id = ? AND workspace_id = ?
    """, (scan_id, workspace_id))

    connection.commit()
    deleted = cursor.rowcount > 0

    connection.close()

    return deleted
