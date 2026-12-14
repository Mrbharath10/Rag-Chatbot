import json
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, inspect, text
from sqlalchemy.orm import Session

from .. import dependencies, models, schemas
from ..database import engine, get_db
from ..vector_db import (
    delete_document_vectors,
    get_collection_count,
    get_document_chunks,
    list_all_chunks,
)

router = APIRouter(
    prefix="/admin",
    tags=["Admin"],
    dependencies=[Depends(dependencies.admin_required)],
)

ALLOWED_TABLES = [
    "users",
    "uploaded_documents",
    "conversations",
    "messages",
    "audit_logs",
]


def _record_audit(
    db: Session,
    admin_user_id: int,
    action: str,
    target_user_id: Optional[int] = None,
    target_document_id: Optional[int] = None,
    details: Optional[str] = None,
) -> None:
    log = models.AuditLog(
        admin_user_id=admin_user_id,
        action=action,
        target_user_id=target_user_id,
        target_document_id=target_document_id,
        details=details,
    )
    db.add(log)
    db.commit()


@router.get("/stats", response_model=schemas.AdminStats)
def get_stats(db: Session = Depends(get_db)):
    total_users = db.query(models.User).count()
    active_users = (
        db.query(models.User)
        .filter(models.User.is_active == True)  # noqa: E712
        .count()
    )
    total_conversations = db.query(models.Conversation).count()
    total_documents = db.query(models.UploadedDocument).count()
    total_messages = db.query(models.Message).count()
    total_vector_chunks = get_collection_count()

    return schemas.AdminStats(
        total_users=total_users,
        active_users=active_users,
        total_conversations=total_conversations,
        total_documents=total_documents,
        total_messages=total_messages,
        total_vector_chunks=total_vector_chunks,
    )


@router.get("/users", response_model=List[schemas.AdminUserBrief])
def list_users(db: Session = Depends(get_db)):
    users = db.query(models.User).order_by(models.User.id.asc()).all()
    doc_counts = dict(
        db.query(models.UploadedDocument.user_id, func.count(models.UploadedDocument.id))
        .group_by(models.UploadedDocument.user_id)
        .all()
    )
    conv_counts = dict(
        db.query(models.Conversation.user_id, func.count(models.Conversation.id))
        .group_by(models.Conversation.user_id)
        .all()
    )
    return [
        schemas.AdminUserBrief(
            id=user.id,
            email=user.email,
            full_name=user.full_name,
            role=user.role,
            is_active=user.is_active,
            created_at=user.created_at,
            document_count=doc_counts.get(user.id, 0),
            conversation_count=conv_counts.get(user.id, 0),
        )
        for user in users
    ]


@router.get("/users/{user_id}", response_model=schemas.AdminUserDetail)
def get_user_detail(user_id: int, db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    conversations = (
        db.query(models.Conversation)
        .filter(models.Conversation.user_id == user_id)
        .order_by(models.Conversation.created_at.desc())
        .all()
    )
    conv_ids = [c.id for c in conversations]
    msg_counts: Dict[int, int] = {}
    if conv_ids:
        msg_counts = dict(
            db.query(models.Message.conversation_id, func.count(models.Message.id))
            .filter(models.Message.conversation_id.in_(conv_ids))
            .group_by(models.Message.conversation_id)
            .all()
        )

    documents = (
        db.query(models.UploadedDocument)
        .filter(models.UploadedDocument.user_id == user_id)
        .order_by(models.UploadedDocument.created_at.desc())
        .all()
    )

    return schemas.AdminUserDetail(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        is_active=user.is_active,
        is_email_verified=user.is_email_verified,
        created_at=user.created_at,
        conversations=[
            schemas.AdminConversationBrief(
                id=c.id,
                title=c.title,
                language=c.language or "auto",
                message_count=msg_counts.get(c.id, 0),
                created_at=c.created_at,
            )
            for c in conversations
        ],
        documents=[
            schemas.AdminDocumentBrief(
                id=d.id,
                user_id=d.user_id,
                owner_email=user.email,
                owner_name=user.full_name,
                filename=d.filename,
                mime_type=d.mime_type,
                size_bytes=d.size_bytes,
                chunk_count=d.chunk_count or 0,
                status=d.status,
                created_at=d.created_at,
            )
            for d in documents
        ],
    )


@router.patch("/users/{user_id}", response_model=schemas.AdminUserBrief)
def update_user(
    user_id: int,
    payload: schemas.AdminUserUpdate,
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(dependencies.admin_required),
):
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if user.id == current_admin.id:
        if payload.is_active is False:
            raise HTTPException(status_code=400, detail="Cannot deactivate your own admin account")
        if payload.role and payload.role != "admin":
            raise HTTPException(status_code=400, detail="Cannot demote your own admin account")

    changes = []
    if payload.is_active is not None and payload.is_active != user.is_active:
        user.is_active = payload.is_active
        changes.append(f"is_active={payload.is_active}")
    if payload.role is not None and payload.role != user.role:
        user.role = payload.role
        changes.append(f"role={payload.role}")

    db.commit()
    db.refresh(user)

    if changes:
        _record_audit(
            db,
            admin_user_id=current_admin.id,
            action="UPDATE_USER",
            target_user_id=user.id,
            details=f"Updated {user.email}: {', '.join(changes)}",
        )

    doc_count = (
        db.query(models.UploadedDocument)
        .filter(models.UploadedDocument.user_id == user.id)
        .count()
    )
    conv_count = (
        db.query(models.Conversation)
        .filter(models.Conversation.user_id == user.id)
        .count()
    )

    return schemas.AdminUserBrief(
        id=user.id,
        email=user.email,
        full_name=user.full_name,
        role=user.role,
        is_active=user.is_active,
        created_at=user.created_at,
        document_count=doc_count,
        conversation_count=conv_count,
    )


@router.get("/documents", response_model=List[schemas.AdminDocumentBrief])
def list_all_documents(db: Session = Depends(get_db)):
    rows = (
        db.query(models.UploadedDocument, models.User)
        .join(models.User, models.UploadedDocument.user_id == models.User.id)
        .order_by(models.UploadedDocument.created_at.desc())
        .all()
    )
    return [
        schemas.AdminDocumentBrief(
            id=doc.id,
            user_id=doc.user_id,
            owner_email=owner.email,
            owner_name=owner.full_name,
            filename=doc.filename,
            mime_type=doc.mime_type,
            size_bytes=doc.size_bytes,
            chunk_count=doc.chunk_count or 0,
            status=doc.status,
            created_at=doc.created_at,
        )
        for doc, owner in rows
    ]


@router.get("/documents/{document_id}/chunks")
def inspect_document_chunks(
    document_id: int,
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(dependencies.admin_required),
):
    doc = (
        db.query(models.UploadedDocument)
        .filter(models.UploadedDocument.id == document_id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    owner = db.query(models.User).filter(models.User.id == doc.user_id).first()
    chunks = get_document_chunks(
        document_id=doc.id,
        filename=doc.filename,
        user_id=doc.user_id,
    )

    _record_audit(
        db,
        admin_user_id=current_admin.id,
        action="VIEW_DOCUMENT_CHUNKS",
        target_user_id=doc.user_id,
        target_document_id=doc.id,
        details=f"Inspected {doc.filename} ({len(chunks)} chunks)",
    )

    return {
        "document": {
            "id": doc.id,
            "filename": doc.filename,
            "user_id": doc.user_id,
            "owner_email": owner.email if owner else None,
            "owner_name": owner.full_name if owner else None,
            "mime_type": doc.mime_type,
            "size_bytes": doc.size_bytes,
            "status": doc.status,
            "chunk_count": len(chunks),
            "created_at": doc.created_at.isoformat(),
        },
        "chunks": chunks,
    }


@router.delete("/documents/{document_id}")
def admin_delete_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(dependencies.admin_required),
):
    doc = (
        db.query(models.UploadedDocument)
        .filter(models.UploadedDocument.id == document_id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    vectors_removed = delete_document_vectors(
        document_id=doc.id,
        filename=doc.filename,
        user_id=doc.user_id,
    )
    target_user_id = doc.user_id
    filename = doc.filename
    db.delete(doc)
    db.commit()

    _record_audit(
        db,
        admin_user_id=current_admin.id,
        action="DELETE_DOCUMENT",
        target_user_id=target_user_id,
        target_document_id=document_id,
        details=f"Deleted document {filename} ({vectors_removed} vectors removed)",
    )

    return {
        "message": "Document deleted by admin",
        "document_id": document_id,
        "vectors_removed": vectors_removed,
    }


@router.get("/conversations/{conversation_id}/messages")
def admin_get_conversation_messages(
    conversation_id: int,
    db: Session = Depends(get_db),
):
    conv = (
        db.query(models.Conversation)
        .filter(models.Conversation.id == conversation_id)
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    owner = db.query(models.User).filter(models.User.id == conv.user_id).first()
    msgs = (
        db.query(models.Message)
        .filter(models.Message.conversation_id == conversation_id)
        .order_by(models.Message.created_at.asc(), models.Message.id.asc())
        .all()
    )

    serialized = []
    for m in msgs:
        sources = []
        if m.sources_json:
            try:
                sources = json.loads(m.sources_json)
            except Exception:
                sources = []
        serialized.append(
            {
                "id": m.id,
                "sender": m.sender,
                "content": m.content,
                "language": m.language,
                "sources": sources,
                "created_at": m.created_at.isoformat() if m.created_at else None,
            }
        )

    return {
        "conversation": {
            "id": conv.id,
            "title": conv.title,
            "language": conv.language,
            "user_id": conv.user_id,
            "owner_email": owner.email if owner else None,
            "owner_name": owner.full_name if owner else None,
            "created_at": conv.created_at.isoformat() if conv.created_at else None,
        },
        "messages": serialized,
    }


@router.get("/database/tables")
def list_database_tables(db: Session = Depends(get_db)):
    insp = inspect(engine)
    existing = set(insp.get_table_names())
    tables_info = []

    with engine.connect() as conn:
        for table_name in ALLOWED_TABLES:
            if table_name not in existing:
                continue
            count = conn.execute(text(f"SELECT COUNT(*) FROM {table_name}")).scalar() or 0
            cols = [col["name"] for col in insp.get_columns(table_name)]
            tables_info.append(
                {
                    "name": table_name,
                    "source": "postgresql",
                    "row_count": count,
                    "columns": cols,
                }
            )

    tables_info.append(
        {
            "name": "chromadb_chunks",
            "source": "chromadb",
            "row_count": get_collection_count(),
            "columns": [
                "vector_id",
                "document_id",
                "user_id",
                "source",
                "chunk_id",
                "content_preview",
                "char_length",
            ],
        }
    )

    return {"tables": tables_info}


@router.get("/database/table/{table_name}")
def read_database_table(
    table_name: str,
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    if table_name == "chromadb_chunks":
        data = list_all_chunks(limit=limit, offset=offset, search=search)
        return {
            "table": "chromadb_chunks",
            "source": "chromadb",
            "columns": [
                "vector_id",
                "document_id",
                "user_id",
                "source",
                "chunk_id",
                "content_preview",
                "char_length",
            ],
            "total": data["total"],
            "rows": data["rows"],
        }

    if table_name not in ALLOWED_TABLES:
        raise HTTPException(status_code=404, detail="Unknown or restricted database table")

    insp = inspect(engine)
    cols = [col["name"] for col in insp.get_columns(table_name)]

    with engine.connect() as conn:
        all_rows_raw = conn.execute(
            text(f"SELECT * FROM {table_name} ORDER BY id DESC")
        ).mappings().all()

    q = (search or "").strip().lower()
    formatted_rows: List[Dict[str, Any]] = []
    for row in all_rows_raw:
        item: Dict[str, Any] = {}
        for col in cols:
            val = row[col]
            if col == "password_hash":
                item[col] = "[REDACTED]"
            elif hasattr(val, "isoformat"):
                item[col] = val.isoformat()
            else:
                item[col] = val
        if q:
            if not any(q in str(v).lower() for v in item.values() if v is not None):
                continue
        formatted_rows.append(item)

    total = len(formatted_rows)
    sliced = formatted_rows[offset : offset + limit]

    return {
        "table": table_name,
        "source": "postgresql",
        "columns": cols,
        "total": total,
        "rows": sliced,
    }


@router.get("/audit", response_model=List[schemas.AuditLogEntry])
def list_audit_logs(db: Session = Depends(get_db)):
    logs = (
        db.query(models.AuditLog)
        .order_by(models.AuditLog.timestamp.desc())
        .limit(100)
        .all()
    )
    admin_ids = {log.admin_user_id for log in logs}
    admins = {}
    if admin_ids:
        admins = {
            u.id: u.email
            for u in db.query(models.User).filter(models.User.id.in_(admin_ids)).all()
        }

    return [
        schemas.AuditLogEntry(
            id=log.id,
            timestamp=log.timestamp,
            admin_user_id=log.admin_user_id,
            admin_email=admins.get(log.admin_user_id),
            action=log.action,
            target_user_id=log.target_user_id,
            target_document_id=log.target_document_id,
            details=log.details,
        )
        for log in logs
    ]