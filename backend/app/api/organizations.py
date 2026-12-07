from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from app.db.database import get_db
from app.db.models import CareerPage, Organization, OrganizationMember, User
from app.schemas.schemas import OrganizationResponse, OrganizationCreate, OrganizationMemberResponse
from app.core.security import get_current_user
from sqlalchemy import func
from app.db.models import Job, Application, Interview

router = APIRouter(prefix="/organizations", tags=["organizations"])

def _career_slug(name: str, org_id: int) -> str:
    base = "-".join("".join(c if c.isascii() and c.isalnum() else " " for c in name.lower()).split())[:40]
    return f"{base or 'company'}-{org_id}"


@router.post("", response_model=OrganizationResponse)
def create_organization(
    org_in: OrganizationCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # A double click or retried request must not create a second copy of the same company.
    duplicate = db.query(Organization).filter(
        Organization.owner_id == current_user.id,
        func.lower(Organization.name) == org_in.name.lower(),
    ).first()
    if duplicate:
        raise HTTPException(status_code=409, detail=f"You already have a company called {duplicate.name}")

    new_org = Organization(
        name=org_in.name,
        owner_id=current_user.id,
        logo_url=org_in.logo_url,
        website_url=org_in.website_url,
        industry=org_in.industry,
        company_size=org_in.company_size,
        headquarters=org_in.headquarters,
    )
    db.add(new_org)
    db.flush()  # assigns new_org.id

    db.add(OrganizationMember(organization_id=new_org.id, user_id=current_user.id, role="owner"))
    # The careers page starts from the details given here, so it is ready to share right away.
    db.add(CareerPage(
        organization_id=new_org.id,
        slug=_career_slug(org_in.name, new_org.id),
        title=org_in.tagline or f"Careers at {org_in.name}",
        description=org_in.about,
        logo_url=org_in.logo_url,
        website_url=org_in.website_url,
        primary_color=org_in.primary_color,
    ))
    db.commit()
    db.refresh(new_org)
    return new_org

from pydantic import BaseModel
class JoinOrganizationRequest(BaseModel):
    invite_code: str

@router.post("/join", response_model=OrganizationResponse)
def join_organization(
    req: JoinOrganizationRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    code = req.invite_code.strip().upper()
    org = db.query(Organization).filter(Organization.invite_code == code).first() if code else None
    if not org:
        raise HTTPException(status_code=404, detail="Invalid invite code")

    # Check if already a member
    existing_member = db.query(OrganizationMember).filter(
        OrganizationMember.organization_id == org.id,
        OrganizationMember.user_id == current_user.id
    ).first()

    if existing_member:
        raise HTTPException(status_code=400, detail="Already a member of this organization")

    member = OrganizationMember(
        organization_id=org.id,
        user_id=current_user.id,
        role="recruiter"
    )
    db.add(member)
    db.commit()
    return org

@router.get("/my", response_model=List[OrganizationMemberResponse])
def get_my_organizations(
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Returns the organization memberships for the current user
    memberships = db.query(OrganizationMember).filter(OrganizationMember.user_id == current_user.id).all()
    return memberships

from app.schemas.schemas import OrganizationUpdate

@router.put("/{org_id}", response_model=OrganizationResponse)
def update_organization(
    org_id: int,
    org_update: OrganizationUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify owner
    member = db.query(OrganizationMember).filter(
        OrganizationMember.user_id == current_user.id,
        OrganizationMember.organization_id == org_id,
        OrganizationMember.role == "owner"
    ).first()
    if not member:
        raise HTTPException(status_code=403, detail="Must be an owner to update organization settings")

    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")

    for key, value in org_update.model_dump(exclude_unset=True).items():
        setattr(org, key, value)

    db.commit()
    db.refresh(org)
    return org

@router.delete("/{org_id}")
def delete_organization(
    org_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify owner
    member = db.query(OrganizationMember).filter(
        OrganizationMember.user_id == current_user.id,
        OrganizationMember.organization_id == org_id,
        OrganizationMember.role == "owner"
    ).first()
    if not member:
        raise HTTPException(status_code=403, detail="Must be an owner to delete organization")

    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")

    db.delete(org)
    db.commit()
    return {"message": "Organization deleted successfully"}

import secrets
import string

INVITE_CODE_ALPHABET = string.ascii_uppercase + string.digits
INVITE_CODE_LENGTH = 10

@router.post("/{org_id}/generate-invite", response_model=OrganizationResponse)
def generate_invite_code(
    org_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify owner
    member = db.query(OrganizationMember).filter(
        OrganizationMember.user_id == current_user.id,
        OrganizationMember.organization_id == org_id,
        OrganizationMember.role == "owner"
    ).first()
    if not member:
        raise HTTPException(status_code=403, detail="Must be an owner to generate invite code")

    org = db.query(Organization).filter(Organization.id == org_id).first()
    if not org:
        raise HTTPException(status_code=404, detail="Organization not found")

    # Cryptographically random, long enough that codes can't be guessed
    while True:
        code = ''.join(secrets.choice(INVITE_CODE_ALPHABET) for _ in range(INVITE_CODE_LENGTH))
        exists = db.query(Organization).filter(Organization.invite_code == code).first()
        if not exists:
            org.invite_code = code
            db.commit()
            db.refresh(org)
            return org


@router.get("/{org_id}/metrics")
def get_organization_metrics(
    org_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify organization membership
    member = db.query(OrganizationMember).filter(
        OrganizationMember.user_id == current_user.id,
        OrganizationMember.organization_id == org_id
    ).first()

    if not member:
        raise HTTPException(status_code=403, detail="Not authorized for this organization")

    # Metrics queries
    total_jobs = db.query(func.count(Job.id)).filter(Job.organization_id == org_id).scalar() or 0

    # We join Application with Job to only count applications for this org's jobs
    total_applications = db.query(func.count(Application.id)).join(Job).filter(Job.organization_id == org_id).scalar() or 0

    # Applications by status
    status_counts = db.query(
        Application.status, func.count(Application.id)
    ).join(Job).filter(Job.organization_id == org_id).group_by(Application.status).all()

    status_breakdown = {status.value: count for status, count in status_counts}

    # Total Interviews Scheduled
    total_interviews = db.query(func.count(Interview.id)).join(Application).join(Job).filter(Job.organization_id == org_id).scalar() or 0

    return {
        "total_jobs": total_jobs,
        "total_applications": total_applications,
        "status_breakdown": status_breakdown,
        "interviews_scheduled": total_interviews
    }

from app.db.models import CareerPage
from app.schemas.schemas import CareerPageResponse, CareerPageUpdate

@router.get("/{org_id}/career-page", response_model=CareerPageResponse)
def get_career_page(
    org_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify organization membership
    member = db.query(OrganizationMember).filter(
        OrganizationMember.user_id == current_user.id,
        OrganizationMember.organization_id == org_id
    ).first()
    if not member:
        raise HTTPException(status_code=403, detail="Not authorized for this organization")

    page = db.query(CareerPage).filter(CareerPage.organization_id == org_id).first()
    if not page:
        # Create a default one
        org = db.query(Organization).filter(Organization.id == org_id).first()
        page = CareerPage(
            organization_id=org_id,
            slug=_career_slug(org.name, org_id),
            title=f"Careers at {org.name}",
            description="Join our team!",
            logo_url=org.logo_url,
            website_url=org.website_url,
            primary_color="#A3264A"
        )
        db.add(page)
        db.commit()
        db.refresh(page)

    return page

@router.put("/{org_id}/career-page", response_model=CareerPageResponse)
def update_career_page(
    org_id: int,
    page_update: CareerPageUpdate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    # Verify organization membership
    member = db.query(OrganizationMember).filter(
        OrganizationMember.user_id == current_user.id,
        OrganizationMember.organization_id == org_id
    ).first()
    if not member:
        raise HTTPException(status_code=403, detail="Not authorized for this organization")

    page = db.query(CareerPage).filter(CareerPage.organization_id == org_id).first()
    if not page:
        raise HTTPException(status_code=404, detail="Career page not found")

    # Check if new slug is taken
    existing_slug = db.query(CareerPage).filter(CareerPage.slug == page_update.slug, CareerPage.id != page.id).first()
    if existing_slug:
        raise HTTPException(status_code=400, detail="Slug already taken")

    for key, value in page_update.model_dump().items():
        setattr(page, key, value)

    db.commit()
    db.refresh(page)
    return page
