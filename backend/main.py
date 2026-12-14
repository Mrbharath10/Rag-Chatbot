from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from .ask_routes import router as ask_router
from .auth import hash_password
from .database import SessionLocal, engine, ensure_schema
from .models import UploadedDocument, User
from .routes.admin_routes import router as admin_router
from .routes.auth_routes import router as auth_router
from .routes.upload_routes import router as upload_router
from .vector_db import collection, get_collection_count

# Ensure PostgreSQL tables & columns are ready
ensure_schema()


def _bootstrap_defaults():
    """Ensure a default admin account exists and backfill legacy chunk metadata."""
    db = SessionLocal()
    try:
        legacy_local_admin = db.query(User).filter(User.email == "admin@rag.local").first()
        if legacy_local_admin:
            legacy_local_admin.email = "admin@ragchatbot.com"
            db.commit()

        admin_exists = db.query(User).filter(User.role == "admin").first()
        if not admin_exists:
            default_admin = User(
                full_name="System Admin",
                email="admin@ragchatbot.com",
                password_hash=hash_password("Admin@1234"),
                role="admin",
                is_email_verified=True,
                is_active=True,
            )
            db.add(default_admin)
            db.commit()

        # Backfill user_id/document_id onto legacy ChromaDB chunks if matched by filename
        docs = db.query(UploadedDocument).all()
        if docs and collection.count() > 0:
            res = collection.get(include=["metadatas"])
            ids = res.get("ids") or []
            metas = res.get("metadatas") or []
            doc_by_name = {d.filename: d for d in docs}
            update_ids = []
            update_metas = []
            counts_by_doc = {}
            for vec_id, meta in zip(ids, metas):
                meta = dict(meta or {})
                src = meta.get("source")
                doc = doc_by_name.get(src)
                if doc:
                    counts_by_doc[doc.id] = counts_by_doc.get(doc.id, 0) + 1
                    if "user_id" not in meta or "document_id" not in meta:
                        meta["user_id"] = int(doc.user_id)
                        meta["document_id"] = int(doc.id)
                        update_ids.append(vec_id)
                        update_metas.append(meta)
            if update_ids:
                collection.update(ids=update_ids, metadatas=update_metas)
            for doc in docs:
                if (doc.chunk_count or 0) == 0 and counts_by_doc.get(doc.id, 0) > 0:
                    doc.chunk_count = counts_by_doc[doc.id]
            db.commit()
    except Exception as exc:
        db.rollback()
        print("Bootstrap warning:", exc)
    finally:
        db.close()


_bootstrap_defaults()

# Create FastAPI application
app = FastAPI(
    title="RAG Chatbot API",
    description="Backend API for Multilingual RAG Chatbot with Authentication & Admin DB Viewer",
    version="2.0.0",
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register application routes
app.include_router(auth_router)
app.include_router(admin_router)
app.include_router(upload_router)
app.include_router(ask_router)


@app.get("/")
def root():
    return {"message": "RAG Chatbot API is running"}


@app.get("/health")
def health_check():
    db_ok = False
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        db_ok = True
    except Exception:
        db_ok = False

    return {
        "status": "ok" if db_ok else "degraded",
        "postgresql": "connected" if db_ok else "disconnected",
        "chromadb_chunks": get_collection_count(),
    }


@app.get("/test")
def test():
    return {"message": "FastAPI is working"}