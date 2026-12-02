from ..models import Notification, Report, db
from .mail import send_match_email
from .ranking import generate_embeddings_for_report, match_report


def process_pending_embeddings(upload_dir: str) -> dict:
    pending = Report.query.filter(Report.embedding_state.in_(["pending", "failed"])).all()
    processed = 0
    failed = 0
    for report in pending:
        ok = generate_embeddings_for_report(report, upload_dir)
        if ok:
            processed += 1
            match_report(report)
        else:
            failed += 1
    return {"processed": processed, "failed": failed}


def retry_failed_emails() -> dict:
    pending = Notification.query.filter(Notification.email_state.in_(["pending", "failed"])).all()
    sent = 0
    failed = 0
    for notif in pending:
        from ..models import User
        user = db.session.get(User, notif.user_id)
        if user and send_match_email(user.email, notif):
            sent += 1
        else:
            failed += 1
    return {"sent": sent, "failed": failed}
