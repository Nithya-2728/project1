import os
import smtplib
from email.message import EmailMessage
from ..models import Notification, db


def send_match_email(recipient_email: str, notification: Notification) -> bool:
    smtp_host = os.environ.get("SMTP_HOST", "").strip()
    if not smtp_host:
        notification.email_state = "failed"
        db.session.commit()
        return False

    smtp_port = int(os.environ.get("SMTP_PORT", "587"))
    smtp_user = os.environ.get("SMTP_USER", "")
    smtp_pass = os.environ.get("SMTP_PASS", "")
    smtp_from = os.environ.get("SMTP_FROM", "noreply@college.edu")

    msg = EmailMessage()
    msg["Subject"] = "CampusFind: New Match Candidate"
    msg["From"] = smtp_from
    msg["To"] = recipient_email
    msg.set_content(
        f"{notification.message}\n\nSign in to the CampusFind portal to review the candidate match."
    )

    try:
        with smtplib.SMTP(smtp_host, smtp_port, timeout=5) as server:
            if smtp_user and smtp_pass:
                server.starttls()
                server.login(smtp_user, smtp_pass)
            server.send_message(msg)
        notification.email_state = "sent"
        db.session.commit()
        return True
    except Exception:
        notification.email_state = "failed"
        db.session.commit()
        return False
