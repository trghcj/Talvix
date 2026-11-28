from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File
from sqlalchemy.orm import Session
from typing import List, Optional
from app.db.database import get_db
from app.db.models import User, Job, OrganizationMember, JobStatus
from app.schemas.schemas import JobCreate, JobResponse, JobUpdate, JobStatusUpdate
from app.core.security import get_current_user
from app.core.uploads import MB, read_pdf, upload_to_cloudinary

# Jobs candidates and the public may see. Drafts and deleted jobs stay private to the organization.
PUBLIC_JOB_STATUSES = (JobStatus.open, JobStatus.closed)

router = APIRouter(prefix="/jobs", tags=["Jobs"])

def verify_org_member(db: Session, user_id: int, org_id: int):
    member = db.query(OrganizationMember).filter(
        OrganizationMember.user_id == user_id,
        OrganizationMember.organization_id == org_id
    ).first()
    if not member:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this organization")
    return member


# Roles allowed to edit a job's details. Recruiters can still post jobs and open/close them.
JOB_EDITOR_ROLES = ("owner", "admin")


def verify_job_editor(db: Session, user_id: int, org_id: int):
    member = verify_org_member(db, user_id, org_id)
    if member.role not in JOB_EDITOR_ROLES:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN,
                            detail="Only the company owner or an admin can edit jobs")
    return member

@router.post("", response_model=JobResponse)
def create_job(
    job_in: JobCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    verify_org_member(db, current_user.id, job_in.organization_id)

    new_job = Job(**job_in.model_dump())
    db.add(new_job)
    db.commit()
    db.refresh(new_job)
    return new_job

@router.get("", response_model=List[JobResponse])
def list_jobs(
    title: Optional[str] = None,
    location: Optional[str] = None,
    work_mode: Optional[str] = None,
    employment_type: Optional[str] = None,
    job_level: Optional[str] = None,
    min_salary: Optional[int] = None,
    status: Optional[JobStatus] = None,
    job_category: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(Job).filter(Job.status.in_(PUBLIC_JOB_STATUSES))
    if status:
        query = query.filter(Job.status == status)
    if job_category:
        query = query.filter(Job.job_category == job_category)
    
    if title:
        query = query.filter(Job.title.ilike(f"%{title}%"))
    if location:
        query = query.filter(Job.location.ilike(f"%{location}%"))
    if work_mode:
        query = query.filter(Job.work_mode == work_mode)
    if employment_type:
        query = query.filter(Job.employment_type == employment_type)
    if job_level:
        query = query.filter(Job.job_level == job_level)
    if min_salary:
        query = query.filter(Job.salary_max >= min_salary)
        
    jobs = query.order_by(Job.created_at.desc()).all()
    return jobs

@router.get("/{job_id}", response_model=JobResponse)
def get_job(job_id: int, db: Session = Depends(get_db)):
    job = db.query(Job).filter(Job.id == job_id, Job.status.in_(PUBLIC_JOB_STATUSES)).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return job

@router.put("/{job_id}", response_model=JobResponse)
def update_job(
    job_id: int,
    job_update: JobUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.status == JobStatus.deleted:
        raise HTTPException(status_code=404, detail="Job not found")

    verify_job_editor(db, current_user.id, job.organization_id)

    update_data = job_update.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        if value is None and key in ("title", "description", "status"):
            continue  # required columns can't be cleared
        setattr(job, key, value)

    if job.salary_min is not None and job.salary_max is not None and job.salary_min > job.salary_max:
        db.rollback()
        raise HTTPException(status_code=422, detail="Minimum salary must not exceed the maximum")

    db.commit()
    db.refresh(job)
    return job

@router.delete("/{job_id}")
def delete_job(
    job_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
        
    verify_org_member(db, current_user.id, job.organization_id)
        
    job.status = JobStatus.deleted
    db.commit()
    return {"message": "Job deleted successfully"}

@router.patch("/{job_id}/status", response_model=JobResponse)
def update_job_status(
    job_id: int,
    status_update: JobStatusUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    job = db.query(Job).filter(Job.id == job_id).first()
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
        
    verify_org_member(db, current_user.id, job.organization_id)
        
    job.status = status_update.status
    db.commit()
    db.refresh(job)
    return job

@router.post("/upload-jd")
async def upload_jd_pdf(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    # Only members of some organization post jobs.
    if not db.query(OrganizationMember).filter(OrganizationMember.user_id == current_user.id).first():
        raise HTTPException(status_code=403, detail="Only recruiters can upload job descriptions")
    file_contents = await read_pdf(file, max_bytes=10 * MB)
    return {"url": upload_to_cloudinary(file_contents, folder="jds")}
