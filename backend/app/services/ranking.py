import math
import os
import numpy as np
from ..models import Match, Notification, Report, db
from .embeddings import embed_image, embed_text, get_model_version
from .mail import send_match_email

MATCH_THRESHOLD = 0.25
TOP_K_MATCHES = 10


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371000.0
    phi1, phi2 = math.radians(lat1), math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)
    a = math.sin(dphi / 2) ** 2 + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def cosine_similarity(a: list[float], b: list[float]) -> float:
    return float(np.clip(np.dot(np.asarray(a, dtype=np.float32), np.asarray(b, dtype=np.float32)), 0.0, 1.0))


def compute_pair_score(lost: Report, found: Report) -> tuple[float, dict]:
    pairs = [
        (lost.text_vector, found.text_vector),
        (lost.text_vector, found.image_vector),
        (lost.image_vector, found.text_vector),
        (lost.image_vector, found.image_vector),
    ]
    scores = [cosine_similarity(a, b) for a, b in pairs if a is not None and b is not None]
    semantic = sum(scores) / len(scores) if scores else 0.0

    weights = {"semantic": 0.75, "location": 0.0, "time": 0.0}
    loc_score = None
    time_score = None

    if lost.location and found.location:
        dist_m = haversine_meters(
            lost.location.latitude,
            lost.location.longitude,
            found.location.latitude,
            found.location.longitude,
        )
        loc_score = float(np.exp(-dist_m / 300.0))
        weights["location"] = 0.15

    if lost.occurred_at and found.occurred_at:
        hours = abs((lost.occurred_at - found.occurred_at).total_seconds()) / 3600.0
        time_score = float(np.exp(-hours / 72.0))
        weights["time"] = 0.10

    total_w = sum(weights.values())
    w_sem = weights["semantic"] / total_w
    w_loc = weights["location"] / total_w
    w_time = weights["time"] / total_w

    final_score = w_sem * semantic
    if loc_score is not None:
        final_score += w_loc * loc_score
    if time_score is not None:
        final_score += w_time * time_score

    # Soft category signal (never a hard filter)
    if lost.category and found.category and lost.category.lower() == found.category.lower():
        final_score = min(1.0, final_score + 0.05)

    components = {
        "semantic": round(semantic, 4),
        "location": round(loc_score, 4) if loc_score is not None else None,
        "time": round(time_score, 4) if time_score is not None else None,
        "category_match": (lost.category or "").lower() == (found.category or "").lower(),
    }
    return float(round(final_score, 4)), components


def generate_embeddings_for_report(report: Report, upload_dir: str) -> bool:
    try:
        combined_text = f"{report.title}. {report.description}. Category: {report.category}"
        report.text_vector = embed_text(combined_text)
        if report.photo_key:
            photo_path = os.path.join(upload_dir, report.photo_key)
            if os.path.exists(photo_path):
                report.image_vector = embed_image(photo_path)
        report.embedding_state = "ready"
        report.model_version = get_model_version()
        db.session.commit()
        return True
    except Exception:
        db.session.rollback()
        report.embedding_state = "failed"
        db.session.commit()
        return False


def _ensure_notification(user_id: int, match: Match, message: str):
    existing = Notification.query.filter_by(user_id=user_id, match_id=match.id).first()
    if existing:
        return existing
    notif = Notification(
        user_id=user_id,
        match_id=match.id,
        message=message,
        email_state="pending",
    )
    db.session.add(notif)
    db.session.flush()
    return notif


def match_report(report: Report, threshold: float = MATCH_THRESHOLD) -> list[Match]:
    if report.status not in ("open", "matched") or report.embedding_state != "ready":
        return []

    opposite_kind = "FOUND" if report.kind == "LOST" else "LOST"
    candidates = Report.query.filter(
        Report.kind == opposite_kind,
        Report.status.in_(["open", "matched"]),
        Report.user_id != report.user_id,
        Report.embedding_state == "ready",
    ).all()

    scored = []
    for cand in candidates:
        lost, found = (report, cand) if report.kind == "LOST" else (cand, report)
        score, components = compute_pair_score(lost, found)
        if score >= threshold:
            scored.append((lost, found, score, components))

    scored.sort(key=lambda item: item[2], reverse=True)
    scored = scored[:TOP_K_MATCHES]

    saved_matches = []
    notifications_to_send = []
    model_version = get_model_version()

    for lost, found, score, components in scored:
        match = Match.query.filter_by(lost_id=lost.id, found_id=found.id).first()
        if match is None:
            match = Match(
                lost_id=lost.id,
                found_id=found.id,
                score=score,
                components=components,
                model_version=model_version,
            )
            db.session.add(match)
            db.session.flush()

            n_lost = _ensure_notification(
                lost.user_id,
                match,
                f"Potential match ({round(score * 100)}%) found for your lost item '{lost.title}'.",
            )
            n_found = _ensure_notification(
                found.user_id,
                match,
                f"Potential owner match ({round(score * 100)}%) for found item '{found.title}'.",
            )
            notifications_to_send.extend([(lost.user, n_lost), (found.user, n_found)])
        else:
            match.score = score
            match.components = components
            match.model_version = model_version
        saved_matches.append(match)

    if saved_matches and report.status == "open":
        report.status = "matched"

    db.session.commit()

    # Best-effort SMTP notification (in-app alert remains intact if SMTP fails)
    for user, notif in notifications_to_send:
        if user:
            send_match_email(user.email, notif)

    return saved_matches
