"""Validated uploads to Cloudinary.

Every upload is checked for size and real file type (magic bytes, not just the
file name), and stored under a random id so user-supplied file names never end
up in storage paths.
"""
import logging
import uuid

import cloudinary.uploader
from fastapi import HTTPException, UploadFile

logger = logging.getLogger(__name__)

MB = 1024 * 1024

PDF_SIGNATURE = b"%PDF-"
IMAGE_SIGNATURES = (
    b"\x89PNG\r\n\x1a\n",  # PNG
    b"\xff\xd8\xff",       # JPEG
    b"GIF87a", b"GIF89a",  # GIF
)


def _is_webp(data: bytes) -> bool:
    return data[:4] == b"RIFF" and data[8:12] == b"WEBP"


async def read_limited(file: UploadFile, max_bytes: int) -> bytes:
    data = await file.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(status_code=413, detail=f"File is too large (max {max_bytes // MB} MB)")
    if not data:
        raise HTTPException(status_code=400, detail="File is empty")
    return data


async def read_pdf(file: UploadFile, max_bytes: int = 5 * MB) -> bytes:
    data = await read_limited(file, max_bytes)
    if not data.startswith(PDF_SIGNATURE):
        raise HTTPException(status_code=400, detail="Only PDF files are allowed")
    return data


async def read_image(file: UploadFile, max_bytes: int = 2 * MB) -> bytes:
    data = await read_limited(file, max_bytes)
    if not (data.startswith(IMAGE_SIGNATURES) or _is_webp(data)):
        raise HTTPException(status_code=400, detail="Only PNG, JPEG, GIF or WebP images are allowed")
    return data


def upload_to_cloudinary(data: bytes, folder: str, resource_type: str = "auto") -> str:
    try:
        result = cloudinary.uploader.upload(
            data,
            resource_type=resource_type,
            folder=folder,
            public_id=uuid.uuid4().hex,
        )
    except Exception:
        logger.exception("Cloudinary upload to %s failed", folder)
        raise HTTPException(status_code=502, detail="File storage is unavailable, please try again")
    return result.get("secure_url")
