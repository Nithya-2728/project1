from flask import Blueprint, jsonify, request
from .models import Location, Report
from .utils import require_roles

locations_bp = Blueprint("locations", __name__, url_prefix="/api")


@locations_bp.get("/locations")
@require_roles("student", "security", "admin")
def list_locations(user):
    locs = Location.query.filter_by(active=True).order_by(Location.name.asc()).all()
    return jsonify({"locations": [loc.to_dict() for loc in locs]}), 200


@locations_bp.get("/map/reports")
@require_roles("student", "security", "admin")
def map_reports(user):
    kind = (request.args.get("kind") or "").strip().upper()
    category = (request.args.get("category") or "").strip()

    query = Report.query.filter(Report.status != "cancelled")
    if kind in ("LOST", "FOUND"):
        query = query.filter(Report.kind == kind)
    if category:
        query = query.filter(Report.category == category)

    reports = query.all()
    by_loc = {}
    for r in reports:
        if not r.location or not r.location.active:
            continue
        lid = r.location.id
        if lid not in by_loc:
            by_loc[lid] = {
                "location": r.location.to_dict(),
                "total": 0,
                "lost_count": 0,
                "found_count": 0,
                "open_count": 0,
                "returned_count": 0,
                "recent_items": [],
            }
        bucket = by_loc[lid]
        bucket["total"] += 1
        if r.kind == "LOST":
            bucket["lost_count"] += 1
        else:
            bucket["found_count"] += 1
        if r.status in ("open", "matched", "claimed"):
            bucket["open_count"] += 1
        elif r.status == "returned":
            bucket["returned_count"] += 1

        if len(bucket["recent_items"]) < 5:
            # Omit private details (no reporter email/name, no verification answers)
            bucket["recent_items"].append({
                "id": r.id,
                "kind": r.kind,
                "title": r.title,
                "category": r.category,
                "status": r.status,
                "occurred_at": r.occurred_at.isoformat() if r.occurred_at else None,
            })

    return jsonify({"pins": list(by_loc.values())}), 200
