"""API tests for authorization and data-exposure rules.

Runs against an in-memory SQLite database with Firebase auth replaced by a
test user, so no external services are needed:

    python -m unittest discover -s tests
"""
import os
import unittest
from datetime import datetime, timedelta, timezone

os.environ["DATABASE_URL"] = "sqlite://"

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402
from sqlalchemy.pool import StaticPool  # noqa: E402

from app.core.security import get_current_user  # noqa: E402
from app.db.database import Base, get_db  # noqa: E402
from app.db.models import (  # noqa: E402
    Application, ApplicationStatus, Candidate, CareerPage, Job, JobStatus,
    Organization, OrganizationMember, User,
)
from app.main import app, rate_limiter  # noqa: E402

engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
TestingSession = sessionmaker(bind=engine, autoflush=False, autocommit=False)


class ApiTestCase(unittest.TestCase):
    def setUp(self):
        rate_limiter.reset()
        Base.metadata.drop_all(engine)
        Base.metadata.create_all(engine)
        self.db = TestingSession()

        self.owner = self._user("owner")
        self.recruiter = self._user("recruiter")
        self.candidate_user = self._user("candidate")
        self.outsider = self._user("outsider")

        self.org = Organization(name="Acme", owner_id=self.owner.id, invite_code="SECRETCODE")
        self.db.add(self.org)
        self.db.commit()
        self.db.add_all([
            OrganizationMember(organization_id=self.org.id, user_id=self.owner.id, role="owner"),
            OrganizationMember(organization_id=self.org.id, user_id=self.recruiter.id, role="recruiter"),
            CareerPage(organization_id=self.org.id, slug="acme", title="Careers at Acme"),
        ])
        self.candidate = Candidate(user_id=self.candidate_user.id, skills="Python")
        self.db.add(self.candidate)
        self.db.commit()

        self.open_job = self._job("Open role", JobStatus.open)
        self.draft_job = self._job("Draft role", JobStatus.draft)
        self.closed_job = self._job("Closed role", JobStatus.closed)
        self.expired_job = self._job("Expired role", JobStatus.open,
                                     deadline=datetime.now(timezone.utc) - timedelta(days=1))

        self.current_user = self.candidate_user
        app.dependency_overrides[get_db] = self._get_db
        app.dependency_overrides[get_current_user] = lambda: self.db.get(User, self.current_user.id)
        self.client = TestClient(app)

    def tearDown(self):
        app.dependency_overrides.clear()
        self.db.close()

    def _get_db(self):
        db = TestingSession()
        try:
            yield db
        finally:
            db.close()

    def _user(self, name):
        user = User(firebase_uid=f"uid-{name}", name=name.title(), email=f"{name}@example.com")
        self.db.add(user)
        self.db.commit()
        return user

    def _job(self, title, status, deadline=None):
        job = Job(organization_id=self.org.id, title=title, description="desc", status=status,
                  application_deadline=deadline)
        self.db.add(job)
        self.db.commit()
        return job

    def _apply(self, job):
        application = Application(job_id=job.id, candidate_id=self.candidate.id,
                                  status=ApplicationStatus.applied, notes="internal: lowball",
                                  candidate_score=42)
        self.db.add(application)
        self.db.commit()
        return application

    def as_user(self, user):
        self.current_user = user


class PublicDataExposureTests(ApiTestCase):
    def test_job_list_hides_invite_code_owner_and_drafts(self):
        body = self.client.get("/api/jobs").text
        self.assertNotIn("SECRETCODE", body)
        self.assertNotIn("owner@example.com", body)
        titles = [j["title"] for j in self.client.get("/api/jobs").json()]
        self.assertIn("Open role", titles)
        self.assertNotIn("Draft role", titles)

    def test_job_list_status_and_category_filters_work(self):
        titles = [j["title"] for j in self.client.get("/api/jobs?status=Closed").json()]
        self.assertEqual(titles, ["Closed role"])

    def test_draft_job_detail_is_not_public(self):
        self.assertEqual(self.client.get(f"/api/jobs/{self.draft_job.id}").status_code, 404)
        self.assertEqual(self.client.get(f"/api/jobs/{self.open_job.id}").status_code, 200)

    def test_career_page_hides_invite_code_and_expired_jobs(self):
        res = self.client.get("/api/public/careers/acme")
        self.assertEqual(res.status_code, 200)
        self.assertNotIn("SECRETCODE", res.text)
        titles = [j["title"] for j in res.json()["jobs"]]
        self.assertEqual(titles, ["Open role"])

    def test_candidate_does_not_see_recruiter_notes_or_score(self):
        application = self._apply(self.open_job)
        for url in ("/api/applications", f"/api/applications/{application.id}"):
            body = self.client.get(url).text
            self.assertNotIn("internal: lowball", body, url)
            self.assertNotIn("candidate_score", body, url)

    def test_recruiter_still_sees_notes(self):
        application = self._apply(self.open_job)
        self.as_user(self.recruiter)
        res = self.client.get(f"/api/applications/{application.id}")
        self.assertEqual(res.json()["notes"], "internal: lowball")


class ApplicationRulesTests(ApiTestCase):
    def test_cannot_apply_to_draft_closed_or_expired_jobs(self):
        self.assertEqual(self.client.post("/api/applications", json={"job_id": self.draft_job.id}).status_code, 404)
        self.assertEqual(self.client.post("/api/applications", json={"job_id": self.closed_job.id}).status_code, 400)
        self.assertEqual(self.client.post("/api/applications", json={"job_id": self.expired_job.id}).status_code, 400)

    def test_can_apply_to_open_job(self):
        res = self.client.post("/api/applications", json={"job_id": self.open_job.id})
        self.assertEqual(res.status_code, 200, res.text)
        self.assertNotIn("candidate_score", res.json())

    def test_candidate_cannot_self_hire_without_an_offer(self):
        application = self._apply(self.open_job)
        res = self.client.post(f"/api/applications/{application.id}/accept-offer")
        self.assertEqual(res.status_code, 400)
        self.db.refresh(application)
        self.assertEqual(application.status, ApplicationStatus.applied)

    def test_candidate_can_accept_a_real_offer(self):
        application = self._apply(self.open_job)
        application.status = ApplicationStatus.offer_extended
        application.offer_letter_url = "https://example.com/offer.pdf"
        self.db.commit()
        res = self.client.post(f"/api/applications/{application.id}/accept-offer")
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["status"], "Hired")

    def test_interview_update_cannot_move_to_another_application(self):
        first = self._apply(self.open_job)
        other_job = self._job("Other", JobStatus.open)
        second = self._apply(other_job)
        self.as_user(self.recruiter)
        self.assertEqual(self.client.post(f"/api/applications/{first.id}/interview",
                                          json={"application_id": first.id, "meet_link": "meet.google.com/abc"}).status_code, 200)
        res = self.client.patch(f"/api/applications/{first.id}/interview",
                                json={"application_id": second.id, "mode": "Zoom"})
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["application_id"], first.id)

    def test_interview_link_rejects_javascript_urls_and_fixes_missing_scheme(self):
        application = self._apply(self.open_job)
        self.as_user(self.recruiter)
        bad = self.client.post(f"/api/applications/{application.id}/interview",
                               json={"application_id": application.id, "meet_link": "javascript:alert(1)"})
        self.assertEqual(bad.status_code, 422)
        good = self.client.post(f"/api/applications/{application.id}/interview",
                                json={"application_id": application.id, "meet_link": "meet.google.com/abc"})
        self.assertEqual(good.json()["meet_link"], "https://meet.google.com/abc")

    def test_scorecard_scores_are_bounded(self):
        application = self._apply(self.open_job)
        self.as_user(self.recruiter)
        res = self.client.post(f"/api/applications/{application.id}/scorecards", json={
            "interviewer_name": "R", "communication_score": 99, "technical_score": 5, "culture_score": 5})
        self.assertEqual(res.status_code, 422)


class CreateCompanyTests(ApiTestCase):
    def test_create_company_with_profile_seeds_careers_page(self):
        self.as_user(self.outsider)
        res = self.client.post("/api/organizations", json={
            "name": "Globex Labs", "industry": "Software", "company_size": "11-50",
            "headquarters": "Pune, India", "website_url": "globex.dev",
            "tagline": "Build the future with us", "about": "We make tools.", "primary_color": "#123456",
        })
        self.assertEqual(res.status_code, 200, res.text)
        org = res.json()
        self.assertEqual(org["industry"], "Software")
        self.assertEqual(org["website_url"], "https://globex.dev")

        page = self.client.get("/api/public/careers/globex-labs-%d" % org["id"]).json()
        self.assertEqual(page["career_page"]["title"], "Build the future with us")
        self.assertEqual(page["career_page"]["description"], "We make tools.")
        self.assertEqual(page["career_page"]["primary_color"], "#123456")
        self.assertEqual(page["organization"]["headquarters"], "Pune, India")
        self.assertNotIn("invite_code", page["organization"])

        roles = [m["role"] for m in self.client.get("/api/organizations/my").json()]
        self.assertEqual(roles, ["owner"])

    def test_same_owner_cannot_create_duplicate_company(self):
        self.as_user(self.outsider)
        self.assertEqual(self.client.post("/api/organizations", json={"name": "Globex"}).status_code, 200)
        self.assertEqual(self.client.post("/api/organizations", json={"name": "  globex "}).status_code, 409)
        self.assertEqual(len(self.client.get("/api/organizations/my").json()), 1)

    def test_invalid_company_size_and_blank_name_are_rejected(self):
        self.as_user(self.outsider)
        self.assertEqual(self.client.post("/api/organizations", json={"name": "   "}).status_code, 422)
        self.assertEqual(self.client.post("/api/organizations", json={"name": "X", "company_size": "huge"}).status_code, 422)


class OrganizationRulesTests(ApiTestCase):
    def test_only_owner_or_admin_can_edit_job(self):
        url = f"/api/jobs/{self.open_job.id}"
        self.as_user(self.recruiter)
        self.assertEqual(self.client.put(url, json={"title": "Recruiter edit"}).status_code, 403)
        self.as_user(self.outsider)
        self.assertEqual(self.client.put(url, json={"title": "Outsider edit"}).status_code, 403)

        self.db.query(OrganizationMember).filter_by(user_id=self.recruiter.id).update({"role": "admin"})
        self.db.commit()
        self.as_user(self.recruiter)
        res = self.client.put(url, json={"title": "Admin edit", "application_deadline": "2030-01-01T10:00:00Z"})
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(res.json()["title"], "Admin edit")

        # Recruiters keep the open/close action.
        self.db.query(OrganizationMember).filter_by(user_id=self.recruiter.id).update({"role": "recruiter"})
        self.db.commit()
        self.assertEqual(self.client.patch(f"{url}/status", json={"status": "Closed"}).status_code, 200)

    def test_edit_rejects_min_salary_above_max(self):
        self.as_user(self.owner)
        res = self.client.put(f"/api/jobs/{self.open_job.id}", json={"salary_min": 900, "salary_max": 100})
        self.assertEqual(res.status_code, 422)

    def test_job_cannot_be_moved_to_another_organization(self):
        other_org = Organization(name="Other", owner_id=self.outsider.id)
        self.db.add(other_org)
        self.db.commit()
        self.as_user(self.owner)
        res = self.client.put(f"/api/jobs/{self.open_job.id}", json={"organization_id": other_org.id, "title": "Renamed"})
        self.assertEqual(res.status_code, 200, res.text)
        self.db.refresh(self.open_job)
        self.assertEqual(self.open_job.organization_id, self.org.id)
        self.assertEqual(self.open_job.title, "Renamed")

    def test_job_status_must_be_valid(self):
        self.as_user(self.recruiter)
        res = self.client.patch(f"/api/jobs/{self.open_job.id}/status", json={"status": "Hacked"})
        self.assertEqual(res.status_code, 422)

    def test_admin_cannot_invite_an_owner(self):
        self.as_user(self.owner)
        res = self.client.post(f"/api/admin/members?organization_id={self.org.id}",
                               json={"email": "outsider@example.com", "role": "owner"})
        self.assertEqual(res.status_code, 422)

    def test_generated_invite_codes_are_long(self):
        self.as_user(self.owner)
        res = self.client.post(f"/api/organizations/{self.org.id}/generate-invite")
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(len(res.json()["invite_code"]), 10)

    def test_join_by_invite_code_gives_recruiter_role(self):
        self.as_user(self.outsider)
        res = self.client.post("/api/organizations/join", json={"invite_code": " secretcode "})
        self.assertEqual(res.status_code, 200, res.text)
        member = self.db.query(OrganizationMember).filter_by(user_id=self.outsider.id).one()
        self.assertEqual(member.role, "recruiter")

    def test_career_page_rejects_unsafe_values(self):
        self.as_user(self.recruiter)
        url = f"/api/organizations/{self.org.id}/career-page"
        base = {"slug": "acme", "title": "t", "primary_color": "#112233"}
        self.assertEqual(self.client.put(url, json={**base, "website_url": "javascript:alert(1)"}).status_code, 422)
        self.assertEqual(self.client.put(url, json={**base, "slug": "bad slug!"}).status_code, 422)
        self.assertEqual(self.client.put(url, json={**base, "primary_color": "red;background:url(x)"}).status_code, 422)
        self.assertEqual(self.client.put(url, json={**base, "website_url": "https://acme.com"}).status_code, 200)

    def test_owner_can_delete_organization_with_jobs_and_members(self):
        self._apply(self.open_job)
        self.as_user(self.owner)
        res = self.client.delete(f"/api/organizations/{self.org.id}")
        self.assertEqual(res.status_code, 200, res.text)
        self.assertEqual(self.db.query(Job).count(), 0)
        self.assertEqual(self.db.query(OrganizationMember).count(), 0)


class UploadValidationTests(ApiTestCase):
    def test_resume_must_really_be_a_pdf(self):
        res = self.client.post("/api/candidate/resume",
                               files={"file": ("resume.pdf", b"<html>not a pdf</html>", "application/pdf")})
        self.assertEqual(res.status_code, 400)

    def test_resume_size_is_limited(self):
        big = b"%PDF-1.4\n" + b"0" * (5 * 1024 * 1024 + 10)
        res = self.client.post("/api/candidate/resume", files={"file": ("resume.pdf", big, "application/pdf")})
        self.assertEqual(res.status_code, 413)

    def test_public_upload_accepts_only_images(self):
        res = self.client.post("/api/public/upload", files={"file": ("x.svg", b"<svg onload=alert(1)>", "image/svg+xml")})
        self.assertEqual(res.status_code, 400)

    def test_only_recruiters_can_upload_job_descriptions(self):
        res = self.client.post("/api/jobs/upload-jd", files={"file": ("jd.pdf", b"%PDF-1.4", "application/pdf")})
        self.assertEqual(res.status_code, 403)


if __name__ == "__main__":
    unittest.main()


class RecruiterDashboardTests(ApiTestCase):
    def test_dashboard_metrics_timeline_and_top_jobs(self):
        self._apply(self.open_job)
        hired = self._apply(self.closed_job)
        hired.status = ApplicationStatus.hired
        self.db.commit()
        self.as_user(self.recruiter)
        res = self.client.get(f"/api/recruiter/dashboard?organization_id={self.org.id}")
        self.assertEqual(res.status_code, 200, res.text)
        data = res.json()
        self.assertEqual(data["metrics"]["total_applicants"], 2)
        self.assertEqual(data["metrics"]["hired"], 1)
        self.assertEqual(data["metrics"]["hiring_rate"], "50.0%")
        self.assertEqual(data["metrics"]["average_score"], 42)
        self.assertEqual(data["funnel"]["Applied"], 1)
        self.assertEqual(len(data["timeline"]), 30)
        self.assertEqual(sum(d["applications"] for d in data["timeline"]), 2)
        self.assertEqual({j["title"] for j in data["top_jobs"]}, {"Open role", "Closed role"})

    def test_dashboard_requires_membership(self):
        self.as_user(self.outsider)
        res = self.client.get(f"/api/recruiter/dashboard?organization_id={self.org.id}")
        self.assertEqual(res.status_code, 403)
