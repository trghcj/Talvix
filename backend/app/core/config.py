from pydantic_settings import BaseSettings, SettingsConfigDict

class Settings(BaseSettings):
    PROJECT_NAME: str = "Talvix"
    DATABASE_URL: str = "sqlite:///./talvix.db" # Default to SQLite for local development, can be overridden by .env
    # Comma-separated list of extra allowed frontend origins (e.g. Vercel preview URLs)
    EXTRA_CORS_ORIGINS: str = ""

    # Rate limiting (see app/core/rate_limit.py)
    RATE_LIMIT_ENABLED: bool = True
    # Proxies in front of the app that append to X-Forwarded-For (Render: 1). Use 0 when exposed directly.
    TRUSTED_PROXY_HOPS: int = 1

    # Cloudinary Config
    CLOUDINARY_CLOUD_NAME: str = ""
    CLOUDINARY_API_KEY: str = ""
    CLOUDINARY_API_SECRET: str = ""

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8")

settings = Settings()
