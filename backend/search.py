from typing import Any, Dict, List, Optional

try:
    from .vector_db import collection, create_embedding
except ImportError:
    from vector_db import collection, create_embedding


def search_documents(
    query: str,
    top_k: int = 4,
    user_id: Optional[int] = None,
) -> List[Dict[str, Any]]:
    total = collection.count()
    if total == 0:
        return []

    query_embedding = create_embedding(query)

    query_kwargs: Dict[str, Any] = {
        "query_embeddings": [query_embedding],
        "n_results": min(top_k, total),
    }
    if user_id is not None:
        query_kwargs["where"] = {"user_id": int(user_id)}

    try:
        results = collection.query(**query_kwargs)
    except Exception:
        # If user has no tagged chunks yet (or empty where match), return empty
        return []

    if not results.get("documents") or not results["documents"][0]:
        return []

    documents = results["documents"][0]
    distances = results["distances"][0]
    metadatas = results["metadatas"][0]

    output: List[Dict[str, Any]] = []
    for document, distance, metadata in zip(documents, distances, metadatas):
        output.append(
            {
                "document": document,
                "distance": distance,
                "metadata": metadata or {},
            }
        )

    return output


def search_documents_multi(
    queries: List[str],
    top_k: int = 5,
    user_id: Optional[int] = None,
) -> List[Dict[str, Any]]:
    """Run vector search across original + translated queries and merge best chunks."""
    seen: Dict[tuple, Dict[str, Any]] = {}
    for q in queries:
        q = (q or "").strip()
        if not q:
            continue
        hits = search_documents(q, top_k=top_k, user_id=user_id)
        for item in hits:
            meta = item.get("metadata") or {}
            key = (meta.get("document_id"), meta.get("source"), meta.get("chunk_id"), item["document"][:60])
            if key not in seen or item["distance"] < seen[key]["distance"]:
                seen[key] = item

    merged = sorted(seen.values(), key=lambda x: x["distance"])
    return merged[:top_k]