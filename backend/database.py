import os
from pathlib import Path

from dotenv import load_dotenv
from sqlalchemy import create_engine, text
from sqlalchemy.orm import declarative_base, sessionmaker

ENV_PATH = Path(__file__).resolve().parent / ".env"
load_dotenv(dotenv_path=ENV_PATH, override=True)

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:1234@localhost:5432/rag_chatbot",
)

engine = create_engine(DATABASE_URL, pool_pre_ping=True)

SessionLocal = sessionmaker(
    autocommit=False,
    autoflush=False,
    bind=engine,
)

Base = declarative_base()


def ensure_schema():
    """Create missing tables and safely add new columns on existing tables."""
    Base.metadata.create_all(bind=engine)
    migrations = [
        "ALTER TABLE uploaded_documents ADD COLUMN IF NOT EXISTS chunk_count INTEGER NOT NULL DEFAULT 0",
        "ALTER TABLE conversations ADD COLUMN IF NOT EXISTS language VARCHAR(30) NOT NULL DEFAULT 'auto'",
        "ALTER TABLE conversations ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP",
        "ALTER TABLE messages ADD COLUMN IF NOT EXISTS language VARCHAR(30)",
        "ALTER TABLE messages ADD COLUMN IF NOT EXISTS sources_json TEXT",
    ]
    with engine.begin() as conn:
        for stmt in migrations:
            conn.execute(text(stmt))


def get_db():
    db = SessionLocal()

    try:
        yield db
    finally:
        db.close()