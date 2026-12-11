from flask import Blueprint, jsonify, request
from flask_jwt_extended import create_access_token
from werkzeug.security import check_password_hash, generate_password_hash
from .models import User, db
from .utils import record_audit, require_roles

auth_bp = Blueprint("auth", __name__, url_prefix="/api/auth")


@auth_bp.post("/register")
def register():
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    if not name or not email or len(password) < 6:
        return jsonify({"error": "Name, valid email, and password (min 6 chars) are required"}), 400

    mailbox, separator, domain = email.partition("@")
    if not mailbox or not separator or not domain or "@" in domain or any(char.isspace() for char in email):
        return jsonify({"error": "Invalid email format"}), 400

    if User.query.filter_by(email=email).first():
        return jsonify({"error": "Email is already registered"}), 409

    # Public registration always assigns student role regardless of payload
    user = User(
        name=name,
        email=email,
        password_hash=generate_password_hash(password),
        role="student",
        active=True,
    )
    db.session.add(user)
    db.session.flush()
    record_audit(user.id, "user.register", "user", user.id, {"role": "student"})
    db.session.commit()

    token = create_access_token(identity=str(user.id))
    return jsonify({"access_token": token, "user": user.to_dict()}), 201


@auth_bp.post("/login")
def login():
    data = request.get_json(silent=True) or {}
    email = (data.get("email") or "").strip().lower()
    password = data.get("password") or ""

    user = User.query.filter_by(email=email).first()
    if not user or not check_password_hash(user.password_hash, password):
        return jsonify({"error": "Invalid email or password"}), 401
    if not user.active:
        return jsonify({"error": "Account is deactivated"}), 403

    token = create_access_token(identity=str(user.id))
    record_audit(user.id, "user.login", "user", user.id)
    db.session.commit()
    return jsonify({"access_token": token, "user": user.to_dict()}), 200


@auth_bp.get("/me")
@require_roles()
def me(user):
    return jsonify({"user": user.to_dict()}), 200
