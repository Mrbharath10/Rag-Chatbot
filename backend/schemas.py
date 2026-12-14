
from datetime import datetime
from typing import Any, Dict, List, Optional

from pydantic import BaseModel, EmailStr, Field


# -------------------------
# Authentication Schemas
# -------------------------

class UserCreate(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str = Field(min_length=4, max_length=128)
    full_name: Optional[str] = Field(default=None, max_length=100)


class UserLogin(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str


class DemoLoginRequest(BaseModel):
    role: str = Field(default="user", pattern="^(user|admin)$")
    create_fake: bool = False
    full_name: Optional[str] = Field(default=None, max_length=100)


class UserResponse(BaseModel):
    id: int
    email: str
    role: str
    full_name: Optional[str] = None
    is_active: bool = True

    class Config:
        from_attributes = True


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    role: str


# -------------------------
# Document & Chat Schemas
# -------------------------

class DocumentResponse(BaseModel):
    id: int
    filename: str
    mime_type: str
    size_bytes: int
    chunk_count: int = 0
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


class ConversationBrief(BaseModel):
    id: int
    title: Optional[str] = None
    language: str = "auto"
    created_at: datetime
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class MessageResponse(BaseModel):
    id: int
    conversation_id: int
    sender: str
    content: str
    language: Optional[str] = None
    sources: List[Dict[str, Any]] = []
    created_at: datetime


# -------------------------
# Admin Schemas
# -------------------------

class AdminStats(BaseModel):
    total_users: int
    active_users: int
    total_conversations: int
    total_documents: int
    total_messages: int
    total_vector_chunks: int = 0


class AdminUserBrief(BaseModel):
    id: int
    email: str
    full_name: Optional[str] = None
    role: str
    is_active: bool
    created_at: datetime
    document_count: int = 0
    conversation_count: int = 0

    class Config:
        from_attributes = True


class AdminConversationBrief(BaseModel):
    id: int
    title: Optional[str] = None
    language: str = "auto"
    message_count: int = 0
    created_at: datetime

    class Config:
        from_attributes = True


class AdminDocumentBrief(BaseModel):
    id: int
    user_id: int
    owner_email: Optional[str] = None
    owner_name: Optional[str] = None
    filename: str
    mime_type: str
    size_bytes: int
    chunk_count: int = 0
    status: str
    created_at: datetime

    class Config:
        from_attributes = True


class AdminUserDetail(BaseModel):
    id: int
    email: str
    full_name: Optional[str] = None
    role: str
    is_active: bool
    is_email_verified: bool = False
    created_at: datetime
    conversations: List[AdminConversationBrief] = []
    documents: List[AdminDocumentBrief] = []

    class Config:
        from_attributes = True


class AdminUserUpdate(BaseModel):
    is_active: Optional[bool] = None
    role: Optional[str] = Field(default=None, pattern="^(user|admin)$")


class AuditLogEntry(BaseModel):
    id: int
    timestamp: datetime
    admin_user_id: int
    admin_email: Optional[str] = None
    action: str
    target_user_id: Optional[int] = None
    target_document_id: Optional[int] = None
    details: Optional[str] = None

    class Config:
        from_attributes = True
