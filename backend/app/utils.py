from functools import wraps
from flask import jsonify
from flask_jwt_extended import get_jwt_identity, verify_jwt_in_request
from .models import AuditLog, User, db


def get_current_user():
    verify_jwt_in_request()
    uid = get_jwt_identity()
    try:
        user_id = int(uid)
    except (TypeError, ValueError):
        return None
    user = db.session.get(User, user_id)
    if not user or not user.active:
        return None
    return user


def require_roles(*roles):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            user = get_current_user()
            if not user:
                return jsonify({"error": "Authentication required or account inactive"}), 401
            if roles and user.role not in roles:
                return jsonify({"error": "Forbidden: insufficient role"}), 403
            return fn(user, *args, **kwargs)
        return wrapper
    return decorator


def record_audit(actor_id: int | None, action: str, entity_type: str, entity_id: int | None, metadata: dict | None = None):
    safe_meta = metadata or {}
    entry = AuditLog(
        actor_id=actor_id,
        action=action,
        entity_type=entity_type,
        entity_id=entity_id,
        metadata_json=safe_meta,
    )
    db.session.add(entry)
    return entry


def normalize_answer(answer: str) -> str:
    return " ".join((answer or "").strip().lower().split())
