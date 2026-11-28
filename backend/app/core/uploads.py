"""Validated uploads to Cloudinary.

Every upload is checked for size and real file type (magic bytes, not just the
file name), and stored under a random id so user-supplied file names never end
up in storage paths.
"""
import logging
import uuid

import cloudinary.exceptions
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


def _upload(data: bytes, folder: str, resource_type: str) -> str:
    result = cloudinary.uploader.upload(
        data,
        resource_type=resource_type,
        folder=folder,
        public_id=uuid.uuid4().hex,
    )
    return result["secure_url"]


def upload_to_cloudinary(data: bytes, folder: str, resource_type: str = "auto") -> str:
    try:
        return _upload(data, folder, resource_type)
    except cloudinary.exceptions.BadRequest as exc:
        # Cloudinary's image pipeline rejects some valid PDFs (e.g. ones it can't
        # rasterise). Store those as plain files rather than failing the upload.
        if data.startswith(b"%PDF-") and resource_type != "raw":
            logger.warning("Cloudinary rejected PDF in %s (%s); retrying as raw", folder, exc)
            try:
                return _upload(data, folder, "raw")
            except Exception:
                logger.exception("Cloudinary raw upload to %s failed", folder)
        else:
            logger.warning("Cloudinary rejected upload to %s: %s", folder, exc)
            raise HTTPException(status_code=400, detail="This file couldn't be processed. Try a different file.")
    except cloudinary.exceptions.AuthorizationRequired:
        logger.exception("Cloudinary credentials were rejected; check CLOUDINARY_* environment variables")
    except Exception:
        logger.exception("Cloudinary upload to %s failed", folder)
    raise HTTPException(status_code=502, detail="File storage is unavailable, please try again")
