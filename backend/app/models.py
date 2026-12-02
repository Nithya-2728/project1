from datetime import datetime, timezone
from flask_sqlalchemy import SQLAlchemy

db = SQLAlchemy()


def utc_now():
    return datetime.now(timezone.utc)


class User(db.Model):
    __tablename__ = "users"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), nullable=False)
    email = db.Column(db.String(255), unique=True, nullable=False, index=True)
    password_hash = db.Column(db.String(255), nullable=False)
    role = db.Column(db.String(20), nullable=False, default="student")  # student, security, admin
    active = db.Column(db.Boolean, nullable=False, default=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utc_now)

    reports = db.relationship("Report", back_populates="user", lazy="dynamic")

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "email": self.email,
            "role": self.role,
            "active": self.active,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class Location(db.Model):
    __tablename__ = "locations"

    id = db.Column(db.Integer, primary_key=True)
    name = db.Column(db.String(120), unique=True, nullable=False)
    latitude = db.Column(db.Float, nullable=False)
    longitude = db.Column(db.Float, nullable=False)
    active = db.Column(db.Boolean, nullable=False, default=True)

    def to_dict(self):
        return {
            "id": self.id,
            "name": self.name,
            "latitude": self.latitude,
            "longitude": self.longitude,
            "active": self.active,
        }


class Report(db.Model):
    __tablename__ = "reports"
    __table_args__ = (
        db.Index("ix_reports_kind_status_category", "kind", "status", "category"),
        db.Index("ix_reports_location_id", "location_id"),
        db.Index("ix_reports_occurred_at", "occurred_at"),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    kind = db.Column(db.String(10), nullable=False)  # LOST, FOUND
    title = db.Column(db.String(160), nullable=False)
    description = db.Column(db.Text, nullable=False)
    category = db.Column(db.String(60), nullable=False)
    location_id = db.Column(db.Integer, db.ForeignKey("locations.id"), nullable=False)
    occurred_at = db.Column(db.DateTime(timezone=True), nullable=False)
    photo_key = db.Column(db.String(255), nullable=True)
    text_vector = db.Column(db.JSON, nullable=True)
    image_vector = db.Column(db.JSON, nullable=True)
    embedding_state = db.Column(db.String(20), nullable=False, default="pending")  # pending, ready, failed
    model_version = db.Column(db.String(64), nullable=True)
    status = db.Column(db.String(20), nullable=False, default="open")  # open, matched, claimed, returned, cancelled
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utc_now)

    user = db.relationship("User", back_populates="reports")
    location = db.relationship("Location")
    verification = db.relationship(
        "Verification",
        back_populates="found_report",
        uselist=False,
        cascade="all, delete-orphan",
    )

    def to_dict(self, include_private=False):
        data = {
            "id": self.id,
            "user_id": self.user_id,
            "kind": self.kind,
            "title": self.title,
            "description": self.description,
            "category": self.category,
            "location_id": self.location_id,
            "location_name": self.location.name if self.location else None,
            "occurred_at": self.occurred_at.isoformat() if self.occurred_at else None,
            "has_photo": bool(self.photo_key),
            "photo_url": f"/api/reports/{self.id}/photo" if self.photo_key else None,
            "embedding_state": self.embedding_state,
            "model_version": self.model_version,
            "status": self.status,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if self.kind == "FOUND" and self.verification:
            data["verification_question"] = self.verification.question
        if include_private:
            data["reporter_name"] = self.user.name if self.user else None
        return data


class Match(db.Model):
    __tablename__ = "matches"
    __table_args__ = (
        db.UniqueConstraint("lost_id", "found_id", name="uq_matches_lost_found"),
    )

    id = db.Column(db.Integer, primary_key=True)
    lost_id = db.Column(db.Integer, db.ForeignKey("reports.id"), nullable=False, index=True)
    found_id = db.Column(db.Integer, db.ForeignKey("reports.id"), nullable=False, index=True)
    score = db.Column(db.Float, nullable=False)
    components = db.Column(db.JSON, nullable=False, default=dict)
    model_version = db.Column(db.String(64), nullable=False)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utc_now)

    lost_report = db.relationship("Report", foreign_keys=[lost_id])
    found_report = db.relationship("Report", foreign_keys=[found_id])


class Verification(db.Model):
    __tablename__ = "verifications"

    id = db.Column(db.Integer, primary_key=True)
    found_id = db.Column(db.Integer, db.ForeignKey("reports.id"), unique=True, nullable=False)
    question = db.Column(db.String(255), nullable=False)
    expected_answer_hash = db.Column(db.String(255), nullable=True)
    attempts = db.Column(db.Integer, nullable=False, default=0)

    found_report = db.relationship("Report", back_populates="verification")


class Claim(db.Model):
    __tablename__ = "claims"
    __table_args__ = (
        db.Index("ix_claims_match_state", "match_id", "state"),
    )

    id = db.Column(db.Integer, primary_key=True)
    match_id = db.Column(db.Integer, db.ForeignKey("matches.id"), nullable=False)
    found_id = db.Column(db.Integer, db.ForeignKey("reports.id"), nullable=False, index=True)
    claimant_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False)
    answer_hash = db.Column(db.String(255), nullable=True)
    answer_matched = db.Column(db.Boolean, nullable=True)
    private_evidence = db.Column(db.Text, nullable=False)
    state = db.Column(db.String(20), nullable=False, default="pending")  # pending, approved, rejected, returned, cancelled
    reviewer_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    reviewed_at = db.Column(db.DateTime(timezone=True), nullable=True)
    returned_by_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    returned_at = db.Column(db.DateTime(timezone=True), nullable=True)
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utc_now)

    match = db.relationship("Match")
    found_report = db.relationship("Report", foreign_keys=[found_id])
    claimant = db.relationship("User", foreign_keys=[claimant_id])
    reviewer = db.relationship("User", foreign_keys=[reviewer_id])
    returned_by = db.relationship("User", foreign_keys=[returned_by_id])

    def to_dict(self, include_evidence=False):
        data = {
            "id": self.id,
            "match_id": self.match_id,
            "found_id": self.found_id,
            "lost_id": self.match.lost_id if self.match else None,
            "claimant_id": self.claimant_id,
            "state": self.state,
            "answer_matched": self.answer_matched,
            "reviewer_id": self.reviewer_id,
            "reviewed_at": self.reviewed_at.isoformat() if self.reviewed_at else None,
            "returned_by_id": self.returned_by_id,
            "returned_at": self.returned_at.isoformat() if self.returned_at else None,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }
        if self.match:
            data["match_score"] = round(self.match.score * 100, 1)
            if self.match.lost_report:
                data["lost_title"] = self.match.lost_report.title
                data["lost_category"] = self.match.lost_report.category
            if self.match.found_report:
                data["found_title"] = self.match.found_report.title
                data["found_location"] = (
                    self.match.found_report.location.name
                    if self.match.found_report.location
                    else None
                )
                data["found_photo_url"] = (
                    f"/api/reports/{self.match.found_report.id}/photo"
                    if self.match.found_report.photo_key
                    else None
                )
        if include_evidence:
            data["private_evidence"] = self.private_evidence
            data["claimant_name"] = self.claimant.name if self.claimant else None
        return data


class Notification(db.Model):
    __tablename__ = "notifications"
    __table_args__ = (
        db.UniqueConstraint("user_id", "match_id", name="uq_notifications_user_match"),
    )

    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=False, index=True)
    match_id = db.Column(db.Integer, db.ForeignKey("matches.id"), nullable=True)
    message = db.Column(db.String(500), nullable=False)
    read_at = db.Column(db.DateTime(timezone=True), nullable=True)
    email_state = db.Column(db.String(20), nullable=False, default="pending")  # pending, sent, failed
    created_at = db.Column(db.DateTime(timezone=True), nullable=False, default=utc_now)

    def to_dict(self):
        return {
            "id": self.id,
            "user_id": self.user_id,
            "match_id": self.match_id,
            "message": self.message,
            "read_at": self.read_at.isoformat() if self.read_at else None,
            "email_state": self.email_state,
            "created_at": self.created_at.isoformat() if self.created_at else None,
        }


class AuditLog(db.Model):
    __tablename__ = "audit_logs"

    id = db.Column(db.Integer, primary_key=True)
    actor_id = db.Column(db.Integer, db.ForeignKey("users.id"), nullable=True)
    action = db.Column(db.String(80), nullable=False, index=True)
    entity_type = db.Column(db.String(40), nullable=False)
    entity_id = db.Column(db.Integer, nullable=True)
    metadata_json = db.Column(db.JSON, nullable=True)
    timestamp = db.Column(db.DateTime(timezone=True), nullable=False, default=utc_now, index=True)

    actor = db.relationship("User")

    def to_dict(self):
        return {
            "id": self.id,
            "actor_id": self.actor_id,
            "actor_name": self.actor.name if self.actor else "System",
            "action": self.action,
            "entity_type": self.entity_type,
            "entity_id": self.entity_id,
            "metadata": self.metadata_json or {},
            "timestamp": self.timestamp.isoformat() if self.timestamp else None,
        }
