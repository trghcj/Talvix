from pydantic import BaseModel, EmailStr, ConfigDict, Field, field_validator
from typing import Optional, List, Literal
from datetime import datetime
from app.db.models import ApplicationStatus, JobStatus, InterviewStatus


def _http_url(value: Optional[str]) -> Optional[str]:
    """Allow only http(s) links, so stored URLs can't become javascript: links in the UI."""
    if value is None:
        return None
    value = value.strip()
    if not value:
        return None
    lower = value.lower()
    if lower.startswith(("http://", "https://")):
        return value
    # "meet.google.com/abc" -> "https://meet.google.com/abc"; reject other schemes like javascript:
    if ":" not in value.split("/", 1)[0] and "." in value:
        return "https://" + value
    raise ValueError("Must be a web link starting with http:// or https://")

# Users
class UserBase(BaseModel):
    name: str = Field(max_length=120)
    email: EmailStr

class UserCreate(UserBase):
    firebase_uid: str

class UserResponse(UserBase):
    id: int
    is_active: bool
    is_super_admin: bool = False
    created_at: datetime

    model_config = ConfigDict(from_attributes=True)

    # Rows created before this column existed hold NULL; treat that as False.
    @field_validator("is_super_admin", mode="before")
    @classmethod
    def _null_is_false(cls, value):
        return bool(value)

# Candidates
class CandidateBase(BaseModel):
    phone: Optional[str] = None
    education: Optional[str] = None
    skills: Optional[str] = None
    experience: Optional[str] = None
    resume_url: Optional[str] = None
    profile_picture_url: Optional[str] = None

class CandidateUpdate(BaseModel):
    phone: Optional[str] = Field(None, max_length=30)
    education: Optional[str] = Field(None, max_length=255)
    skills: Optional[str] = Field(None, max_length=2000)
    experience: Optional[str] = Field(None, max_length=5000)

class CandidateResponse(CandidateBase):
    id: int
    user_id: int
    user: Optional['UserResponse'] = None
    model_config = ConfigDict(from_attributes=True)

# Organizations
CompanySize = Literal["1-10", "11-50", "51-200", "201-500", "501-1000", "1000+"]


def _blank_to_none(value):
    return value.strip() or None if isinstance(value, str) else value


class OrganizationBase(BaseModel):
    name: str
    logo_url: Optional[str] = None
    website_url: Optional[str] = None
    industry: Optional[str] = None
    company_size: Optional[str] = None
    headquarters: Optional[str] = None
    invite_code: Optional[str] = None

class OrganizationCreate(BaseModel):
    """A new company. The profile fields also seed its public careers page."""
    name: str = Field(min_length=1, max_length=120)
    website_url: Optional[str] = None
    logo_url: Optional[str] = None
    industry: Optional[str] = Field(None, max_length=80)
    company_size: Optional[CompanySize] = None
    headquarters: Optional[str] = Field(None, max_length=120)
    tagline: Optional[str] = Field(None, max_length=150)
    about: Optional[str] = Field(None, max_length=5000)
    primary_color: str = Field("#A3264A", pattern=r"^#[0-9a-fA-F]{6}$")

    _strip = field_validator("name", "industry", "headquarters", "tagline", "about", "website_url", "logo_url", mode="before")(_blank_to_none)
    _check_urls = field_validator("logo_url", "website_url")(_http_url)

class OrganizationUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=120)
    logo_url: Optional[str] = None
    website_url: Optional[str] = None
    industry: Optional[str] = Field(None, max_length=80)
    company_size: Optional[CompanySize] = None
    headquarters: Optional[str] = Field(None, max_length=120)

    _strip = field_validator("industry", "headquarters", "website_url", "logo_url", mode="before")(_blank_to_none)
    _check_urls = field_validator("logo_url", "website_url")(_http_url)

class OrganizationPublic(BaseModel):
    """Organization as shown to candidates and the public: no invite code, no owner details."""
    id: int
    name: str
    logo_url: Optional[str] = None
    website_url: Optional[str] = None
    industry: Optional[str] = None
    company_size: Optional[str] = None
    headquarters: Optional[str] = None
    model_config = ConfigDict(from_attributes=True)

class OrganizationResponse(OrganizationBase):
    id: int
    owner_id: int
    created_at: datetime
    owner: Optional[UserResponse] = None
    model_config = ConfigDict(from_attributes=True)

# Organization Members
class OrganizationMemberBase(BaseModel):
    organization_id: int
    user_id: int
    role: str

class OrganizationMemberResponse(OrganizationMemberBase):
    id: int
    created_at: datetime
    organization: Optional[OrganizationResponse] = None
    model_config = ConfigDict(from_attributes=True)

# Career Pages
class CareerPageBase(BaseModel):
    slug: str
    title: Optional[str] = None
    description: Optional[str] = None
    logo_url: Optional[str] = None
    website_url: Optional[str] = None
    primary_color: Optional[str] = "#3B82F6"

class CareerPageUpdate(BaseModel):
    slug: str = Field(min_length=3, max_length=60, pattern=r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
    title: Optional[str] = Field(None, max_length=150)
    description: Optional[str] = Field(None, max_length=5000)
    logo_url: Optional[str] = None
    website_url: Optional[str] = None
    primary_color: str = Field("#3B82F6", pattern=r"^#[0-9a-fA-F]{6}$")

    _check_urls = field_validator("logo_url", "website_url")(_http_url)

    @field_validator("slug", mode="before")
    @classmethod
    def _normalize_slug(cls, value):
        return value.strip().lower() if isinstance(value, str) else value

class CareerPageResponse(CareerPageBase):
    id: int
    organization_id: int
    created_at: datetime
    updated_at: Optional[datetime] = None
    model_config = ConfigDict(from_attributes=True)

class PublicCareerPageResponse(BaseModel):
    career_page: CareerPageResponse
    organization_name: str
    organization: Optional[OrganizationPublic] = None
    jobs: List['JobResponse']

# Jobs
class JobBase(BaseModel):
    title: str
    description: str
    department: Optional[str] = None
    location: Optional[str] = None
    employment_type: Optional[str] = None
    work_mode: Optional[str] = None
    experience_required: Optional[str] = None
    job_level: Optional[str] = None
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    currency: Optional[str] = "USD"
    openings: int = 1
    skills_required: Optional[str] = None
    jd_pdf_url: Optional[str] = None
    application_deadline: Optional[datetime] = None
    job_category: Optional[str] = None
    status: JobStatus = JobStatus.open

class JobCreate(JobBase):
    organization_id: int

    _check_urls = field_validator("jd_pdf_url")(_http_url)

class JobUpdate(BaseModel):
    """All fields optional; organization_id is deliberately absent so a job can't be moved to another org."""
    title: Optional[str] = None
    description: Optional[str] = None
    department: Optional[str] = None
    location: Optional[str] = None
    employment_type: Optional[str] = None
    work_mode: Optional[str] = None
    experience_required: Optional[str] = None
    job_level: Optional[str] = None
    salary_min: Optional[int] = None
    salary_max: Optional[int] = None
    currency: Optional[str] = None
    openings: Optional[int] = None
    skills_required: Optional[str] = None
    jd_pdf_url: Optional[str] = None
    application_deadline: Optional[datetime] = None
    job_category: Optional[str] = None
    status: Optional[JobStatus] = None

    _check_urls = field_validator("jd_pdf_url")(_http_url)

class JobStatusUpdate(BaseModel):
    status: JobStatus

class JobResponse(JobBase):
    id: int
    organization_id: int
    created_at: datetime
    updated_at: Optional[datetime] = None
    organization: Optional[OrganizationPublic] = None
    model_config = ConfigDict(from_attributes=True)

# Scorecards
class ScorecardBase(BaseModel):
    interviewer_name: str = Field(min_length=1, max_length=120)
    communication_score: int = Field(ge=1, le=10)
    technical_score: int = Field(ge=1, le=10)
    culture_score: int = Field(ge=1, le=10)
    comments: Optional[str] = Field(None, max_length=5000)

class ScorecardCreate(ScorecardBase):
    pass

class ScorecardResponse(ScorecardBase):
    id: int
    application_id: int
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)

# Applications
class ApplicationBase(BaseModel):
    job_id: int

class ApplicationCreate(ApplicationBase):
    pass

class ApplicationUpdate(BaseModel):
    status: Optional[ApplicationStatus] = None
    current_stage: Optional[str] = None
    interview_date: Optional[datetime] = None
    feedback: Optional[str] = None
    notes: Optional[str] = None

class ApplicationResponse(ApplicationBase):
    id: int
    candidate_id: int
    status: ApplicationStatus
    current_stage: Optional[str] = None
    applied_at: datetime
    interview_date: Optional[datetime] = None
    feedback: Optional[str] = None
    notes: Optional[str] = None
    resume_snapshot_url: Optional[str] = None
    candidate_score: Optional[int] = None
    offer_letter_url: Optional[str] = None
    updated_at: Optional[datetime] = None
    interview: Optional['InterviewResponse'] = None
    job: Optional[JobResponse] = None
    scorecards: Optional[List[ScorecardResponse]] = []
    candidate: Optional['CandidateResponse'] = None
    model_config = ConfigDict(from_attributes=True)

# Interviews
class InterviewBase(BaseModel):
    application_id: int
    date: Optional[datetime] = None
    mode: Optional[str] = None
    meet_link: Optional[str] = None
    duration: Optional[int] = None
    feedback: Optional[str] = None
    status: InterviewStatus = InterviewStatus.scheduled

class InterviewCreate(InterviewBase):
    _check_urls = field_validator("meet_link")(_http_url)

class InterviewUpdate(BaseModel):
    """application_id is deliberately absent so an interview can't be moved to another application."""
    date: Optional[datetime] = None
    mode: Optional[str] = None
    meet_link: Optional[str] = None
    duration: Optional[int] = None
    feedback: Optional[str] = None
    status: Optional[InterviewStatus] = None

    _check_urls = field_validator("meet_link")(_http_url)

class InterviewResponse(InterviewBase):
    id: int
    model_config = ConfigDict(from_attributes=True)

class CandidateApplicationResponse(BaseModel):
    """What a candidate sees about their own application: no internal notes or score."""
    id: int
    job_id: int
    candidate_id: int
    status: ApplicationStatus
    current_stage: Optional[str] = None
    applied_at: datetime
    interview_date: Optional[datetime] = None
    feedback: Optional[str] = None
    resume_snapshot_url: Optional[str] = None
    offer_letter_url: Optional[str] = None
    updated_at: Optional[datetime] = None
    interview: Optional[InterviewResponse] = None
    job: Optional[JobResponse] = None
    scorecards: Optional[List[ScorecardResponse]] = []
    model_config = ConfigDict(from_attributes=True)

# Admin
class InviteMemberRequest(BaseModel):
    email: EmailStr
    role: Literal["admin", "recruiter"] = "recruiter"
