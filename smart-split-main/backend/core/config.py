"""
core/config.py
Loads environment variables from .env using pydantic-settings / python-dotenv.
"""
from functools import lru_cache
from dotenv import load_dotenv
import os

load_dotenv()


class Settings:
    SECRET_KEY: str = os.getenv("SECRET_KEY", "change_me")
    ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(
        os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "10080")
    )
    FIREBASE_CREDENTIALS_PATH: str = os.getenv(
        "FIREBASE_CREDENTIALS_PATH", "firebase/serviceAccountKey.json"
    )


@lru_cache()
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
