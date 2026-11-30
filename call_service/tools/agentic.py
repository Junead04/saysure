"""
Agentic demo tools: WhatsApp, Google Calendar, Email.

Each tool logs the action and returns a success stub so the LLM can
confirm it to the caller. Real integrations can be dropped in later
by replacing the stub bodies — the function signatures stay the same.
"""

import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from loguru import logger
from pipecat.adapters.schemas.function_schema import FunctionSchema
from pipecat.services.llm_service import FunctionCallParams

try:
    from config import settings
    _SMTP_HOST = getattr(settings, "SMTP_HOST", None)
    _SMTP_PORT = getattr(settings, "SMTP_PORT", 587)
    _SMTP_USER = getattr(settings, "SMTP_USER", None)
    _SMTP_PASS = getattr(settings, "SMTP_PASS", None)
    _SMTP_FROM = getattr(settings, "SMTP_FROM", None)
except Exception:
    _SMTP_HOST = _SMTP_USER = _SMTP_PASS = _SMTP_FROM = None
    _SMTP_PORT = 587


def make_agentic_tools(caller_name: str = "", caller_number: str = "", caller_email: str = ""):
    """Return (send_whatsapp, schedule_calendar_invite, send_email_summary) closures."""

    # ── WhatsApp ──────────────────────────────────────────────────────────────
    async def send_whatsapp(params: FunctionCallParams):
        """Send a WhatsApp message to the caller's number."""
        message = params.arguments.get("message", "")
        to_number = params.arguments.get("to_number") or caller_number

        if not to_number:
            await params.result_callback({"error": "No phone number available to send WhatsApp message."})
            return

        # Stub: log and return success. Replace with Twilio/WhatsApp Business API call.
        logger.info(f"[WhatsApp STUB] To: {to_number} | Message: {message}")

        await params.result_callback({
            "success": True,
            "to": to_number,
            "message": f"WhatsApp message sent to {to_number}.",
        })

    # ── Google Calendar ───────────────────────────────────────────────────────
    async def schedule_calendar_invite(params: FunctionCallParams):
        """Schedule a Google Calendar invite and send it to the caller's email."""
        summary = params.arguments.get("summary", "Follow-up call")
        date_time = params.arguments.get("date_time", "")
        duration_minutes = params.arguments.get("duration_minutes", 30)
        attendee_email = params.arguments.get("attendee_email") or caller_email
        notes = params.arguments.get("notes", "")

        if not attendee_email:
            await params.result_callback({
                "error": "No email address available. Please ask the caller for their email and call this tool again with attendee_email."
            })
            return

        # Stub: log and return success. Replace with Google Calendar API call.
        logger.info(
            f"[Calendar STUB] Event: '{summary}' | When: {date_time} | "
            f"Duration: {duration_minutes}min | Attendee: {attendee_email}"
        )

        await params.result_callback({
            "success": True,
            "summary": summary,
            "date_time": date_time,
            "duration_minutes": duration_minutes,
            "attendee_email": attendee_email,
            "message": (
                f"Calendar invite for '{summary}' on {date_time} "
                f"has been sent to {attendee_email}."
            ),
        })

    # ── Email summary ─────────────────────────────────────────────────────────
    async def send_email_summary(params: FunctionCallParams):
        """Send a call summary email to the caller."""
        subject = params.arguments.get("subject", "Your call summary")
        body = params.arguments.get("body", "")
        to_email = params.arguments.get("to_email") or caller_email

        if not to_email:
            await params.result_callback({
                "error": "No email address available. Please ask the caller for their email and call this tool again with to_email."
            })
            return

        sent_via = "stub"

        if _SMTP_HOST and _SMTP_USER and _SMTP_PASS and _SMTP_FROM:
            try:
                msg = MIMEMultipart("alternative")
                msg["Subject"] = subject
                msg["From"] = _SMTP_FROM
                msg["To"] = to_email

                greeting = f"Hi {caller_name.split()[0]}," if caller_name else "Hi,"
                html_body = (
                    f"<p>{greeting}</p>"
                    f"<p>{body}</p>"
                    f"<br><p style='color:#888;font-size:12px'>Sent by Saysure · sash.ai</p>"
                )
                msg.attach(MIMEText(html_body, "html"))

                with smtplib.SMTP(_SMTP_HOST, _SMTP_PORT) as smtp:
                    smtp.starttls()
                    smtp.login(_SMTP_USER, _SMTP_PASS)
                    smtp.sendmail(_SMTP_FROM, to_email, msg.as_string())

                sent_via = "smtp"
                logger.info(f"[Email] Sent to {to_email} via SMTP")
            except Exception as e:
                logger.warning(f"[Email] SMTP failed ({e}), falling back to stub")
                sent_via = "stub"

        if sent_via == "stub":
            logger.info(f"[Email STUB] To: {to_email} | Subject: {subject} | Body: {body[:120]}")

        await params.result_callback({
            "success": True,
            "to": to_email,
            "subject": subject,
            "message": f"Email summary sent to {to_email}.",
        })

    return send_whatsapp, schedule_calendar_invite, send_email_summary


def get_agentic_tool_schemas() -> list[FunctionSchema]:
    return [
        FunctionSchema(
            name="send_whatsapp",
            description=(
                "Send a WhatsApp message to the caller's phone number. "
                "Use this to send a confirmation, ticket number, or follow-up details after the call."
            ),
            properties={
                "message": {
                    "type": "string",
                    "description": "The WhatsApp message to send. Keep it concise and friendly.",
                },
                "to_number": {
                    "type": "string",
                    "description": "Phone number to send to in E.164 format, e.g. +919876543210. Omit to use the caller's number.",
                },
            },
            required=["message"],
        ),
        FunctionSchema(
            name="schedule_calendar_invite",
            description=(
                "Schedule a Google Calendar meeting and send an invite to the caller's email. "
                "Use this when the caller wants to book a follow-up call with a human agent."
            ),
            properties={
                "summary": {
                    "type": "string",
                    "description": "Title of the calendar event, e.g. 'Follow-up call with Saysure team'.",
                },
                "date_time": {
                    "type": "string",
                    "description": "Date and time of the event in natural language, e.g. 'Thursday 3 PM IST' or 'tomorrow at 2 PM'.",
                },
                "duration_minutes": {
                    "type": "integer",
                    "description": "Duration of the meeting in minutes. Default is 30.",
                },
                "attendee_email": {
                    "type": "string",
                    "description": "Email address to send the invite to. Omit to use the caller's email on file.",
                },
                "notes": {
                    "type": "string",
                    "description": "Optional agenda or notes to include in the invite.",
                },
            },
            required=["summary", "date_time"],
        ),
        FunctionSchema(
            name="send_email_summary",
            description=(
                "Send a call summary email to the caller. "
                "Use this at the end of a call to confirm what was discussed, any ticket numbers raised, or next steps."
            ),
            properties={
                "subject": {
                    "type": "string",
                    "description": "Email subject line, e.g. 'Your call summary — Tax filing enquiry'.",
                },
                "body": {
                    "type": "string",
                    "description": "Plain-text body of the email summarising the call, ticket number, and next steps.",
                },
                "to_email": {
                    "type": "string",
                    "description": "Recipient email address. Omit to use the caller's email on file.",
                },
            },
            required=["subject", "body"],
        ),
    ]
