import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Annotated, Any, Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, StringConstraints

DB_PATH = Path(__file__).with_name("history.db")
router = APIRouter(prefix="/history")


@contextmanager
def db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        with conn:  # commits on success, rolls back on error
            yield conn
    finally:
        conn.close()


with db() as conn:
    conn.execute("""
        CREATE TABLE IF NOT EXISTS items (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            kind TEXT NOT NULL,
            topic TEXT NOT NULL,
            data TEXT NOT NULL,
            created_at TEXT DEFAULT (datetime('now', 'localtime'))
        )
    """)


class NewItem(BaseModel):
    kind: Literal["map", "video"]
    topic: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
    data: dict[str, Any]


class ItemData(BaseModel):
    data: dict[str, Any]


@router.post("")
def save(item: NewItem):
    with db() as conn:
        if item.kind == "video":
            conn.execute(
                "DELETE FROM items WHERE kind = 'video' AND topic = ? "
                "AND json_extract(data, '$.language') = ?",
                (item.topic, item.data.get("language")),
            )
        cursor = conn.execute(
            "INSERT INTO items (kind, topic, data) VALUES (?, ?, ?)",
            (item.kind, item.topic, json.dumps(item.data)),
        )
        return {"id": cursor.lastrowid}


@router.get("")
def list_items():
    with db() as conn:
        rows = conn.execute(
            "SELECT id, kind, topic, created_at, json_extract(data, '$.language') AS language FROM items ORDER BY id DESC LIMIT 100"
        ).fetchall()
    return [dict(row) for row in rows]


@router.get("/{item_id}")
def get_item(item_id: int):
    with db() as conn:
        row = conn.execute("SELECT * FROM items WHERE id = ?", (item_id,)).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Not found")
    return {**dict(row), "data": json.loads(row["data"])}


@router.put("/{item_id}")
def update_item(item_id: int, body: ItemData):
    with db() as conn:
        cursor = conn.execute(
            "UPDATE items SET data = ? WHERE id = ?", (json.dumps(body.data), item_id)
        )
    if cursor.rowcount == 0:
        raise HTTPException(status_code=404, detail="Not found")
    return {"id": item_id}


@router.delete("/{item_id}")
def delete_item(item_id: int):
    with db() as conn:
        cursor = conn.execute("DELETE FROM items WHERE id = ?", (item_id,))
    if cursor.rowcount == 0:
        raise HTTPException(status_code=404, detail="Not found")
    return {"deleted": item_id}