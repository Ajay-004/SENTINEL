from typing import Literal, Optional

from pydantic import BaseModel, Field


class UserProfile(BaseModel):
    uid: str
    email: Optional[str] = None
    name: str = "Employee"
    role: Literal["admin", "employee"] = "employee"
    department: Optional[str] = None
    empId: Optional[str] = None
    phone: Optional[str] = None
    active: bool = True
    permissions: list[str] = []
    createdAt: Optional[str] = None


class RegisterRequest(BaseModel):
    name: Optional[str] = Field(default=None, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=40)
    department: Optional[str] = Field(default=None, max_length=120)
    empId: Optional[str] = Field(default=None, max_length=60)


class ProfileUpdate(BaseModel):
    name: Optional[str] = Field(default=None, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=40)
    department: Optional[str] = Field(default=None, max_length=120)
    empId: Optional[str] = Field(default=None, max_length=60)


class RoleUpdate(BaseModel):
    role: Literal["admin", "employee"]
    active: Optional[bool] = None


class AdminUserCreate(BaseModel):
    email: str = Field(min_length=5, max_length=200)
    password: str = Field(min_length=8, max_length=128)
    name: Optional[str] = Field(default=None, max_length=120)
    department: Optional[str] = Field(default=None, max_length=120)
    empId: Optional[str] = Field(default=None, max_length=60)
    role: Literal["admin", "employee"] = "employee"


class Source(BaseModel):
    documentId: str
    documentName: str
    page: int
    chunkId: Optional[str] = None
    score: float = 0.0
    category: Optional[str] = None
    version: Optional[int] = None


class QueryRequest(BaseModel):
    question: str = Field(min_length=2, max_length=2000)
    conversationId: Optional[str] = None
    documentId: Optional[str] = None


class QueryResponse(BaseModel):
    answer: str
    answered: bool
    sources: list[Source] = []
    conversationId: str
    messageId: str
    responseTimeMs: int


class UnansweredCreate(BaseModel):
    question: str = Field(min_length=2, max_length=2000)
    conversationId: Optional[str] = None
    messageId: Optional[str] = None
    sources: list[Source] = []


class UnansweredUpdate(BaseModel):
    status: Literal["open", "resolved"]
    notes: Optional[str] = Field(default=None, max_length=2000)


class SettingsUpdate(BaseModel):
    retentionDays: Optional[int] = Field(default=None, ge=7, le=3650)
    allowEmployeeUpload: Optional[bool] = None
    ocrEnabled: Optional[bool] = None
    minRelevance: Optional[float] = Field(default=None, ge=0, le=1)


class DocumentUpdateMeta(BaseModel):
    category: Optional[str] = None
    aclEmployee: Optional[bool] = None
    aclAdmin: Optional[bool] = None
    departments: Optional[list[str]] = None
    active: Optional[bool] = None


class EditedDocumentCreate(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    content: str = Field(min_length=2, max_length=20000)
    sourceDocumentId: Optional[str] = None
    unansweredId: Optional[str] = None
    operation: Literal["replace", "append", "prepend"] = "replace"
    category: Optional[str] = Field(default=None, max_length=80)
    description: Optional[str] = Field(default=None, max_length=1000)
    aclEmployee: bool = True
    department: Optional[str] = Field(default="ALL", max_length=80)
