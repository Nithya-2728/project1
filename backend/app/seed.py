import os
from datetime import datetime, timedelta, timezone
from PIL import Image, ImageDraw
from werkzeug.security import generate_password_hash

from .models import Location, Report, User, Verification, db
from .services.ranking import generate_embeddings_for_report, match_report
from .utils import normalize_answer


def _create_sample_image(path: str, bg_color: tuple[int, int, int], accent: tuple[int, int, int]):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img = Image.new("RGB", (320, 240), color=bg_color)
    draw = ImageDraw.Draw(img)
    draw.rounded_rectangle([90, 40, 230, 200], radius=24, fill=accent)
    img.save(path, format="JPEG", quality=88)


def seed_demo_data(upload_dir: str):
    locations_data = [
        ("Central Library", 12.9716, 77.5946),
        ("Engineering Block A", 12.9728, 77.5958),
        ("Student Center", 12.9708, 77.5935),
        ("Science Hall", 12.9735, 77.5939),
        ("Campus Cafeteria", 12.9711, 77.5962),
        ("Sports Complex", 12.9698, 77.5951),
    ]
    locs = {}
    for name, lat, lon in locations_data:
        loc = Location.query.filter_by(name=name).first()
        if not loc:
            loc = Location(name=name, latitude=lat, longitude=lon, active=True)
            db.session.add(loc)
            db.session.flush()
        locs[name] = loc

    users_data = [
        ("Alice Student", "alice@college.edu", "student123", "student"),
        ("Bob Finder", "bob@college.edu", "student123", "student"),
        ("Officer Sam", "security@college.edu", "security123", "security"),
        ("Admin Priya", "admin@college.edu", "admin123", "admin"),
    ]
    users = {}
    for name, email, pw, role in users_data:
        u = User.query.filter_by(email=email).first()
        if not u:
            u = User(
                name=name,
                email=email,
                password_hash=generate_password_hash(pw),
                role=role,
                active=True,
            )
            db.session.add(u)
            db.session.flush()
        users[email] = u

    if Report.query.count() == 0:
        now = datetime.now(timezone.utc)
        bottle_photo = "demo_blue_bottle.jpg"
        _create_sample_image(os.path.join(upload_dir, bottle_photo), (225, 235, 245), (30, 95, 210))

        earbuds_photo = "demo_black_earbuds.jpg"
        _create_sample_image(os.path.join(upload_dir, earbuds_photo), (235, 235, 235), (28, 30, 35))

        lost_flask = Report(
            user_id=users["alice@college.edu"].id,
            kind="LOST",
            title="Blue Insulated Steel Flask",
            description="Lost my blue stainless steel water flask near the Central Library reading room.",
            category="Bottles & Flasks",
            location_id=locs["Central Library"].id,
            occurred_at=now - timedelta(hours=6),
            status="open",
        )
        found_bottle = Report(
            user_id=users["bob@college.edu"].id,
            kind="FOUND",
            title="Blue Water Bottle",
            description="Found a blue insulated bottle on the second floor desk of Central Library.",
            category="Bottles & Flasks",
            location_id=locs["Central Library"].id,
            occurred_at=now - timedelta(hours=4),
            photo_key=bottle_photo,
            status="open",
        )
        found_earbuds = Report(
            user_id=users["bob@college.edu"].id,
            kind="FOUND",
            title="Matte Black Wireless Earbuds Case",
            description="Found a black wireless earbuds charging case outside Engineering Block A.",
            category="Electronics",
            location_id=locs["Engineering Block A"].id,
            occurred_at=now - timedelta(days=1),
            photo_key=earbuds_photo,
            status="open",
        )
        db.session.add_all([lost_flask, found_bottle, found_earbuds])
        db.session.flush()

        db.session.add(
            Verification(
                found_id=found_bottle.id,
                question="What sticker or engraving is on the bottom of the bottle?",
                expected_answer_hash=generate_password_hash(normalize_answer("mountain sticker")),
            )
        )
        db.session.add(
            Verification(
                found_id=found_earbuds.id,
                question="What brand is printed inside the lid?",
                expected_answer_hash=generate_password_hash(normalize_answer("sony")),
            )
        )
        db.session.commit()

        for r in [lost_flask, found_bottle, found_earbuds]:
            if generate_embeddings_for_report(r, upload_dir):
                match_report(r)
    else:
        db.session.commit()
