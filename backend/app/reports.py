import os
import uuid
from datetime import datetime, timezone
from flask import Blueprint, current_app, jsonify, request, send_from_directory
from PIL import Image, UnidentifiedImageError
from werkzeug.security import generate_password_hash
from .models import Claim, Location, Match, Report, Verification, db
from .services.ranking import generate_embeddings_for_report, match_report
from .utils import normalize_answer, record_audit, require_roles

reports_bp = Blueprint("reports", __name__, url_prefix="/api/reports")

ALLOWED_CATEGORIES = {
    "Electronics",
    "Bottles & Flasks",
    "Bags & Wallets",
    "Keys & ID Cards",
    "Books & Notes",
    "Clothing & Accessories",
    "Other",
}


def _parse_occurred_at(raw_value: str) -> datetime | None:
    if not raw_value:
        return None
    try:
        dt = datetime.fromisoformat(raw_value.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt
    except ValueError:
        return None


def _save_sanitized_image(file_storage, upload_dir: str) -> tuple[str | None, tuple | None]:
    if not file_storage or not file_storage.filename:
        return None, None
    os.makedirs(upload_dir, exist_ok=True)
    try:
        file_storage.stream.seek(0)
        with Image.open(file_storage.stream) as img:
            img.verify()
        file_storage.stream.seek(0)
        with Image.open(file_storage.stream) as img:
            # Strip EXIF metadata by creating a fresh RGB image
            clean_img = img.convert("RGB")
            clean_img.thumbnail((1600, 1600))
            filename = f"{uuid.uuid4().hex}.jpg"
            dest = os.path.join(upload_dir, filename)
            clean_img.save(dest, format="JPEG", quality=88)
            return filename, None
    except (UnidentifiedImageError, OSError, ValueError):
        return None, (jsonify({"error": "Invalid or corrupt image file"}), 400)


@reports_bp.post("")
@require_roles("student", "security", "admin")
def create_report(user):
    kind = (request.form.get("kind") or "").strip().upper()
    if kind not in ("LOST", "FOUND"):
        return jsonify({"error": "kind must be LOST or FOUND"}), 400

    title = (request.form.get("title") or "").strip()
    description = (request.form.get("description") or "").strip()
    category = (request.form.get("category") or "").strip()
    location_id_raw = request.form.get("location_id")
    occurred_at = _parse_occurred_at(request.form.get("occurred_at") or "")

    if not title or len(title) > 160:
        return jsonify({"error": "title is required (max 160 chars)"}), 400
    if not description or len(description) < 5:
        return jsonify({"error": "description is required (min 5 chars)"}), 400
    if not category:
        return jsonify({"error": "category is required"}), 400
    if not occurred_at:
        return jsonify({"error": "Valid occurred_at ISO timestamp is required"}), 400

    try:
        location_id = int(location_id_raw)
    except (TypeError, ValueError):
        return jsonify({"error": "Valid location_id is required"}), 400

    location = db.session.get(Location, location_id)
    if not location or not location.active:
        return jsonify({"error": "Selected location does not exist or is inactive"}), 400

    photo = request.files.get("photo")
    if kind == "FOUND" and (not photo or not photo.filename):
        return jsonify({"error": "Photo is required for FOUND item reports"}), 400

    upload_dir = current_app.config["UPLOAD_DIR"]
    photo_key, img_err = _save_sanitized_image(photo, upload_dir)
    if img_err:
        return img_err

    question = (request.form.get("question") or "").strip()
    expected_answer = request.form.get("expected_answer") or ""
    if kind == "FOUND" and not question:
        question = "Describe a unique identifying detail of this item."

    report = Report(
        user_id=user.id,
        kind=kind,
        title=title,
        description=description,
        category=category,
        location_id=location.id,
        occurred_at=occurred_at,
        photo_key=photo_key,
        embedding_state="pending",
        status="open",
    )
    db.session.add(report)
    db.session.flush()

    if kind == "FOUND":
        expected_hash = (
            generate_password_hash(normalize_answer(expected_answer))
            if expected_answer.strip()
            else None
        )
        verif = Verification(
            found_id=report.id,
            question=question,
            expected_answer_hash=expected_hash,
        )
        db.session.add(verif)

    record_audit(user.id, "report.create", "report", report.id, {"kind": kind, "category": category})
    db.session.commit()

    # Generate embeddings & rank matches unless deferred for worker testing
    if current_app.config.get("SYNC_EMBEDDINGS", True):
        if generate_embeddings_for_report(report, upload_dir):
            match_report(report)

    return jsonify({"report": report.to_dict()}), 201


@reports_bp.get("/mine")
@require_roles("student", "security", "admin")
def my_reports(user):
    reports = Report.query.filter_by(user_id=user.id).order_by(Report.created_at.desc()).all()
    return jsonify({"reports": [r.to_dict() for r in reports]}), 200


@reports_bp.get("/<int:report_id>")
@require_roles("student", "security", "admin")
def get_report(user, report_id):
    report = db.session.get(Report, report_id)
    if not report:
        return jsonify({"error": "Report not found"}), 404
    return jsonify({"report": report.to_dict()}), 200


@reports_bp.get("/<int:report_id>/photo")
@require_roles("student", "security", "admin")
def get_report_photo(user, report_id):
    report = db.session.get(Report, report_id)
    if not report or not report.photo_key:
        return jsonify({"error": "Photo not found"}), 404
    upload_dir = os.path.abspath(current_app.config["UPLOAD_DIR"])
    return send_from_directory(upload_dir, report.photo_key)


@reports_bp.patch("/<int:report_id>")
@require_roles("student", "security", "admin")
def update_report(user, report_id):
    report = db.session.get(Report, report_id)
    if not report:
        return jsonify({"error": "Report not found"}), 404
    if report.user_id != user.id and user.role != "admin":
        return jsonify({"error": "Forbidden: only the owner can edit this report"}), 403
    if report.status in ("returned", "cancelled") and user.role != "admin":
        return jsonify({"error": "Returned or cancelled reports cannot be edited without admin review"}), 400
    if report.status == "claimed" and user.role != "admin":
        return jsonify({"error": "Claimed reports cannot be edited"}), 400

    data = request.get_json(silent=True) or {}
    if "title" in data and data["title"].strip():
        report.title = data["title"].strip()[:160]
    if "description" in data and data["description"].strip():
        report.description = data["description"].strip()
    if "category" in data and data["category"].strip():
        report.category = data["category"].strip()
    if "location_id" in data:
        loc = db.session.get(Location, int(data["location_id"]))
        if not loc or not loc.active:
            return jsonify({"error": "Invalid location_id"}), 400
        report.location_id = loc.id

    # Invalidate stale matches and regenerate embeddings
    Match.query.filter((Match.lost_id == report.id) | (Match.found_id == report.id)).delete(synchronize_session=False)
    report.embedding_state = "pending"
    if report.status == "matched":
        report.status = "open"
    record_audit(user.id, "report.update", "report", report.id)
    db.session.commit()

    if current_app.config.get("SYNC_EMBEDDINGS", True):
        if generate_embeddings_for_report(report, current_app.config["UPLOAD_DIR"]):
            match_report(report)

    return jsonify({"report": report.to_dict()}), 200


@reports_bp.post("/<int:report_id>/cancel")
@require_roles("student", "security", "admin")
def cancel_report(user, report_id):
    report = db.session.get(Report, report_id)
    if not report:
        return jsonify({"error": "Report not found"}), 404
    if report.user_id != user.id and user.role != "admin":
        return jsonify({"error": "Forbidden"}), 403
    if report.status in ("claimed", "returned"):
        return jsonify({"error": "Cannot cancel a report that has an approved claim or is returned"}), 400

    approved_claim = (
        Claim.query.join(Match, Claim.match_id == Match.id)
        .filter(
            ((Match.lost_id == report.id) | (Match.found_id == report.id)),
            Claim.state.in_(["approved", "returned"]),
        )
        .first()
    )
    if approved_claim:
        return jsonify({"error": "Cannot cancel after a claim has been approved"}), 400

    report.status = "cancelled"
    record_audit(user.id, "report.cancel", "report", report.id)
    db.session.commit()
    return jsonify({"report": report.to_dict()}), 200
