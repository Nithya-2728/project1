from flask import Blueprint, current_app, jsonify
from .models import Match, Report, db
from .services.ranking import generate_embeddings_for_report, match_report
from .utils import require_roles

matches_bp = Blueprint("matches", __name__, url_prefix="/api/reports")


def _serialize_match(match: Match, perspective_report: Report) -> dict:
    other = match.found_report if perspective_report.kind == "LOST" else match.lost_report
    return {
        "id": match.id,
        "lost_id": match.lost_id,
        "found_id": match.found_id,
        "score": round(match.score * 100, 1),
        "raw_score": match.score,
        "components": match.components,
        "model_version": match.model_version,
        "created_at": match.created_at.isoformat() if match.created_at else None,
        "candidate": other.to_dict() if other else None,
    }


@matches_bp.get("/<int:report_id>/matches")
@require_roles("student", "security", "admin")
def get_matches(user, report_id):
    report = db.session.get(Report, report_id)
    if not report:
        return jsonify({"error": "Report not found"}), 404
    if report.user_id != user.id and user.role not in ("security", "admin"):
        return jsonify({"error": "Forbidden"}), 403

    if report.kind == "LOST":
        rows = Match.query.filter_by(lost_id=report.id).order_by(Match.score.desc()).all()
    else:
        rows = Match.query.filter_by(found_id=report.id).order_by(Match.score.desc()).all()

    return jsonify({
        "report": report.to_dict(),
        "matches": [_serialize_match(m, report) for m in rows],
    }), 200


@matches_bp.post("/<int:report_id>/rematch")
@require_roles("student", "security", "admin")
def rematch(user, report_id):
    report = db.session.get(Report, report_id)
    if not report:
        return jsonify({"error": "Report not found"}), 404
    if report.user_id != user.id and user.role not in ("security", "admin"):
        return jsonify({"error": "Forbidden"}), 403

    if report.embedding_state != "ready":
        generate_embeddings_for_report(report, current_app.config["UPLOAD_DIR"])

    matches = match_report(report)
    return jsonify({
        "report": report.to_dict(),
        "matches": [_serialize_match(m, report) for m in matches],
    }), 200
