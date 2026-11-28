from datetime import date, datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, status, Query
from sqlalchemy.orm import Session
from sqlalchemy import func
from typing import Dict, Any, List, Optional
from app.db.database import get_db
from app.db.models import User, Application, Job, OrganizationMember, ApplicationStatus, JobStatus
from app.schemas.schemas import JobResponse, ApplicationResponse
from app.core.security import get_current_user

router = APIRouter(prefix="/recruiter", tags=["Recruiter"])

TIMELINE_DAYS = 30
TOP_JOBS = 5


def verify_org_member(db: Session, user_id: int, org_id: int):
    member = db.query(OrganizationMember).filter(
        OrganizationMember.user_id == user_id,
        OrganizationMember.organization_id == org_id
    ).first()
    if not member:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this organization")
    return member


def _as_date(value) -> date:
    # SQLite returns the day as a string, PostgreSQL as a date.
    return value if isinstance(value, date) else date.fromisoformat(str(value)[:10])


@router.get("/dashboard", response_model=Dict[str, Any])
def get_dashboard_metrics(
    organization_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    verify_org_member(db, current_user.id, organization_id)
    org_apps = db.query(Application).join(Job).filter(Job.organization_id == organization_id)

    active_jobs = db.query(Job).filter(Job.organization_id == organization_id, Job.status == JobStatus.open).count()

    # One grouped query instead of one count per stage
    by_status = dict(
        org_apps.with_entities(Application.status, func.count(Application.id)).group_by(Application.status).all()
    )
    count = lambda s: by_status.get(s, 0)  # noqa: E731
    total_applicants = sum(by_status.values())
    hired = count(ApplicationStatus.hired)

    funnel = {s.value: count(s) for s in ApplicationStatus}

    # Applications per day over the last 30 days, including days with none
    today = datetime.now(timezone.utc).date()
    start = today - timedelta(days=TIMELINE_DAYS - 1)
    day = func.date(Application.applied_at)
    per_day = {
        _as_date(d): n
        for d, n in org_apps.filter(Application.applied_at >= datetime.combine(start, datetime.min.time(), tzinfo=timezone.utc))
        .with_entities(day, func.count(Application.id)).group_by(day).all()
        if d is not None
    }
    timeline = [
        {"date": (start + timedelta(days=i)).isoformat(), "applications": per_day.get(start + timedelta(days=i), 0)}
        for i in range(TIMELINE_DAYS)
    ]

    top_jobs = [
        {"job_id": job_id, "title": title, "applicants": n}
        for job_id, title, n in db.query(Job.id, Job.title, func.count(Application.id))
        .join(Application, Application.job_id == Job.id)
        .filter(Job.organization_id == organization_id, Job.status != JobStatus.deleted)
        .group_by(Job.id, Job.title)
        .order_by(func.count(Application.id).desc())
        .limit(TOP_JOBS)
        .all()
    ]

    avg_score = org_apps.with_entities(func.avg(Application.candidate_score)).scalar()

    return {
        "metrics": {
            "active_jobs": active_jobs,
            "total_applicants": total_applicants,
            "interviews_scheduled": count(ApplicationStatus.technical_interview) + count(ApplicationStatus.hr_interview),
            "offers_extended": count(ApplicationStatus.offer_extended),
            "hired": hired,
            "hiring_rate": f"{(hired / total_applicants * 100):.1f}%" if total_applicants > 0 else "0%",
            "average_score": round(float(avg_score)) if avg_score is not None else None,
            "applications_last_30_days": sum(per_day.values()),
        },
        "funnel": funnel,
        "timeline": timeline,
        "top_jobs": top_jobs,
    }

@router.get("/jobs", response_model=List[JobResponse])
def get_recruiter_jobs(
    organization_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    verify_org_member(db, current_user.id, organization_id)
    jobs = db.query(Job).filter(Job.organization_id == organization_id, Job.status != JobStatus.deleted).order_by(Job.created_at.desc()).all()
    return jobs

@router.get("/applicants", response_model=List[ApplicationResponse])
def get_recruiter_applicants(
    organization_id: int,
    job_id: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    verify_org_member(db, current_user.id, organization_id)

    query = db.query(Application).join(Job).filter(Job.organization_id == organization_id)
    if job_id:
        query = query.filter(Job.id == job_id)

    # Sort by candidate score descending by default
    apps = query.order_by(Application.candidate_score.desc().nullslast()).all()
    return apps
