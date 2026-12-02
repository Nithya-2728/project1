from flask import Blueprint, jsonify
from .models import Notification, db, utc_now
from .utils import require_roles

notifications_bp = Blueprint("notifications", __name__, url_prefix="/api/notifications")


@notifications_bp.get("")
@require_roles("student", "security", "admin")
def list_notifications(user):
    items = (
        Notification.query.filter_by(user_id=user.id)
        .order_by(Notification.created_at.desc())
        .limit(50)
        .all()
    )
    unread_count = Notification.query.filter_by(user_id=user.id, read_at=None).count()
    return jsonify({
        "notifications": [n.to_dict() for n in items],
        "unread_count": unread_count,
    }), 200


@notifications_bp.patch("/<int:notif_id>/read")
@require_roles("student", "security", "admin")
def mark_read(user, notif_id):
    notif = db.session.get(Notification, notif_id)
    if not notif:
        return jsonify({"error": "Notification not found"}), 404
    if notif.user_id != user.id:
        return jsonify({"error": "Forbidden"}), 403
    if notif.read_at is None:
        notif.read_at = utc_now()
        db.session.commit()
    return jsonify({"notification": notif.to_dict()}), 200
