from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, UploadFile, File
from sqlalchemy import or_
from sqlalchemy.orm import Session
from app.db.database import get_db
from app.db.models import CareerPage, Job, Organization, User
from app.schemas.schemas import PublicCareerPageResponse, JobStatus
from app.core.security import get_current_user
from app.core.uploads import read_image, upload_to_cloudinary

router = APIRouter(prefix="/public", tags=["public"])

@router.get("/careers/{slug}", response_model=PublicCareerPageResponse)
def get_public_career_page(slug: str, db: Session = Depends(get_db)):
    career_page = db.query(CareerPage).filter(CareerPage.slug == slug).first()
    if not career_page:
        raise HTTPException(status_code=404, detail="Career page not found")
        
    organization = db.query(Organization).filter(Organization.id == career_page.organization_id).first()
    if not organization:
        raise HTTPException(status_code=404, detail="Career page not found")

    # Open jobs whose application deadline (if any) hasn't passed, newest first
    open_jobs = db.query(Job).filter(
        Job.organization_id == career_page.organization_id,
        Job.status == JobStatus.open,
        or_(Job.application_deadline.is_(None), Job.application_deadline > datetime.now(timezone.utc)),
    ).order_by(Job.created_at.desc()).all()
    
    return {
        "career_page": career_page,
        "organization_name": organization.name,
        "organization": organization,
        "jobs": open_jobs
    }

@router.post("/upload")
async def upload_image(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user)
):
    file_contents = await read_image(file)
    return {"url": upload_to_cloudinary(file_contents, folder="images", resource_type="image")}
