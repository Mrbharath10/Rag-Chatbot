import json
from datetime import datetime
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from .auth import get_current_user
from .database import get_db
from .llm import (
    expand_multilingual_queries,
    generate_answer,
    get_no_info_message,
)
from .models import Conversation, Message, UploadedDocument, User
from .schemas import ConversationBrief, MessageResponse
from .search import search_documents_multi

router = APIRouter(tags=["Chat"])


class AskRequest(BaseModel):
    question: str
    conversation_id: Optional[int] = None
    language: str = Field(default="auto", max_length=30)
    top_k: int = Field(default=5, ge=1, le=10)


@router.get("/conversations", response_model=List[ConversationBrief])
def list_conversations(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return (
        db.query(Conversation)
        .filter(Conversation.user_id == current_user.id)
        .order_by(Conversation.updated_at.desc(), Conversation.id.desc())
        .all()
    )


@router.get("/conversations/{conversation_id}/messages", response_model=List[MessageResponse])
def get_conversation_messages(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.user_id == current_user.id,
        )
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conversation_id)
        .order_by(Message.created_at.asc(), Message.id.asc())
        .all()
    )
    output: List[MessageResponse] = []
    for m in msgs:
        parsed_sources = []
        if m.sources_json:
            try:
                parsed_sources = json.loads(m.sources_json)
            except Exception:
                parsed_sources = []
        output.append(
            MessageResponse(
                id=m.id,
                conversation_id=m.conversation_id,
                sender=m.sender,
                content=m.content,
                language=m.language,
                sources=parsed_sources,
                created_at=m.created_at,
            )
        )
    return output


@router.delete("/conversations/{conversation_id}")
def delete_conversation(
    conversation_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    conv = (
        db.query(Conversation)
        .filter(
            Conversation.id == conversation_id,
            Conversation.user_id == current_user.id,
        )
        .first()
    )
    if not conv:
        raise HTTPException(status_code=404, detail="Conversation not found")

    db.query(Message).filter(Message.conversation_id == conversation_id).delete()
    db.delete(conv)
    db.commit()
    return {"message": "Conversation deleted", "conversation_id": conversation_id}


@router.post("/ask")
def ask(
    payload: AskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    question = payload.question.strip()
    if not question:
        raise HTTPException(status_code=400, detail="Question cannot be empty")

    language = (payload.language or "auto").strip().lower()

    # Load or create conversation in PostgreSQL
    if payload.conversation_id is not None:
        conv = (
            db.query(Conversation)
            .filter(
                Conversation.id == payload.conversation_id,
                Conversation.user_id == current_user.id,
            )
            .first()
        )
        if not conv:
            raise HTTPException(status_code=404, detail="Conversation not found")
        conv.language = language
        conv.updated_at = datetime.utcnow()
    else:
        short_title = question[:70] + ("..." if len(question) > 70 else "")
        conv = Conversation(
            user_id=current_user.id,
            title=short_title,
            language=language,
            created_at=datetime.utcnow(),
            updated_at=datetime.utcnow(),
        )
        db.add(conv)
        db.commit()
        db.refresh(conv)

    # Fetch recent history before inserting current question
    past_msgs = (
        db.query(Message)
        .filter(Message.conversation_id == conv.id)
        .order_by(Message.created_at.asc(), Message.id.asc())
        .all()
    )
    history = [{"sender": m.sender, "content": m.content} for m in past_msgs[-8:]]

    # Save user message
    user_msg = Message(
        conversation_id=conv.id,
        sender="user",
        content=question,
        language=language,
    )
    db.add(user_msg)
    db.commit()

    # Check if user has uploaded any documents
    user_doc_count = (
        db.query(UploadedDocument)
        .filter(
            UploadedDocument.user_id == current_user.id,
            UploadedDocument.status == "ready",
        )
        .count()
    )

    try:
        queries = expand_multilingual_queries(question)
        chunks = search_documents_multi(
            queries,
            top_k=payload.top_k,
            user_id=current_user.id,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Search failed: {e}")

    if not chunks:
        if user_doc_count == 0:
            answer_text = (
                "Neenga innum endha document-um upload pannala. First oru document upload pannunga!"
                if language == "tanglish"
                else get_no_info_message(language)
            )
        else:
            answer_text = get_no_info_message(language)

        assistant_msg = Message(
            conversation_id=conv.id,
            sender="assistant",
            content=answer_text,
            language=language,
            sources_json="[]",
        )
        db.add(assistant_msg)
        db.commit()
        return {
            "answer": answer_text,
            "sources": [],
            "conversation_id": conv.id,
            "conversation_title": conv.title,
            "language": language,
        }

    context = "\n\n".join(
        f"[Source: {c['metadata'].get('source', 'document')}, Chunk {c['metadata'].get('chunk_id', 0)}]\n{c['document']}"
        for c in chunks
    )

    try:
        answer = generate_answer(
            question=question,
            context=context,
            language=language,
            history=history,
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"LLM error: {e}")

    sources_payload = [{"metadata": c["metadata"], "distance": c.get("distance")} for c in chunks]

    assistant_msg = Message(
        conversation_id=conv.id,
        sender="assistant",
        content=answer,
        language=language,
        sources_json=json.dumps(sources_payload),
    )
    conv.updated_at = datetime.utcnow()
    db.add(assistant_msg)
    db.commit()

    return {
        "answer": answer,
        "sources": sources_payload,
        "conversation_id": conv.id,
        "conversation_title": conv.title,
        "language": language,
    }