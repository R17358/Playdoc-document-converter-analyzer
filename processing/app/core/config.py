from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

# Project root (…/paperlane). ONE .env lives there and is shared by the API, worker, this service and the web app.
ROOT = Path(__file__).resolve().parents[3]


class Settings(BaseSettings):
    # Real environment variables win over the file.
    model_config = SettingsConfigDict(env_file=str(ROOT / ".env"), extra="ignore")

    PROCESSING_SERVICE_KEY: str                 # required: shared secret with the Node API
    PROCESSING_MAX_WORKERS: int = 2             # concurrent isolated job processes
    PROCESSING_MEMORY_MB: int = 2048            # per-job memory cap (Linux/macOS only; ignored on Windows)
    PROCESSING_JOB_TIMEOUT: int = 120           # seconds, hard kill
    UPLOAD_DIR: str = "./data/uploads"          # relative paths are relative to the project root

    # Optional: full paths if the programs are not on PATH (mainly Windows)
    TESSERACT_CMD: str = ""
    SOFFICE_PATH: str = ""

    MAX_PDF_PAGES: int = 500
    MAX_IMAGE_PIXELS: int = 100_000_000
    OCR_MAX_PAGES: int = 30
    BULK_MAX_ROWS: int = 500
    MAX_INPUT_FILES: int = 50


settings = Settings()
if not Path(settings.UPLOAD_DIR).is_absolute():
    settings.UPLOAD_DIR = str((ROOT / settings.UPLOAD_DIR).resolve())
Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
