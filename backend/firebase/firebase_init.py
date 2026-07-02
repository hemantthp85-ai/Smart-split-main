"""
firebase/firebase_init.py
Initialises Firebase Admin SDK and exports Firestore client.
"""
from __future__ import annotations
import os
from typing import Optional
import firebase_admin
from firebase_admin import credentials, firestore

from core.config import settings

_app: Optional[firebase_admin.App] = None


def _init_firebase() -> None:
    """Initialise the Firebase app once (idempotent)."""
    global _app
    if _app is not None:
        return

    import json
    dir_path = os.path.dirname(os.path.abspath(__file__))
    cred_path = os.path.join(dir_path, "serviceAccountKey.json")
    cred_json = os.environ.get("FIREBASE_CREDENTIALS_JSON")

    if cred_json:
        try:
            cred_dict = json.loads(cred_json)
            cred = credentials.Certificate(cred_dict)
            _app = firebase_admin.initialize_app(cred)
        except Exception as e:
            print(f"Error loading FIREBASE_CREDENTIALS_JSON: {e}")
            _app = firebase_admin.initialize_app()
    elif os.path.exists(cred_path):
        cred = credentials.Certificate(cred_path)
        _app = firebase_admin.initialize_app(cred)
    else:
        try:
            _app = firebase_admin.get_app()
        except ValueError:
            _app = firebase_admin.initialize_app()


_init_firebase()

db: firestore.Client = firestore.client()


def get_db() -> firestore.Client:
    """Dependency-injectable accessor for the Firestore client."""
    return db
