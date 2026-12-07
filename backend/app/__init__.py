import os
from datetime import timedelta
import click
from dotenv import load_dotenv
from flask import Flask, jsonify
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from flask_migrate import Migrate
from werkzeug.security import generate_password_hash

from .models import User, db


def create_app(test_config=None):
    load_dotenv()
    app = Flask(__name__)

    base_dir = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    is_vercel = bool(os.environ.get("VERCEL"))
    default_db_path = "/tmp/campusfind.db" if is_vercel else os.path.join(base_dir, "campusfind.db")
    default_db = f"sqlite:///{default_db_path}"
    raw_db_url = os.environ.get("DATABASE_URL") or os.environ.get("POSTGRES_URL") or default_db
    if raw_db_url.startswith("postgres://"):
        raw_db_url = raw_db_url.replace("postgres://", "postgresql://", 1)
    default_upload_dir = "/tmp/uploads" if is_vercel else os.path.join(base_dir, os.environ.get("UPLOAD_DIR", "uploads"))

    app.config.update(
        SQLALCHEMY_DATABASE_URI=raw_db_url,
        SQLALCHEMY_TRACK_MODIFICATIONS=False,
        JWT_SECRET_KEY=os.environ.get("JWT_SECRET_KEY", "dev-secret-change-in-production"),
        JWT_ACCESS_TOKEN_EXPIRES=timedelta(hours=4),
        MAX_CONTENT_LENGTH=5 * 1024 * 1024,
        UPLOAD_DIR=os.path.abspath(default_upload_dir),
        SYNC_EMBEDDINGS=True,
    )

    if test_config:
        app.config.update(test_config)

    os.makedirs(app.config["UPLOAD_DIR"], exist_ok=True)

    db.init_app(app)
    JWTManager(app)
    Migrate(app, db)

    cors_origins = os.environ.get("CORS_ORIGINS", "http://localhost:5173").split(",")
    CORS(app, origins=[o.strip() for o in cors_origins if o.strip()])

    from .admin import admin_bp
    from .auth import auth_bp
    from .claims import claims_bp
    from .locations import locations_bp
    from .matches import matches_bp
    from .notifications import notifications_bp
    from .reports import reports_bp

    app.register_blueprint(auth_bp)
    app.register_blueprint(reports_bp)
    app.register_blueprint(matches_bp)
    app.register_blueprint(notifications_bp)
    app.register_blueprint(claims_bp)
    app.register_blueprint(locations_bp)
    app.register_blueprint(admin_bp)

    @app.get("/api/health")
    def health():
        return {"status": "ok"}

    @app.errorhandler(413)
    def payload_too_large(_err):
        return jsonify({"error": "File exceeds 5MB maximum upload size"}), 413

    with app.app_context():
        db.create_all()
        if not app.config.get("TESTING") and User.query.count() == 0:
            from .seed import seed_demo_data
            seed_demo_data(app.config["UPLOAD_DIR"])

    @app.cli.command("seed-db")
    def seed_db_command():
        from .seed import seed_demo_data
        seed_demo_data(app.config["UPLOAD_DIR"])
        click.echo("Seeded CampusFind demo data.")

    @app.cli.command("create-staff")
    @click.option("--name", required=True)
    @click.option("--email", required=True)
    @click.option("--password", required=True)
    @click.option("--role", type=click.Choice(["security", "admin"]), required=True)
    def create_staff_command(name, email, password, role):
        email_norm = email.strip().lower()
        if User.query.filter_by(email=email_norm).first():
            click.echo("User with that email already exists.", err=True)
            raise SystemExit(1)
        user = User(
            name=name.strip(),
            email=email_norm,
            password_hash=generate_password_hash(password),
            role=role,
            active=True,
        )
        db.session.add(user)
        db.session.commit()
        click.echo(f"Created {role} user: {email_norm}")

    return app
