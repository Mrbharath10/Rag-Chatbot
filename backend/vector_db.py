import os
import uuid
from pathlib import Path
from typing import Any, Dict, List, Optional

import chromadb
from dotenv import load_dotenv
from google import genai

load_dotenv(dotenv_path=Path(__file__).resolve().parent / ".env", override=True)

api_key = os.getenv("GEMINI_API_KEY")

client = genai.Client(api_key=api_key)

EMBEDDING_MODEL = "gemini-embedding-2"

# Deterministic persistent ChromaDB at project root
CHROMA_DB_PATH = str(Path(__file__).resolve().parent.parent / "chroma_db")

chroma_client = chromadb.PersistentClient(path=CHROMA_DB_PATH)

collection = chroma_client.get_or_create_collection(name="rag_documents")


def create_embedding(text: str) -> List[float]:
    result = client.models.embed_content(
        model=EMBEDDING_MODEL,
        contents=text,
    )
    return result.embeddings[0].values


def add_document(
    chunks: List[str],
    filename: str,
    user_id: Optional[int] = None,
    document_id: Optional[int] = None,
) -> int:
    if not chunks:
        return 0

    embeddings = [create_embedding(chunk) for chunk in chunks]
    ids = [str(uuid.uuid4()) for _ in chunks]

    metadatas: List[Dict[str, Any]] = []
    for index in range(len(chunks)):
        meta: Dict[str, Any] = {
            "source": filename,
            "chunk_id": index,
        }
        if user_id is not None:
            meta["user_id"] = int(user_id)
        if document_id is not None:
            meta["document_id"] = int(document_id)
        metadatas.append(meta)

    collection.add(
        ids=ids,
        embeddings=embeddings,
        documents=chunks,
        metadatas=metadatas,
    )

    return len(chunks)


def delete_document_vectors(
    document_id: Optional[int] = None,
    filename: Optional[str] = None,
    user_id: Optional[int] = None,
) -> int:
    """Delete vectors associated with a document from ChromaDB."""
    where_filter: Optional[Dict[str, Any]] = None
    if document_id is not None:
        where_filter = {"document_id": int(document_id)}
    elif filename is not None and user_id is not None:
        where_filter = {"$and": [{"source": filename}, {"user_id": int(user_id)}]}
    elif filename is not None:
        where_filter = {"source": filename}

    if not where_filter:
        return 0

    existing = collection.get(where=where_filter)
    ids = existing.get("ids") or []
    if ids:
        collection.delete(ids=ids)
    return len(ids)


def get_document_chunks(
    document_id: Optional[int] = None,
    filename: Optional[str] = None,
    user_id: Optional[int] = None,
) -> List[Dict[str, Any]]:
    """Retrieve stored chunks for a document ordered by chunk_id."""
    where_filter: Optional[Dict[str, Any]] = None
    if document_id is not None:
        res = collection.get(where={"document_id": int(document_id)}, include=["documents", "metadatas"])
        if not res.get("ids") and filename:
            where_filter = {"source": filename}
        else:
            where_filter = None
    elif filename is not None:
        where_filter = {"source": filename}

    if where_filter is not None:
        res = collection.get(where=where_filter, include=["documents", "metadatas"])
    elif document_id is None:
        res = collection.get(include=["documents", "metadatas"])

    rows = []
    for vec_id, doc, meta in zip(
        res.get("ids") or [],
        res.get("documents") or [],
        res.get("metadatas") or [],
    ):
        if user_id is not None and meta and "user_id" in meta and int(meta["user_id"]) != int(user_id):
            continue
        rows.append({"id": vec_id, "document": doc, "metadata": meta or {}})

    rows.sort(key=lambda item: item["metadata"].get("chunk_id", 0))
    return rows


def get_collection_count() -> int:
    return collection.count()


def list_all_chunks(
    limit: int = 50,
    offset: int = 0,
    search: Optional[str] = None,
) -> Dict[str, Any]:
    """List vector chunks in ChromaDB for the Admin Database Viewer."""
    res = collection.get(include=["documents", "metadatas"])
    ids = res.get("ids") or []
    docs = res.get("documents") or []
    metas = res.get("metadatas") or []

    combined = []
    q = (search or "").strip().lower()
    for vec_id, doc, meta in zip(ids, docs, metas):
        meta = meta or {}
        if q:
            haystack = f"{vec_id} {doc} {meta.get('source', '')} {meta.get('user_id', '')} {meta.get('document_id', '')}".lower()
            if q not in haystack:
                continue
        combined.append(
            {
                "vector_id": vec_id,
                "document_id": meta.get("document_id"),
                "user_id": meta.get("user_id"),
                "source": meta.get("source"),
                "chunk_id": meta.get("chunk_id"),
                "content_preview": doc[:300] + ("..." if len(doc) > 300 else ""),
                "char_length": len(doc),
            }
        )

    total = len(combined)
    sliced = combined[offset : offset + limit]
    return {"total": total, "rows": sliced}