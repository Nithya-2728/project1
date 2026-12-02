from flask import Blueprint, jsonify, request
from werkzeug.security import check_password_hash, generate_password_hash
from .models import Claim, Match, Notification, Report, Verification, db, utc_now
from .utils import normalize_answer, record_audit, require_roles

claims_bp = Blueprint("claims", __name__, url_prefix="/api")

MAX_VERIFICATION_ATTEMPTS = 5


@claims_bp.post("/matches/<int:match_id>/claims")
@require_roles("student", "security", "admin")
def submit_claim(user, match_id):
    match = db.session.get(Match, match_id)
    if not match:
        return jsonify({"error": "Match not found"}), 404

    lost = match.lost_report
    found = match.found_report
    if not lost or not found:
        return jsonify({"error": "Associated reports not found"}), 404

    if lost.user_id != user.id:
        return jsonify({"error": "Forbidden: only the lost item reporter may submit a claim"}), 403

    if found.status in ("claimed", "returned", "cancelled") or lost.status in ("returned", "cancelled"):
        return jsonify({"error": "One of the reports is already closed or claimed"}), 409

    existing = Claim.query.filter_by(match_id=match.id, claimant_id=user.id).filter(
        Claim.state.in_(["pending", "approved", "returned"])
    ).first()
    if existing:
        return jsonify({"error": "An active claim already exists for this match"}), 409

    data = request.get_json(silent=True) or {}
    answer = (data.get("answer") or "").strip()
    private_evidence = (data.get("private_evidence") or "").strip()
    if not private_evidence and not answer:
        return jsonify({"error": "Provide verification answer or private ownership evidence"}), 400

    verif = Verification.query.filter_by(found_id=found.id).first()
    answer_matched = None
    if verif:
        if verif.attempts >= MAX_VERIFICATION_ATTEMPTS:
            return jsonify({"error": "Too many verification attempts on this item"}), 429
        verif.attempts += 1
        if verif.expected_answer_hash and answer:
            answer_matched = check_password_hash(verif.expected_answer_hash, normalize_answer(answer))
        elif verif.expected_answer_hash and not answer:
            answer_matched = False

    claim = Claim(
        match_id=match.id,
        found_id=found.id,
        claimant_id=user.id,
        answer_hash=generate_password_hash(normalize_answer(answer)) if answer else None,
        answer_matched=answer_matched,
        private_evidence=private_evidence or f"Verification answer: {answer}",
        state="pending",
    )
    db.session.add(claim)
    db.session.flush()
    record_audit(
        user.id,
        "claim.submit",
        "claim",
        claim.id,
        {"match_id": match.id, "answer_matched": answer_matched},
    )
    db.session.commit()
    return jsonify({"claim": claim.to_dict(include_evidence=True)}), 201


@claims_bp.get("/claims/mine")
@require_roles("student", "security", "admin")
def my_claims(user):
    submitted = (
        Claim.query.filter_by(claimant_id=user.id)
        .order_by(Claim.created_at.desc())
        .all()
    )
    review_queue = (
        Claim.query.join(Report, Claim.found_id == Report.id)
        .filter(Report.user_id == user.id)
        .order_by(Claim.created_at.desc())
        .all()
    )
    return jsonify({
        "submitted_claims": [c.to_dict(include_evidence=True) for c in submitted],
        "review_queue": [c.to_dict(include_evidence=True) for c in review_queue],
    }), 200


@claims_bp.post("/claims/<int:claim_id>/decision")
@require_roles("student", "security", "admin")
def decide_claim(user, claim_id):
    data = request.get_json(silent=True) or {}
    decision = (data.get("decision") or "").strip().lower()
    if decision not in ("approve", "reject"):
        return jsonify({"error": "decision must be 'approve' or 'reject'"}), 400

    claim = db.session.get(Claim, claim_id)
    if not claim:
        return jsonify({"error": "Claim not found"}), 404

    found_report = (
        db.session.query(Report)
        .filter(Report.id == claim.found_id)
        .with_for_update()
        .first()
    )
    if not found_report:
        return jsonify({"error": "Found report not found"}), 404

    if found_report.user_id != user.id and user.role not in ("security", "admin"):
        return jsonify({"error": "Forbidden: only the finder or security staff may review this claim"}), 403

    if claim.state != "pending":
        return jsonify({"error": f"Claim is already {claim.state}"}), 409

    if decision == "approve":
        already_approved = Claim.query.filter(
            Claim.found_id == found_report.id,
            Claim.state.in_(["approved", "returned"]),
            Claim.id != claim.id,
        ).first()
        if already_approved or found_report.status in ("claimed", "returned"):
            return jsonify({"error": "Another claim is already approved for this found item"}), 409

        claim.state = "approved"
        claim.reviewer_id = user.id
        claim.reviewed_at = utc_now()
        found_report.status = "claimed"

        # Reject competing pending claims for the same found item
        competing = Claim.query.filter(
            Claim.found_id == found_report.id,
            Claim.state == "pending",
            Claim.id != claim.id,
        ).all()
        for other in competing:
            other.state = "rejected"
            other.reviewer_id = user.id
            other.reviewed_at = utc_now()

        record_audit(user.id, "claim.approve", "claim", claim.id, {"found_id": found_report.id})
    else:
        claim.state = "rejected"
        claim.reviewer_id = user.id
        claim.reviewed_at = utc_now()
        record_audit(user.id, "claim.reject", "claim", claim.id, {"found_id": found_report.id})

    db.session.commit()
    return jsonify({"claim": claim.to_dict(include_evidence=True)}), 200


@claims_bp.get("/security/claims")
@require_roles("security", "admin")
def security_claims(user):
    claims = (
        Claim.query.filter(Claim.state.in_(["pending", "approved", "returned"]))
        .order_by(Claim.created_at.desc())
        .all()
    )
    return jsonify({"claims": [c.to_dict(include_evidence=True) for c in claims]}), 200


@claims_bp.post("/claims/<int:claim_id>/return")
@require_roles("security", "admin")
def confirm_return(user, claim_id):
    claim = db.session.get(Claim, claim_id)
    if not claim:
        return jsonify({"error": "Claim not found"}), 404

    if claim.state == "returned":
        # Idempotent repeat return
        return jsonify({"claim": claim.to_dict(include_evidence=True), "idempotent": True}), 200

    if claim.state != "approved":
        return jsonify({"error": "Only approved claims can be marked as returned"}), 400

    found_report = (
        db.session.query(Report)
        .filter(Report.id == claim.found_id)
        .with_for_update()
        .first()
    )
    lost_report = db.session.get(Report, claim.match.lost_id) if claim.match else None

    claim.state = "returned"
    claim.returned_by_id = user.id
    claim.returned_at = utc_now()

    if found_report:
        found_report.status = "returned"
    if lost_report:
        lost_report.status = "returned"

    # Close any remaining competing claims
    competing = Claim.query.filter(
        Claim.found_id == claim.found_id,
        Claim.id != claim.id,
        Claim.state == "pending",
    ).all()
    for other in competing:
        other.state = "rejected"

    record_audit(
        user.id,
        "claim.return",
        "claim",
        claim.id,
        {"found_id": claim.found_id, "lost_id": lost_report.id if lost_report else None},
    )
    db.session.commit()
    return jsonify({"claim": claim.to_dict(include_evidence=True), "idempotent": False}), 200
