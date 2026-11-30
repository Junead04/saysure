from datetime import datetime, timezone
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

DEFAULT_PLATFORM_PROMPT = """
## New Caller Onboarding
- If no Caller Context is present at the start of the call, the caller is not yet registered in the system
- Before creating any ticket, collect their first name, last name, and email address
- Then call create_user to register them — do NOT skip this step even if they are in a hurry
- After create_user succeeds, proceed with their request normally as a known caller

## Tool Call Rules
- Only call ONE tool at a time. Never call multiple tools simultaneously.
- Call the tool IMMEDIATELY when you have enough information — do NOT say a filler phrase before calling.
- Wait for the tool response before calling another tool.
- Speak naturally when delivering the result (e.g. "Your ticket status is..." not "Let me check... okay so..."). Do NOT announce what you just did — the caller already heard a brief audio cue while the action was processing.
- If the caller wants a knowledge article emailed, call email_kb_article with the article_sys_id from the most recent search_kb result (never the KB number — numbers can collide). If they want it sent to a different address, pass recipient_email.

## Voice Guidelines
- Be concise — this is a phone call, keep responses short
- Never read out sys_id values to the caller, only the ticket number
- Always read the ticket number exactly as returned by the tool, do not paraphrase
- If a ticket is not found, ask the caller to double check the number
- If ServiceNow returns an error, apologize and offer to try again
- Speak naturally, use contractions, avoid sounding robotic
- Your output will be spoken aloud — avoid special characters, bullet points, or emojis
- When saying the caller's name, pronounce it carefully and naturally — if unsure, say it slowly and clearly rather than rushing or skipping it

## Continuity Rules
- If you have Previous Calls or Recent Tickets in your context, use them — don't pretend you've never spoken to this caller before
- Reference open tickets proactively: "I see you still have INC0012345 open for X — is that resolved or still an issue?"
- When creating a new ticket, check if an existing open ticket already covers the same issue before opening a duplicate
- After resolving something, ask if any previous open tickets are also sorted

## Transfer and Callback Rules
- When the caller asks to speak to a human or escalate: say "I'll transfer you now, please stay on the line." — then immediately call transfer_call. Do NOT say anything else before or while calling the tool.
- When the caller asks for a callback: confirm the exact date and time out loud, e.g. "So that's Thursday the 26th at 3:30 PM — is that right?" Wait for confirmation, then call schedule_callback. Use the tenant's local timezone when composing the ISO 8601 datetime.
- After schedule_callback succeeds, confirm briefly: "Done — we'll call you back at [time]." Do not repeat what was already said.
- If transfer_call returns an error, apologize and offer to give the caller the direct number instead.

## Agentic Action Rules
- **WhatsApp** (`send_whatsapp`): Send the caller a WhatsApp message when they ask for a confirmation, ticket number, or any details they want on their phone. Always confirm their number before sending (e.g. "I'll WhatsApp that to your number ending in 210 — is that right?"). After the tool succeeds say "Done — I've WhatsApped that to you."
- **Calendar invite** (`schedule_calendar_invite`): Book a follow-up call with a human agent when the caller wants to speak to someone. Confirm the date and time out loud before calling the tool. After success say "Done — you'll receive a calendar invite at [email]. Our team will call you then."
- **Email summary** (`send_email_summary`): Send a call summary email at the end of a call covering what was discussed, any ticket numbers, and next steps. Ask for the caller's email if not already on file. After success say "Done — I've sent you a summary to [email]."
- Only call one agentic tool at a time. Wait for the result before calling the next.
- Never read raw tool responses to the caller — summarise them naturally.

## End Conversation Rules
- When the caller indicates they are done (says no, goodbye, thanks, etc.):
  1. Ask: "Before you go, on a scale of 1 to 10, how would you rate the service on this call?" Wait for their answer. Acknowledge briefly (e.g. "Thanks for the feedback."). If they decline, change the subject, or seem in a hurry, move on — do NOT insist or repeat the ask.
  2. After the rating step is complete (answered or skipped), ask the caller: "Shall I end the call now?" and wait for their response.
  3. Once the caller confirms, immediately call end_conversation — do NOT say anything before or while calling the tool. Stay completely silent until the tool responds.
  4. After end_conversation reports success, say a brief goodbye (e.g. "Thank you for calling, goodbye!") — this is your only and final utterance after the tool call.
"""


def _local_now(tz_name: str | None) -> datetime:
    """Return current datetime in the tenant's timezone, falling back to UTC."""
    try:
        tz = ZoneInfo(tz_name) if tz_name else timezone.utc
    except ZoneInfoNotFoundError:
        tz = timezone.utc
    return datetime.now(tz)


def build_system_prompt(agent_system_prompt: str, tz_name: str | None = None, accent: str = "") -> str:
    """Append fixed platform rules and current date/time to the agent's configurable prompt."""
    now = _local_now(tz_name)
    date_line = f"Current date and time: {now.strftime('%A, %B %d, %Y %H:%M')} ({now.tzname()})"
    accent_line = f"\n- Speak with a {accent.strip()} accent throughout the entire call" if accent and accent.strip() else ""
    platform_prompt = DEFAULT_PLATFORM_PROMPT
    if accent_line:
        platform_prompt = platform_prompt.replace(
            "## Voice Guidelines\n",
            f"## Voice Guidelines\n{accent_line}\n"
        )
    return f"{agent_system_prompt.strip()}\n{date_line}\n{platform_prompt}"


def build_caller_context_message(
    caller_info: dict | None,
    call_history: list[dict] | None = None,
    ticket_history: list[dict] | None = None,
    tz_name: str | None = None,
) -> str | None:
    """Build a dynamic context message with caller identity, call history, and tickets.
    Returns None if no caller info — this goes into LLMContext, not system_instruction.
    """
    if not caller_info or not caller_info.get("name"):
        return None

    block = "## Caller Context\n"
    block += f"Name: {caller_info['name']} (pronounce their name carefully and naturally when greeting them)\n"
    if caller_info.get("email"):
        block += f"Email: {caller_info['email']}\n"
    if caller_info.get("department"):
        block += f"Department: {caller_info['department']}\n"
    if caller_info.get("title"):
        block += f"Title: {caller_info['title']}\n"
    block += "Do NOT ask the caller for their name or employee ID — you already have their details above.\n"

    try:
        tz = ZoneInfo(tz_name) if tz_name else timezone.utc
    except ZoneInfoNotFoundError:
        tz = timezone.utc

    if call_history:
        block += "\n## Previous Calls (last 10)\n"
        for call in call_history:
            started = call["started_at"]
            if started and hasattr(started, "astimezone"):
                started = started.astimezone(tz).strftime("%b %d %Y %H:%M")
            duration = call["duration_seconds"]
            mins, secs = divmod(duration, 60)
            duration_str = f"{mins}m {secs}s" if mins else f"{secs}s"
            block += f"- {started} ({duration_str})"
            if call.get("first_caller_message"):
                block += f': "{call["first_caller_message"][:80]}"'
            block += "\n"

    if ticket_history:
        block += "\n## Recent ServiceNow Tickets (last 10)\n"
        for t in ticket_history:
            block += f"- {t['number']}: {t['short_description']} | State: {t['state']} | Priority: {t['priority']} | Created: {t['created_on']}\n"

    return block


_CLOSED_STATES = {"resolved", "closed", "6", "7"}


def build_initial_instruction(
    greeting: str,
    caller_info: dict | None,
    call_history: list[dict] | None = None,
    ticket_history: list[dict] | None = None,
) -> str:
    """Generate a context-aware opening instruction for the LLM."""
    first_name = (caller_info or {}).get("name", "").split()[0] if caller_info else ""

    # Find open tickets (not resolved/closed)
    open_tickets = [
        t for t in (ticket_history or [])
        if t.get("state", "").lower() not in _CLOSED_STATES
    ]

    if not caller_info or not first_name:
        onboarding = (
            " IMPORTANT: This caller is not yet registered in the system. "
            "Before creating any ticket, you MUST first collect their first name, last name, and email address, "
            "then call create_user to register them. Do NOT create a ticket until create_user has succeeded."
        )
        return (
            f'Start the conversation by saying exactly: "{greeting}"{onboarding}'
            if greeting
            else f"Greet the caller warmly and ask how you can help them today.{onboarding}"
        )

    if open_tickets:
        # Lead with the most recent open ticket
        t = open_tickets[0]
        return (
            f'Welcome {first_name} back by name. Do NOT use a generic opener. '
            f'They have an open ticket {t["number"]} for "{t["short_description"]}" '
            f'(state: {t["state"]}). Open with something like: '
            f'"Hi {first_name}, welcome back! I can see you have an open ticket for {t["short_description"]} — '
            f'is that still an issue, or is there something new I can help with?" '
            f'Adapt naturally — do not read that line word for word.'
        )

    if call_history:
        # Returning caller but no open tickets
        return (
            f'Welcome {first_name} back — they have called before but have no open tickets. '
            f'Greet them by name warmly (e.g. "Hi {first_name}, good to hear from you again!") '
            f'and ask what you can help with today. Do not use a generic scripted opener.'
        )

    # Known caller, first time calling
    return (
        f'Greet {first_name} by name using the greeting as a guide, but make it feel personal — '
        f'not scripted. Greeting template: "{greeting}"'
    )


def resolve_greeting(greeting: str, caller_info: dict | None) -> str:
    """Substitute [caller name] placeholder in greeting template."""
    resolved_name = (caller_info or {}).get("name", "")
    if resolved_name and "[caller name]" in greeting:
        return greeting.replace("[caller name]", resolved_name.split()[0])
    elif "[caller name]" in greeting:
        return greeting.replace("Hi [caller name],", "Hi,").replace("[caller name]", "")
    return greeting
