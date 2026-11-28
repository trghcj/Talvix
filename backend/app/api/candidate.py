import logging
from fastapi import APIRouter, Depends, UploadFile, File
from sqlalchemy.orm import Session
from app.db.database import get_db
from app.db.models import User, Candidate
from app.schemas.schemas import CandidateUpdate, CandidateResponse
from app.core.security import get_current_user
from app.core.resume_parser import ResumeParseError, merge_skills, parse_resume
from app.core.uploads import read_image, read_pdf, upload_to_cloudinary

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/candidate", tags=["Candidate"])


def _get_or_create_candidate(db: Session, user: User) -> Candidate:
    candidate = db.query(Candidate).filter(Candidate.user_id == user.id).first()
    if not candidate:
        candidate = Candidate(user_id=user.id)
        db.add(candidate)
        db.commit()
        db.refresh(candidate)
    return candidate


@router.get("/profile", response_model=CandidateResponse)
def get_profile(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    return _get_or_create_candidate(db, current_user)

@router.put("/profile", response_model=CandidateResponse)
def update_profile(
    profile_data: CandidateUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    candidate = _get_or_create_candidate(db, current_user)

    if profile_data.phone is not None:
        candidate.phone = profile_data.phone
    if profile_data.education is not None:
        candidate.education = profile_data.education
    if profile_data.skills is not None:
        candidate.skills = profile_data.skills
    if profile_data.experience is not None:
        candidate.experience = profile_data.experience
        
    db.commit()
    db.refresh(candidate)
    return candidate



@router.post("/resume", response_model=CandidateResponse)
async def upload_resume(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    file_contents = await read_pdf(file)
    candidate = _get_or_create_candidate(db, current_user)

    # Parsing is best effort: a scanned or unusual PDF should still upload.
    try:
        parsed = parse_resume(file_contents)
    except ResumeParseError:
        logger.info("Resume for candidate %s has no extractable text", candidate.id)
        parsed = None

    if parsed:
        candidate.skills = merge_skills(candidate.skills, parsed.skills)
        if parsed.education:
            candidate.education = parsed.education
        if parsed.experience:
            candidate.experience = parsed.experience
        if parsed.phone and not candidate.phone:
            candidate.phone = parsed.phone

    candidate.resume_url = upload_to_cloudinary(file_contents, folder="resumes")
    db.commit()
    db.refresh(candidate)
    return candidate


@router.post("/profile-picture", response_model=CandidateResponse)
async def upload_profile_picture(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    file_contents = await read_image(file)
    candidate = _get_or_create_candidate(db, current_user)

    candidate.profile_picture_url = upload_to_cloudinary(file_contents, folder="profiles", resource_type="image")
    db.commit()
    db.refresh(candidate)
    return candidate
