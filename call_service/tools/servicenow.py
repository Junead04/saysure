import re

import aiohttp
from loguru import logger

from pipecat.adapters.schemas.function_schema import FunctionSchema
from pipecat.services.llm_service import FunctionCallParams


def resolve_table_and_owner_field(value: str) -> tuple[str, str]:
    """Derive ServiceNow table and caller ownership field from ticket number prefix or table name."""
    if value.startswith("INC") or value == "incident":
        return "incident", "caller_id"
    if value.startswith("REQ") or value == "sc_request":
        return "sc_request", "requested_for"
    return "task", ""


def make_snow_tools(snow_creds: dict | None, caller_sys_id: str | None = None, caller_name: str = "", caller_number: str = "", caller_email: str = ""):
    """Create ServiceNow tool functions bound to tenant-specific credentials.
    Returns (create_user, create_ticket, get_ticket_status, update_ticket, search_kb, email_kb_article) closures.
    """
    auth_method = snow_creds.get("auth_method", "api_key") if snow_creds else None

    if snow_creds:
        base_url = snow_creds["instance_url"]

        if auth_method == "basic_auth":
            auth = aiohttp.BasicAuth(snow_creds["username"], snow_creds["password"])
            headers = {
                "Accept": "application/json",
                "Content-Type": "application/json",
            }
        else:
            auth = None
            headers = {
                "Accept": "application/json",
                "Content-Type": "application/json",
                "x-sn-apikey": snow_creds["api_key"],
            }
    else:
        base_url = None
        headers = None
        auth = None

    async def create_user(params: FunctionCallParams):
        if not snow_creds:
            await params.result_callback({"error": "ServiceNow not configured for this tenant"})
            return
        payload = {
            "first_name": params.arguments["first_name"],
            "last_name": params.arguments["last_name"],
            "email": params.arguments["email"],
            "user_name": params.arguments["email"].split("@")[0],
            "mobile_phone": caller_number,
        }
        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{base_url}/api/now/table/sys_user",
                headers=headers,
                json=payload,
                auth=auth,
            ) as resp:
                data = await resp.json()
        result = data.get("result", {})
        sys_id = result.get("sys_id", "")
        await params.result_callback({
            "sys_id": sys_id,
            "user_id": result.get("user_name", ""),
            "name": f"{params.arguments['first_name']} {params.arguments['last_name']}",
        })

    async def create_ticket(params: FunctionCallParams):
        if not snow_creds:
            await params.result_callback({"error": "ServiceNow not configured for this tenant"})
            return

        table = params.arguments.get("table", "incident")

        payload = {
            "short_description": params.arguments["short_description"],
            "description": params.arguments.get("description", ""),
            "contact_type": "phone",
        }
        if caller_sys_id:
            _, owner_field = resolve_table_and_owner_field(table)
            if owner_field:
                payload[owner_field] = caller_sys_id

        async with aiohttp.ClientSession() as session:
            async with session.post(
                f"{base_url}/api/now/table/{table}",
                headers=headers,
                json=payload,
                auth=auth,
            ) as resp:
                data = await resp.json()

        result = data.get("result", {})
        await params.result_callback({
            "ticket_number": result.get("number", "unknown"),
            "state": "New",
            "sys_id": result.get("sys_id", ""),
        })

    async def get_ticket_status(params: FunctionCallParams):
        if not snow_creds:
            await params.result_callback({"error": "ServiceNow not configured for this tenant"})
            return

        number = params.arguments["ticket_number"].upper()
        table, owner_field = resolve_table_and_owner_field(number)
        query = f"number={number}^{owner_field}={caller_sys_id}" if (caller_sys_id and owner_field) else f"number={number}"

        async with aiohttp.ClientSession() as session:
            async with session.get(
                f"{base_url}/api/now/table/{table}",
                headers=headers,
                params={
                    "sysparm_query": query,
                    "sysparm_fields": "number,short_description,state,priority",
                    "sysparm_display_value": "true",
                    "sysparm_limit": "1",
                },
                auth=auth,
            ) as t_resp:
                ticket_data = await t_resp.json()

        results = ticket_data.get("result", [])
        if not results:
            await params.result_callback({"error": "Ticket not found or not accessible"})
            return

        ticket = results[0]
        await params.result_callback({
            "ticket_number": ticket.get("number"),
            "short_description": ticket.get("short_description"),
            "state": ticket.get("state", "Unknown"),
            "priority": ticket.get("priority", "Unknown"),
        })

    async def update_ticket(params: FunctionCallParams):
        if not snow_creds:
            await params.result_callback({"error": "ServiceNow not configured for this tenant"})
            return

        number = params.arguments["ticket_number"].upper()
        notes = params.arguments["notes"]
        table, owner_field = resolve_table_and_owner_field(number)
        query = f"number={number}^{owner_field}={caller_sys_id}" if (caller_sys_id and owner_field) else f"number={number}"

        async with aiohttp.ClientSession() as session:
            async with session.get(
                f"{base_url}/api/now/table/{table}",
                headers=headers,
                params={
                    "sysparm_query": query,
                    "sysparm_fields": "sys_id",
                    "sysparm_limit": "1",
                },
                auth=auth,
            ) as resp:
                data = await resp.json()

            results = data.get("result", [])
            if not results:
                await params.result_callback({"error": "Ticket not found or not accessible"})
                return

            sys_id = results[0]["sys_id"]

            stamped_notes = f"[{caller_name}]: {notes}" if caller_name else notes
            async with session.patch(
                f"{base_url}/api/now/table/{table}/{sys_id}",
                headers=headers,
                json={"work_notes": stamped_notes},
                auth=auth,
            ) as resp:
                await resp.json()

        await params.result_callback({
            "success": True,
            "ticket_number": number,
            "message": "Notes added successfully",
        })

    def _strip_html(html: str) -> str:
        return re.sub(r"<[^>]+>", " ", html or "").strip()

    async def search_kb(params: FunctionCallParams):
        """Search ServiceNow knowledge base for published articles, relevance-ranked.

        Primary: /api/sn_km_api/knowledge/articles (Zing text search with scoring).
        Fallback: IR_AND_OR_QUERY on kb_knowledge table (same engine, less structured).
        """
        if not snow_creds:
            await params.result_callback({"found": False, "answer": "ServiceNow not configured for this tenant."})
            return

        query = params.arguments.get("query", "").strip()
        if not query:
            await params.result_callback({"found": False, "answer": "No search query provided."})
            return

        # GET requests — strip Content-Type from the shared headers
        kb_headers = {k: v for k, v in headers.items() if k != "Content-Type"}

        articles: list[dict] = []
        try:
            async with aiohttp.ClientSession() as http:
                async with http.get(
                    f"{base_url}/api/sn_km_api/knowledge/articles",
                    headers=kb_headers,
                    auth=auth,
                    params={"query": query, "limit": "5"},
                ) as resp:
                    if resp.status == 200:
                        data = await resp.json()
                        for a in data.get("result", {}).get("articles", []):
                            raw_id = a.get("id", "")
                            sys_id = raw_id.split(":", 1)[-1] if raw_id else ""
                            articles.append({
                                "number": a.get("number", ""),
                                "title": a.get("title", ""),
                                "snippet": _strip_html(a.get("snippet", "")),
                                "sys_id": sys_id,
                            })
                    else:
                        logger.info(f"sn_km_api returned {resp.status}; falling back to IR_AND_OR_QUERY")

                if not articles:
                    fallback_query = (
                        f"IR_AND_OR_QUERY={query}"
                        "^workflow_state=published"
                        "^sys_class_name!=kb_knowledge_block"
                    )
                    async with http.get(
                        f"{base_url}/api/now/table/kb_knowledge",
                        headers=kb_headers,
                        auth=auth,
                        params={
                            "sysparm_query": fallback_query,
                            "sysparm_fields": "sys_id,number,short_description,text",
                            "sysparm_display_value": "true",
                            "sysparm_limit": "5",
                        },
                    ) as resp:
                        data = await resp.json()
                    for r in data.get("result", []):
                        body = _strip_html(r.get("text", ""))
                        articles.append({
                            "number": r.get("number", ""),
                            "title": r.get("short_description", "").strip(),
                            "snippet": body[:400],
                            "sys_id": r.get("sys_id", ""),
                        })
        except Exception as e:
            logger.warning(f"KB search failed: {e}")
            await params.result_callback({"found": False, "answer": "Knowledge base search failed."})
            return

        seen: set[str] = set()
        unique = []
        for a in articles:
            n = a["number"]
            if n and n not in seen:
                seen.add(n)
                unique.append(a)

        if not unique:
            await params.result_callback({"found": False, "answer": "No knowledge articles found for that topic."})
            return

        await params.result_callback({"found": True, "articles": unique})

    async def email_kb_article(params: FunctionCallParams):
        """Email a KB article to the caller via ServiceNow's outbound sys_email queue."""
        if not snow_creds:
            await params.result_callback({"error": "ServiceNow not configured for this tenant."})
            return

        article_sys_id = (params.arguments.get("article_sys_id") or "").strip()
        recipient = (params.arguments.get("recipient_email") or "").strip() or caller_email
        if not recipient:
            await params.result_callback({
                "error": "No email on file for the caller. Please ask the caller for their email address and call this tool again with recipient_email."
            })
            return
        if not article_sys_id:
            await params.result_callback({"error": "article_sys_id is required (the sys_id value from a prior search_kb result)."})
            return

        kb_headers = {k: v for k, v in headers.items() if k != "Content-Type"}

        async with aiohttp.ClientSession() as http:
            async with http.get(
                f"{base_url}/api/now/table/kb_knowledge/{article_sys_id}",
                headers=kb_headers,
                auth=auth,
                params={
                    "sysparm_fields": "sys_id,number,short_description,text,workflow_state",
                    "sysparm_display_value": "true",
                },
            ) as resp:
                if resp.status == 404:
                    await params.result_callback({"error": "Article not found."})
                    return
                data = await resp.json()

            article = data.get("result") or {}
            if not article:
                await params.result_callback({"error": "Article not found."})
                return
            if (article.get("workflow_state") or "").lower() != "published":
                await params.result_callback({"error": "Article is not published and cannot be emailed."})
                return

            article_number = article.get("number", "")
            title = article.get("short_description", "").strip() or article_number or "Knowledge Article"
            body_html = article.get("text", "") or ""
            link = f"{base_url}/kb_view.do?sys_kb_id={article_sys_id}"

            greeting_name = caller_name.split()[0] if caller_name else "there"
            email_body = (
                f"<p>Hi {greeting_name},</p>"
                f"<p>Here is the knowledge article you requested during your call:</p>"
                f"<h3>{title} ({article_number})</h3>"
                f"{body_html}"
            )
            if link:
                email_body += f'<p><a href="{link}">View this article in ServiceNow</a></p>'

            payload = {
                "type": "send-ready",
                "recipients": recipient,
                "subject": f"Knowledge Article: {title} ({article_number})",
                "body": email_body,
                "mailbox": "outbox",
                "content_type": "text/html",
            }
            async with http.post(
                f"{base_url}/api/now/table/sys_email",
                headers=headers,
                auth=auth,
                json=payload,
            ) as resp:
                if resp.status not in (200, 201):
                    err_text = await resp.text()
                    logger.warning(f"sys_email POST failed ({resp.status}): {err_text[:300]}")
                    await params.result_callback({"error": "Failed to queue email. Please try again."})
                    return
                await resp.json()

        await params.result_callback({
            "success": True,
            "message": f"Article {article_number or ''} has been emailed to {recipient}.".strip(),
        })

    return create_user, create_ticket, get_ticket_status, update_ticket, search_kb, email_kb_article


def get_tool_schemas(has_snow_creds: bool, caller_known: bool = True) -> list[FunctionSchema]:
    """Return the list of FunctionSchema definitions for all registered tools."""
    schemas = [
        FunctionSchema(
            name="create_ticket",
            description="Create a new ticket or request in the system",
            properties={
                "short_description": {
                    "type": "string",
                    "description": "Brief one-line summary of the issue or request",
                },
                "description": {
                    "type": "string",
                    "description": "Detailed description of the issue or request",
                },
                "table": {
                    "type": "string",
                    "description": "The ServiceNow table to create the ticket in, e.g. incident",
                },
            },
            required=["short_description", "table"],
        ),
        FunctionSchema(
            name="get_ticket_status",
            description="Get the status of an existing ticket by its number",
            properties={
                "ticket_number": {
                    "type": "string",
                    "description": "The ticket number, e.g. INC0012345",
                },
            },
            required=["ticket_number"],
        ),
        FunctionSchema(
            name="update_ticket",
            description="Add notes or an update to an existing ticket",
            properties={
                "ticket_number": {
                    "type": "string",
                    "description": "The ticket number, e.g. INC0012345",
                },
                "notes": {
                    "type": "string",
                    "description": "The notes or update to add to the ticket",
                },
            },
            required=["ticket_number", "notes"],
        ),
    ]
    if has_snow_creds and not caller_known:
        schemas.append(FunctionSchema(
            name="create_user",
            description="Create a new user in ServiceNow when the caller is not found in the system",
            properties={
                "first_name": {"type": "string", "description": "Caller's first name"},
                "last_name": {"type": "string", "description": "Caller's last name"},
                "email": {"type": "string", "description": "Caller's email address"},
            },
            required=["first_name", "last_name", "email"],
        ))
    if has_snow_creds:
        schemas.append(FunctionSchema(
            name="search_kb",
            description=(
                "Search ServiceNow knowledge base for how-to guides and troubleshooting articles. "
                "Use this BEFORE creating a ticket when the caller asks 'how do I...' questions."
            ),
            properties={
                "query": {
                    "type": "string",
                    "description": "Keywords or phrase to search for, e.g. 'reset VPN' or 'shared drive access'",
                },
            },
            required=["query"],
        ))
        schemas.append(FunctionSchema(
            name="email_kb_article",
            description=(
                "Email a knowledge article to the caller. Call this only after search_kb has returned results "
                "and the caller has asked to receive an article by email. Uses the caller's email on file by default."
            ),
            properties={
                "article_sys_id": {
                    "type": "string",
                    "description": "The sys_id of the article to send, taken from a prior search_kb result. Use sys_id (not the KB number) to ensure the exact article is sent.",
                },
                "recipient_email": {
                    "type": "string",
                    "description": "Optional override for the recipient email. Omit to use the caller's email on file.",
                },
            },
            required=["article_sys_id"],
        ))
    return schemas
