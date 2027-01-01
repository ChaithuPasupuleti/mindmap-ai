import json
import sqlite3
from contextlib import contextmanager
from pathlib import Path
from typing import Annotated, Any, Literal

from fastapi import APIRouter, Header, HTTPException
from pydantic import BaseModel, StringConstraints

DB_PATH = Path(__file__).with_name("history.db")
router = APIRouter(prefix="/history")

# A random ID made by each visitor's browser, so people only see their own items
Owner = Annotated[str, Header(alias="X-Client-Id", min_length=8, max_length=64)]


@contextmanager
def db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    try:
        with conn:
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
    columns = [row["name"] for row in conn.execute("PRAGMA table_info(items)")]
    if "owner" not in columns:
        conn.execute("ALTER TABLE items ADD COLUMN owner TEXT NOT NULL DEFAULT ''")


class NewItem(BaseModel):
    kind: Literal["map", "video"]
    topic: Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=300)]
    data: dict[str, Any]


class ItemData(BaseModel):
    data: dict[str, Any]


def check_size(data: dict) -> str:
    text = json.dumps(data)
    if len(text) > 200_000:
        raise HTTPException(status_code=413, detail="Too large to save")
    return text


@router.post("")
def save(item: NewItem, owner: Owner):
    text = check_size(item.data)
    with db() as conn:
        if item.kind == "video":
            conn.execute(
                "DELETE FROM items WHERE owner = ? AND kind = 'video' AND topic = ? "
                "AND json_extract(data, '$.language') = ?",
                (owner, item.topic, item.data.get("language")),
            )
        cursor = conn.execute(
            "INSERT INTO items (kind, topic, data, owner, created_at) VALUES (?, ?, ?, ?, datetime('now'))",
            (item.kind, item.topic, text, owner),
        )
        return {"id": cursor.lastrowid}


@router.get("")
def list_items(owner: Owner):
    with db() as conn:
        rows = conn.execute(
            "SELECT id, kind, topic, created_at, json_extract(data, '$.language') AS language "
            "FROM items WHERE owner = ? ORDER BY id DESC LIMIT 100",
            (owner,),
        ).fetchall()
    return [dict(row) for row in rows]


@router.get("/{item_id}")
def get_item(item_id: int, owner: Owner):
    with db() as conn:
        row = conn.execute(
            "SELECT id, kind, topic, data, created_at FROM items WHERE id = ? AND owner = ?",
            (item_id, owner),
        ).fetchone()
    if row is None:
        raise HTTPException(status_code=404, detail="Not found")
    return {**dict(row), "data": json.loads(row["data"])}


@router.put("/{item_id}")
def update_item(item_id: int, body: ItemData, owner: Owner):
    text = check_size(body.data)
    with db() as conn:
        cursor = conn.execute(
            "UPDATE items SET data = ? WHERE id = ? AND owner = ?", (text, item_id, owner)
        )
    if cursor.rowcount == 0:
        raise HTTPException(status_code=404, detail="Not found")
    return {"id": item_id}


@router.delete("/{item_id}")
def delete_item(item_id: int, owner: Owner):
    with db() as conn:
        cursor = conn.execute("DELETE FROM items WHERE id = ? AND owner = ?", (item_id, owner))
    if cursor.rowcount == 0:
        raise HTTPException(status_code=404, detail="Not found")
    return {"deleted": item_id}