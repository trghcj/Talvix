from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from app.api import auth, candidate, recruiter, jobs, applications, organizations, public, admin, superadmin
import logging
import subprocess
import cloudinary
import cloudinary.api
import cloudinary.uploader
from contextlib import asynccontextmanager
from app.core.config import settings
from app.core.rate_limit import RULES, RateLimiter

# strip(): a stray space or newline pasted into a dashboard env var breaks the signature.
cloudinary.config(
    cloud_name=settings.CLOUDINARY_CLOUD_NAME.strip(),
    api_key=settings.CLOUDINARY_API_KEY.strip(),
    api_secret=settings.CLOUDINARY_API_SECRET.strip(),
    secure=True
)

@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        print("Running database migrations...")
        subprocess.run(["alembic", "upgrade", "head"], check=True)
        print("Database migrations applied successfully!")

        # Files from the old on-disk storage (/public/...) no longer exist; clear those
        # links so the UI asks for a fresh upload instead of linking to a 404.
        from sqlalchemy import or_
        from app.db.database import SessionLocal
        from app.db.models import Candidate, Application
        db = SessionLocal()
        try:
            def dead(col):
                return or_(col.like("%/public/%"), col.like("%localhost%"))
            cleared = db.query(Candidate).filter(dead(Candidate.resume_url)).update({Candidate.resume_url: None}, synchronize_session=False)
            cleared += db.query(Candidate).filter(dead(Candidate.profile_picture_url)).update({Candidate.profile_picture_url: None}, synchronize_session=False)
            cleared += db.query(Application).filter(dead(Application.resume_snapshot_url)).update({Application.resume_snapshot_url: None}, synchronize_session=False)
            db.commit()
            print(f"Cleared {cleared} links to removed local files.")
        finally:
            db.close()

    except Exception as e:
        print(f"Error applying migrations: {e}")
    yield

logging.basicConfig(level=logging.INFO)

app = FastAPI(title="Talvix API", lifespan=lifespan)

allowed_origins = ["http://localhost:5173", "https://talvix-six.vercel.app"]
allowed_origins += [o.strip() for o in settings.EXTRA_CORS_ORIGINS.split(",") if o.strip()]

rate_limiter = RateLimiter(
    RULES,
    trusted_proxy_hops=settings.TRUSTED_PROXY_HOPS,
    enabled=settings.RATE_LIMIT_ENABLED,
)


# Registered before CORS so CORS wraps it and 429 responses still carry CORS headers.
@app.middleware("http")
async def rate_limit(request, call_next):
    blocked = rate_limiter.check(request)
    return blocked if blocked is not None else await call_next(request)


# Auth uses a bearer token header, not cookies, so credentials aren't needed.
app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.middleware("http")
async def security_headers(request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response



app.include_router(auth.router, prefix="/api")
app.include_router(candidate.router, prefix="/api")
app.include_router(recruiter.router, prefix="/api")
app.include_router(jobs.router, prefix="/api")
app.include_router(applications.router, prefix="/api")
app.include_router(organizations.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(superadmin.router, prefix="/api")
app.include_router(public.router, prefix="/api")

@app.get("/api/health/storage")
def storage_health():
    """Checks the Cloudinary credentials without exposing them."""
    if not all((settings.CLOUDINARY_CLOUD_NAME, settings.CLOUDINARY_API_KEY, settings.CLOUDINARY_API_SECRET)):
        return {"cloudinary": "error", "reason": "missing credentials"}
    try:
        cloudinary.api.ping()
        return {"cloudinary": "ok"}
    except Exception as exc:
        return {"cloudinary": "error", "reason": type(exc).__name__}


@app.api_route("/", methods=["GET", "HEAD"])
def root():
    return {"message": "Talvix API Running"}