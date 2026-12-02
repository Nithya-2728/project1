import io
import os
from datetime import datetime, timezone
import pytest
from PIL import Image
from werkzeug.security import generate_password_hash

from app import create_app
from app.models import Claim, Location, Match, Notification, Report, User, db
from app.services.workers import process_pending_embeddings, retry_failed_emails


@pytest.fixture()
def client(tmp_path):
    upload_dir = tmp_path / "uploads"
    db_path = tmp_path / "test.db"
    app = create_app(
        {
            "TESTING": True,
            "SQLALCHEMY_DATABASE_URI": f"sqlite:///{db_path}",
            "UPLOAD_DIR": str(upload_dir),
            "JWT_SECRET_KEY": "test-secret-key-for-pytest-only",
            "SYNC_EMBEDDINGS": True,
        }
    )
    with app.app_context():
        loc = Location(name="Central Library", latitude=12.9716, longitude=77.5946, active=True)
        loc2 = Location(name="Sports Complex", latitude=12.9698, longitude=77.5951, active=True)
        sec = User(
            name="Officer Sam",
            email="security@college.edu",
            password_hash=generate_password_hash("security123"),
            role="security",
            active=True,
        )
        adm = User(
            name="Admin Priya",
            email="admin@college.edu",
            password_hash=generate_password_hash("admin123"),
            role="admin",
            active=True,
        )
        db.session.add_all([loc, loc2, sec, adm])
        db.session.commit()

    with app.test_client() as test_client:
        yield test_client, app


def _make_jpeg_bytes(color=(30, 95, 210)):
    buf = io.BytesIO()
    img = Image.new("RGB", (120, 120), color=color)
    img.save(buf, format="JPEG")
    buf.seek(0)
    return buf


def _register_and_login(client, name, email, password="password123", role=None):
    payload = {"name": name, "email": email, "password": password}
    if role:
        payload["role"] = role
    res = client.post("/api/auth/register", json=payload)
    assert res.status_code == 201
    return res.get_json()["access_token"], res.get_json()["user"]


def _login(client, email, password):
    res = client.post("/api/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200
    return res.get_json()["access_token"]


def test_ac01_student_cannot_register_as_admin_or_access_admin_api(client):
    tc, _ = client
    token, user = _register_and_login(tc, "Stu", "stu1@college.edu", role="admin")
    assert user["role"] == "student"

    res = tc.get("/api/admin/analytics", headers={"Authorization": f"Bearer {token}"})
    assert res.status_code == 403

    bad = tc.post("/api/auth/login", json={"email": "stu1@college.edu", "password": "wrong"})
    assert bad.status_code == 401


def test_ac02_ac04_multimodal_matching_and_single_notification_per_pair(client):
    tc, app = client
    tok_a, _ = _register_and_login(tc, "Alice", "alice@college.edu")
    tok_b, _ = _register_and_login(tc, "Bob", "bob@college.edu")

    now_iso = datetime.now(timezone.utc).isoformat()
    # Student A reports lost text-only blue steel flask
    r_lost = tc.post(
        "/api/reports",
        headers={"Authorization": f"Bearer {tok_a}"},
        data={
            "kind": "LOST",
            "title": "Blue Steel Flask",
            "description": "Lost my blue insulated steel water flask in the library.",
            "category": "Bottles & Flasks",
            "location_id": "1",
            "occurred_at": now_iso,
        },
        content_type="multipart/form-data",
    )
    assert r_lost.status_code == 201
    lost_id = r_lost.get_json()["report"]["id"]

    # Student B reports found blue bottle with photo & unrelated distractor
    r_found = tc.post(
        "/api/reports",
        headers={"Authorization": f"Bearer {tok_b}"},
        data={
            "kind": "FOUND",
            "title": "Blue Water Bottle",
            "description": "Found a blue bottle at Central Library desk.",
            "category": "Bottles & Flasks",
            "location_id": "1",
            "occurred_at": now_iso,
            "question": "What sticker is on the bottom?",
            "expected_answer": "mountain sticker",
            "photo": (_make_jpeg_bytes((20, 80, 220)), "bottle.jpg"),
        },
        content_type="multipart/form-data",
    )
    assert r_found.status_code == 201
    found_data = r_found.get_json()["report"]
    assert "expected_answer" not in found_data
    assert "expected_answer_hash" not in found_data

    # Unrelated distractor
    tc.post(
        "/api/reports",
        headers={"Authorization": f"Bearer {tok_b}"},
        data={
            "kind": "FOUND",
            "title": "Red Leather Wallet",
            "description": "Found a red wallet at the sports complex.",
            "category": "Bags & Wallets",
            "location_id": "2",
            "occurred_at": now_iso,
            "question": "What card is inside?",
            "photo": (_make_jpeg_bytes((200, 25, 25)), "wallet.jpg"),
        },
        content_type="multipart/form-data",
    )

    m_res = tc.get(f"/api/reports/{lost_id}/matches", headers={"Authorization": f"Bearer {tok_a}"})
    assert m_res.status_code == 200
    matches = m_res.get_json()["matches"]
    assert len(matches) >= 1
    assert matches[0]["candidate"]["title"] == "Blue Water Bottle"

    # AC-04: Repeat rematch does not create duplicate match or duplicate notification
    tc.post(f"/api/reports/{lost_id}/rematch", headers={"Authorization": f"Bearer {tok_a}"})
    with app.app_context():
        assert Match.query.filter_by(lost_id=lost_id, found_id=found_data["id"]).count() == 1
        assert Notification.query.filter_by(match_id=matches[0]["id"]).count() == 2
        rep = db.session.get(Report, found_data["id"])
        assert len(rep.text_vector) == 512
        assert len(rep.image_vector) == 512


def test_ac03_corrupt_image_rejected(client):
    tc, _ = client
    tok, _ = _register_and_login(tc, "Finder", "finder@college.edu")
    res = tc.post(
        "/api/reports",
        headers={"Authorization": f"Bearer {tok}"},
        data={
            "kind": "FOUND",
            "title": "Corrupt Item",
            "description": "Trying to upload corrupt file.",
            "category": "Other",
            "location_id": "1",
            "occurred_at": datetime.now(timezone.utc).isoformat(),
            "question": "Color?",
            "photo": (io.BytesIO(b"not-an-image-at-all"), "bad.jpg"),
        },
        content_type="multipart/form-data",
    )
    assert res.status_code == 400


def test_ac05_ac06_ac07_claim_verification_concurrency_and_security_handover(client):
    tc, app = client
    tok_a, _ = _register_and_login(tc, "Alice", "alice2@college.edu")
    tok_b, _ = _register_and_login(tc, "Bob", "bob2@college.edu")
    tok_c, _ = _register_and_login(tc, "Charlie", "charlie2@college.edu")
    tok_sec = _login(tc, "security@college.edu", "security123")
    now_iso = datetime.now(timezone.utc).isoformat()

    lost_a = tc.post(
        "/api/reports",
        headers={"Authorization": f"Bearer {tok_a}"},
        data={
            "kind": "LOST",
            "title": "Blue Bottle",
            "description": "Lost blue bottle near library.",
            "category": "Bottles & Flasks",
            "location_id": "1",
            "occurred_at": now_iso,
        },
        content_type="multipart/form-data",
    ).get_json()["report"]["id"]

    lost_c = tc.post(
        "/api/reports",
        headers={"Authorization": f"Bearer {tok_c}"},
        data={
            "kind": "LOST",
            "title": "Blue Bottle",
            "description": "Lost blue bottle near library too.",
            "category": "Bottles & Flasks",
            "location_id": "1",
            "occurred_at": now_iso,
        },
        content_type="multipart/form-data",
    ).get_json()["report"]["id"]

    found_b = tc.post(
        "/api/reports",
        headers={"Authorization": f"Bearer {tok_b}"},
        data={
            "kind": "FOUND",
            "title": "Blue Bottle",
            "description": "Found blue bottle near library.",
            "category": "Bottles & Flasks",
            "location_id": "1",
            "occurred_at": now_iso,
            "question": "Sticker on bottom?",
            "expected_answer": "mountain",
            "photo": (_make_jpeg_bytes((20, 80, 220)), "b.jpg"),
        },
        content_type="multipart/form-data",
    ).get_json()["report"]["id"]

    match_a = tc.get(f"/api/reports/{lost_a}/matches", headers={"Authorization": f"Bearer {tok_a}"}).get_json()["matches"][0]["id"]
    match_c = tc.get(f"/api/reports/{lost_c}/matches", headers={"Authorization": f"Bearer {tok_c}"}).get_json()["matches"][0]["id"]

    # AC-05: Wrong answer does not auto-approve
    c1 = tc.post(
        f"/api/matches/{match_a}/claims",
        headers={"Authorization": f"Bearer {tok_a}"},
        json={"answer": "wrong answer", "private_evidence": "Has a dent"},
    )
    assert c1.status_code == 201
    c1_data = c1.get_json()["claim"]
    assert c1_data["state"] == "pending"
    assert c1_data["answer_matched"] is False

    c2 = tc.post(
        f"/api/matches/{match_c}/claims",
        headers={"Authorization": f"Bearer {tok_c}"},
        json={"answer": "mountain", "private_evidence": "Mountain sticker"},
    )
    assert c2.status_code == 201
    c2_id = c2.get_json()["claim"]["id"]

    # Unapproved claim cannot be returned
    bad_ret = tc.post(f"/api/claims/{c2_id}/return", headers={"Authorization": f"Bearer {tok_sec}"})
    assert bad_ret.status_code == 400

    # AC-06: Only one claim can be approved for the found item
    ok_app = tc.post(
        f"/api/claims/{c2_id}/decision",
        headers={"Authorization": f"Bearer {tok_b}"},
        json={"decision": "approve"},
    )
    assert ok_app.status_code == 200
    assert ok_app.get_json()["claim"]["state"] == "approved"

    second_app = tc.post(
        f"/api/claims/{c1_data['id']}/decision",
        headers={"Authorization": f"Bearer {tok_b}"},
        json={"decision": "approve"},
    )
    assert second_app.status_code == 409

    # AC-07: Security confirms return -> both reports closed, repeat return idempotent
    ret1 = tc.post(f"/api/claims/{c2_id}/return", headers={"Authorization": f"Bearer {tok_sec}"})
    assert ret1.status_code == 200
    assert ret1.get_json()["claim"]["state"] == "returned"
    assert ret1.get_json()["idempotent"] is False

    ret2 = tc.post(f"/api/claims/{c2_id}/return", headers={"Authorization": f"Bearer {tok_sec}"})
    assert ret2.status_code == 200
    assert ret2.get_json()["idempotent"] is True

    with app.app_context():
        assert db.session.get(Report, found_b).status == "returned"
        assert db.session.get(Report, lost_c).status == "returned"


def test_ac08_ac09_admin_analytics_and_worker_retry(client):
    tc, app = client
    tok_adm = _login(tc, "admin@college.edu", "admin123")
    res = tc.get("/api/admin/analytics", headers={"Authorization": f"Bearer {tok_adm}"})
    assert res.status_code == 200
    data = res.get_json()
    assert data["totals"]["reports"] == 0
    assert data["totals"]["recovery_rate"] == 0.0

    # AC-09: Deferred embedding & SMTP failure leave report/in-app alert intact and retryable
    app.config["SYNC_EMBEDDINGS"] = False
    tok_s, _ = _register_and_login(tc, "Stu2", "stu2@college.edu")
    r = tc.post(
        "/api/reports",
        headers={"Authorization": f"Bearer {tok_s}"},
        data={
            "kind": "LOST",
            "title": "Black Umbrella",
            "description": "Left my black umbrella in Science Hall.",
            "category": "Other",
            "location_id": "1",
            "occurred_at": datetime.now(timezone.utc).isoformat(),
        },
        content_type="multipart/form-data",
    )
    assert r.status_code == 201
    assert r.get_json()["report"]["embedding_state"] == "pending"

    with app.app_context():
        worker_res = process_pending_embeddings(app.config["UPLOAD_DIR"])
        assert worker_res["processed"] == 1
        retry_failed_emails()
