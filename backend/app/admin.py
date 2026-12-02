from collections import defaultdict
from flask import Blueprint, jsonify, request
from .models import AuditLog, Location, Report, User, db
from .utils import record_audit, require_roles

admin_bp = Blueprint("admin", __name__, url_prefix="/api/admin")


@admin_bp.get("/analytics")
@require_roles("admin")
def analytics(user):
    reports = Report.query.all()
    by_category = defaultdict(int)
    by_status = defaultdict(int)
    by_building = defaultdict(int)
    by_month = defaultdict(lambda: {"LOST": 0, "FOUND": 0})

    total_lost = 0
    returned_lost = 0

    for r in reports:
        by_category[r.category] += 1
        by_status[r.status] += 1
        if r.location:
            by_building[r.location.name] += 1
        if r.occurred_at:
            month_key = r.occurred_at.strftime("%Y-%m")
            by_month[month_key][r.kind] += 1
        if r.kind == "LOST":
            total_lost += 1
            if r.status == "returned":
                returned_lost += 1

    recovery_rate = round((returned_lost / total_lost) * 100, 1) if total_lost > 0 else 0.0

    return jsonify({
        "totals": {
            "reports": len(reports),
            "lost": total_lost,
            "found": len(reports) - total_lost,
            "returned_lost": returned_lost,
            "recovery_rate": recovery_rate,
        },
        "by_category": dict(by_category),
        "by_status": dict(by_status),
        "by_building": dict(by_building),
        "by_month": dict(sorted(by_month.items())),
    }), 200


@admin_bp.get("/users")
@require_roles("admin")
def list_users(user):
    users = User.query.order_by(User.created_at.desc()).all()
    return jsonify({"users": [u.to_dict() for u in users]}), 200


@admin_bp.patch("/users/<int:user_id>")
@require_roles("admin")
def update_user(admin_user, user_id):
    target = db.session.get(User, user_id)
    if not target:
        return jsonify({"error": "User not found"}), 404

    data = request.get_json(silent=True) or {}
    if "role" in data:
        role = (data["role"] or "").strip().lower()
        if role not in ("student", "security", "admin"):
            return jsonify({"error": "Invalid role"}), 400
        target.role = role
    if "active" in data:
        target.active = bool(data["active"])

    record_audit(
        admin_user.id,
        "admin.user.update",
        "user",
        target.id,
        {"role": target.role, "active": target.active},
    )
    db.session.commit()
    return jsonify({"user": target.to_dict()}), 200


@admin_bp.post("/locations")
@require_roles("admin")
def create_location(admin_user):
    data = request.get_json(silent=True) or {}
    name = (data.get("name") or "").strip()
    try:
        lat = float(data.get("latitude"))
        lon = float(data.get("longitude"))
    except (TypeError, ValueError):
        return jsonify({"error": "Valid name, latitude, and longitude are required"}), 400

    if not name:
        return jsonify({"error": "Location name is required"}), 400
    if Location.query.filter_by(name=name).first():
        return jsonify({"error": "Location name already exists"}), 409

    loc = Location(name=name, latitude=lat, longitude=lon, active=True)
    db.session.add(loc)
    db.session.flush()
    record_audit(admin_user.id, "admin.location.create", "location", loc.id, {"name": name})
    db.session.commit()
    return jsonify({"location": loc.to_dict()}), 201


@admin_bp.get("/audit")
@require_roles("admin")
def audit_logs(admin_user):
    logs = AuditLog.query.order_by(AuditLog.timestamp.desc()).limit(100).all()
    return jsonify({"logs": [log.to_dict() for log in logs]}), 200
