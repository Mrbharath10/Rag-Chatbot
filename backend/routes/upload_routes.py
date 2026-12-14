import os
import tempfile
from pathlib import Path
from typing import List

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.orm import Session

from ..auth import get_current_user
from ..chunking import create_chunks
from ..database import get_db
from ..document_processor import extract_text
from ..models import UploadedDocument, User
from ..schemas import DocumentResponse
from ..vector_db import add_document, delete_document_vectors

router = APIRouter(tags=["Documents"])

ALLOWED_EXTENSIONS = {
    ".pdf", ".docx", ".txt", ".md", ".json", ".csv", ".xlsx", ".xlsm"
}
MAX_FILE_SIZE = 10 * 1024 * 1024


@router.get("/documents", response_model=List[DocumentResponse])
def list_my_documents(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    docs = (
        db.query(UploadedDocument)
        .filter(UploadedDocument.user_id == current_user.id)
        .order_by(UploadedDocument.created_at.desc())
        .all()
    )
    return docs


@router.delete("/documents/{document_id}")
def delete_my_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = (
        db.query(UploadedDocument)
        .filter(
            UploadedDocument.id == document_id,
            UploadedDocument.user_id == current_user.id,
        )
        .first()
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")

    deleted_vectors = delete_document_vectors(
        document_id=doc.id,
        filename=doc.filename,
        user_id=current_user.id,
    )
    db.delete(doc)
    db.commit()
    return {
        "message": "Document deleted",
        "document_id": document_id,
        "vectors_removed": deleted_vectors,
    }


@router.post("/upload")
async def upload_document(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    extension = Path(file.filename or "").suffix.lower()

    if extension not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail="Unsupported file type. Upload PDF, DOCX, TXT, MD, JSON, CSV, or XLSX.",
        )

    temp_path = None
    document_record = None

    try:
        content = await file.read(MAX_FILE_SIZE + 1)

        if not content:
            raise HTTPException(status_code=400, detail="The uploaded file is empty.")

        if len(content) > MAX_FILE_SIZE:
            raise HTTPException(status_code=413, detail="Maximum file size is 10 MB.")

        with tempfile.NamedTemporaryFile(suffix=extension, delete=False) as temp_file:
            temp_file.write(content)
            temp_path = temp_file.name

        clean_filename = Path(file.filename or "document").name
        document_record = UploadedDocument(
            user_id=current_user.id,
            filename=clean_filename,
            mime_type=file.content_type or "application/octet-stream",
            size_bytes=len(content),
            chunk_count=0,
            status="processing",
        )
        db.add(document_record)
        db.commit()
        db.refresh(document_record)

        text = extract_text(temp_path)

        if not text.strip():
            raise HTTPException(
                status_code=400,
                detail="No readable text was found in this document.",
            )

        chunks = create_chunks(text)

        if not chunks:
            raise HTTPException(
                status_code=400,
                detail="Could not create text chunks from this document.",
            )

        count = add_document(
            chunks,
            clean_filename,
            user_id=current_user.id,
            document_id=document_record.id,
        )

        document_record.chunk_count = count
        document_record.status = "ready"
        db.commit()
        db.refresh(document_record)

        return {
            "message": "Document uploaded successfully",
            "filename": document_record.filename,
            "chunks_created": count,
            "document_id": document_record.id,
            "size_bytes": document_record.size_bytes,
            "mime_type": document_record.mime_type,
            "status": document_record.status,
            "created_at": document_record.created_at.isoformat(),
        }

    except HTTPException:
        if document_record is not None:
            document_record.status = "failed"
            db.commit()
        raise

    except Exception as exc:
        db.rollback()

        if document_record is not None:
            try:
                document_record.status = "failed"
                db.commit()
            except Exception:
                db.rollback()

        raise HTTPException(
            status_code=500,
            detail=f"Document processing failed: {str(exc)}",
        )

    finally:
        await file.close()
        if temp_path and os.path.exists(temp_path):
            os.remove(temp_path)
