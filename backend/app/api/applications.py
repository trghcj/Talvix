from datetime import datetime, timezone
from html import escape
import io
import time

from fastapi import APIRouter, Depends, HTTPException, status, Query, BackgroundTasks
from sqlalchemy.orm import Session
from typing import List, Optional, Union
from reportlab.lib.pagesizes import letter
from reportlab.pdfgen import canvas

from app.db.database import get_db
from app.db.models import User, Application, Job, JobStatus, Candidate, OrganizationMember, ApplicationStatus, InterviewScorecard, Interview
from app.schemas.schemas import (
    ApplicationCreate, ApplicationResponse, ApplicationUpdate, CandidateApplicationResponse,
    InterviewCreate, InterviewResponse, InterviewUpdate, ScorecardCreate, ScorecardResponse,
)
from app.core.security import get_current_user
from app.core.scoring import calculate_candidate_score
from app.core.email import send_email_background
from app.core.uploads import upload_to_cloudinary

router = APIRouter(prefix="/applications", tags=["Applications"])

def verify_org_member(db: Session, user_id: int, org_id: int):
    member = db.query(OrganizationMember).filter(
        OrganizationMember.user_id == user_id,
        OrganizationMember.organization_id == org_id
    ).first()
    if not member:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Not authorized for this organization")
    return member


def _as_candidate_view(app: Application) -> dict:
    """Strip recruiter-only fields (internal notes, score) before showing an application to its candidate."""
    return CandidateApplicationResponse.model_validate(app).model_dump(mode="json")


def _as_recruiter_view(app: Application) -> dict:
    return ApplicationResponse.model_validate(app).model_dump(mode="json")


def _is_past(deadline: Optional[datetime]) -> bool:
    if deadline is None:
        return False
    if deadline.tzinfo is None:
        deadline = deadline.replace(tzinfo=timezone.utc)
    return deadline < datetime.now(timezone.utc)


# Routes shared by candidates and recruiters serialize explicitly per viewer
# (response_model=None) so candidate responses never carry recruiter-only keys.
AnyApplicationView = Union[List[ApplicationResponse], List[CandidateApplicationResponse], ApplicationResponse, CandidateApplicationResponse]


@router.post("", response_model=CandidateApplicationResponse)
def apply_to_job(
    app_in: ApplicationCreate,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    candidate = db.query(Candidate).filter(Candidate.user_id == current_user.id).first()
    if not candidate:
        raise HTTPException(status_code=400, detail="Please complete your Candidate profile to apply.")

    job = db.query(Job).filter(Job.id == app_in.job_id).first()
    if not job or job.status in (JobStatus.draft, JobStatus.deleted):
        raise HTTPException(status_code=404, detail="Job not found")
    if job.status != JobStatus.open or _is_past(job.application_deadline):
        raise HTTPException(status_code=400, detail="Applications for this job are closed")

    # Check for duplicate applications
    existing_app = db.query(Application).filter(
        Application.candidate_id == candidate.id,
        Application.job_id == job.id
    ).first()

    if existing_app:
        raise HTTPException(status_code=400, detail="You have already applied to this job")

    # Calculate Candidate Score
    score = calculate_candidate_score(candidate, job)

    new_app = Application(
        job_id=job.id,
        candidate_id=candidate.id,
        candidate_score=score,
        resume_snapshot_url=candidate.resume_url,
        current_stage="Applied",
        status=ApplicationStatus.applied
    )

    db.add(new_app)
    db.commit()
    db.refresh(new_app)
    response = _as_candidate_view(new_app)
    
    # Send confirmation email
    background_tasks.add_task(
        send_email_background,
        to_email=current_user.email,
        subject=f"Application Received: {job.title}",
        html_body=f"<h1>Hi {escape(current_user.name)},</h1><p>We have successfully received your application for <strong>{escape(job.title)}</strong> at {escape(job.organization.name)}.</p><p>We will keep you updated on your application status.</p>"
    )

    return response

@router.get("", response_model=None, responses={200: {"model": AnyApplicationView}})
def get_applications(
    organization_id: Optional[int] = Query(None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    if organization_id:
        verify_org_member(db, current_user.id, organization_id)
        # Get all applications for jobs posted by this organization
        apps = db.query(Application).join(Job).filter(Job.organization_id == organization_id).order_by(Application.applied_at.desc()).all()
        return [_as_recruiter_view(a) for a in apps]
    else:
        # Get candidate applications
        candidate = db.query(Candidate).filter(Candidate.user_id == current_user.id).first()
        if not candidate:
            return []
        apps = db.query(Application).filter(Application.candidate_id == candidate.id).order_by(Application.applied_at.desc()).all()
        return [_as_candidate_view(a) for a in apps]

@router.get("/{app_id}", response_model=None, responses={200: {"model": AnyApplicationView}})
def get_application(app_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    app = db.query(Application).filter(Application.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    # User is the candidate who applied
    if app.candidate.user_id == current_user.id:
        return _as_candidate_view(app)

    # Or user is an org member
    verify_org_member(db, current_user.id, app.job.organization_id)
    return _as_recruiter_view(app)

@router.patch("/{app_id}/status", response_model=ApplicationResponse)
def update_application_status(
    app_id: int,
    app_update: ApplicationUpdate,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    app = db.query(Application).filter(Application.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    verify_org_member(db, current_user.id, app.job.organization_id)

    update_data = app_update.model_dump(exclude_unset=True)
    status_changed = False
    new_status = None

    if "status" in update_data and update_data["status"] != app.status:
        status_changed = True
        new_status = update_data["status"]

    for key, value in update_data.items():
        setattr(app, key, value)

    db.commit()
    db.refresh(app)

    if status_changed:
        background_tasks.add_task(
            send_email_background,
            to_email=app.candidate.user.email,
            subject=f"Application Update: {app.job.title}",
            html_body=f"<h1>Hi {escape(app.candidate.user.name)},</h1><p>Your application status for <strong>{escape(app.job.title)}</strong> at {escape(app.job.organization.name)} has been updated to: <strong>{escape(new_status.value)}</strong>.</p><p>Check your dashboard for more details.</p>"
        )

    return app

@router.post("/{app_id}/interview", response_model=InterviewResponse)
def schedule_interview(
    app_id: int,
    interview_in: InterviewCreate,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    app = db.query(Application).filter(Application.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    verify_org_member(db, current_user.id, app.job.organization_id)

    existing_interview = db.query(Interview).filter(Interview.application_id == app_id).first()
    if existing_interview:
        raise HTTPException(status_code=400, detail="Interview already scheduled for this application")

    new_interview = Interview(
        application_id=app_id,  # from the URL, never from the request body
        date=interview_in.date,
        mode=interview_in.mode,
        meet_link=interview_in.meet_link,
        duration=interview_in.duration,
        feedback=interview_in.feedback,
        status=interview_in.status
    )

    # Also update application interview_date for convenience
    app.interview_date = interview_in.date

    db.add(new_interview)
    db.commit()
    db.refresh(new_interview)

    # Send interview scheduled email
    formatted_date = new_interview.date.strftime("%B %d, %Y at %I:%M %p") if new_interview.date else "TBD"
    link = escape(new_interview.meet_link or "", quote=True)
    meet_link_html = f'<p><strong>Meeting Link:</strong> <a href="{link}">{link}</a></p>' if link else ''

    background_tasks.add_task(
        send_email_background,
        to_email=app.candidate.user.email,
        subject=f"Interview Scheduled: {app.job.title}",
        html_body=f"<h1>Hi {escape(app.candidate.user.name)},</h1><p>We are excited to invite you to an interview for the <strong>{escape(app.job.title)}</strong> role at {escape(app.job.organization.name)}.</p><p><strong>Date & Time:</strong> {formatted_date}</p>{meet_link_html}<p>Please check your dashboard to confirm or view more details.</p>"
    )

    return new_interview

@router.patch("/{app_id}/interview", response_model=InterviewResponse)
def update_interview(
    app_id: int,
    interview_in: InterviewUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    app = db.query(Application).filter(Application.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    verify_org_member(db, current_user.id, app.job.organization_id)

    interview = db.query(Interview).filter(Interview.application_id == app_id).first()
    if not interview:
        raise HTTPException(status_code=404, detail="Interview not found")

    update_data = interview_in.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(interview, key, value)

    app.interview_date = interview.date

    db.commit()
    db.refresh(interview)
    return interview

@router.post("/{app_id}/scorecards", response_model=ScorecardResponse)
def add_scorecard(
    app_id: int,
    scorecard_in: ScorecardCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    app = db.query(Application).filter(Application.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    verify_org_member(db, current_user.id, app.job.organization_id)

    new_scorecard = InterviewScorecard(
        application_id=app_id,
        interviewer_name=scorecard_in.interviewer_name,
        communication_score=scorecard_in.communication_score,
        technical_score=scorecard_in.technical_score,
        culture_score=scorecard_in.culture_score,
        comments=scorecard_in.comments
    )
    db.add(new_scorecard)
    db.commit()
    db.refresh(new_scorecard)
    return new_scorecard

@router.get("/{app_id}/scorecards", response_model=List[ScorecardResponse])
def get_scorecards(
    app_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    app = db.query(Application).filter(Application.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    if app.candidate.user_id != current_user.id:
        verify_org_member(db, current_user.id, app.job.organization_id)

    scorecards = db.query(InterviewScorecard).filter(InterviewScorecard.application_id == app_id).all()
    return scorecards

@router.post("/{app_id}/generate-offer", response_model=ApplicationResponse)
def generate_offer_letter(
    app_id: int,
    background_tasks: BackgroundTasks,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    app = db.query(Application).filter(Application.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    verify_org_member(db, current_user.id, app.job.organization_id)

    if app.status != ApplicationStatus.offer_extended:
        raise HTTPException(status_code=400, detail="Candidate must be in 'Offer Extended' stage")

    pdf_buffer = io.BytesIO()
    symbol = "Rs. " if app.job.currency == "INR" else "$"  # base PDF fonts have no rupee glyph
    if app.job.salary_min and app.job.salary_max:
        salary_range = f"{symbol}{app.job.salary_min:,} - {symbol}{app.job.salary_max:,}"
    else:
        salary_range = "Competitive"

    c = canvas.Canvas(pdf_buffer, pagesize=letter)
    width, height = letter

    # Simple Professional Template
    c.setFont("Helvetica-Bold", 20)
    c.drawString(50, height - 80, f"Offer of Employment: {app.job.organization.name}")

    c.setFont("Helvetica", 12)
    c.drawString(50, height - 120, f"Date: {time.strftime('%B %d, %Y')}")
    c.drawString(50, height - 140, f"Dear {app.candidate.user.name},")

    text = c.beginText(50, height - 180)
    text.setFont("Helvetica", 12)
    text.setLeading(14)
    text.textLines(f"""
We are thrilled to offer you the position of {app.job.title} at {app.job.organization.name}.

We were incredibly impressed by your interviews and believe your skills and experience
will be a fantastic addition to our team.

Role details:
- Title: {app.job.title}
- Department: {app.job.department or 'Engineering'}
- Location: {app.job.location or 'Remote'}
- Salary Range: {salary_range}

Please accept this offer through your Talvix candidate portal. We look forward to
welcoming you to the team!

Sincerely,
The {app.job.organization.name} Hiring Team
    """)
    c.drawText(text)
    c.save()

    app.offer_letter_url = upload_to_cloudinary(pdf_buffer.getvalue(), folder="offers", resource_type="image")
    db.commit()
    db.refresh(app)

    background_tasks.add_task(
        send_email_background,
        to_email=app.candidate.user.email,
        subject=f"Offer Extended: {app.job.title}",
        html_body=f"<h1>Congratulations {escape(app.candidate.user.name)}!</h1><p>We are extending an offer for the <strong>{escape(app.job.title)}</strong> position at {escape(app.job.organization.name)}.</p><p>Please log in to your dashboard to review and accept the official offer letter.</p>"
    )

    return app

@router.post("/{app_id}/accept-offer", response_model=CandidateApplicationResponse)
def accept_offer(
    app_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    app = db.query(Application).filter(Application.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    if app.candidate.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Not authorized")

    # Only an offer the company actually extended can be accepted.
    if app.status != ApplicationStatus.offer_extended or not app.offer_letter_url:
        raise HTTPException(status_code=400, detail="There is no offer to accept for this application")

    app.status = ApplicationStatus.hired
    app.current_stage = "Hired"
    db.commit()
    db.refresh(app)

    return _as_candidate_view(app)

@router.delete("/{app_id}")
def delete_application(
    app_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db)
):
    app = db.query(Application).filter(Application.id == app_id).first()
    if not app:
        raise HTTPException(status_code=404, detail="Application not found")

    verify_org_member(db, current_user.id, app.job.organization_id)

    db.delete(app)
    db.commit()
    return {"message": "Application deleted successfully"}
