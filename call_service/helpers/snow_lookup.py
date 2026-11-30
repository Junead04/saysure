import aiohttp


async def snow_ticket_history(snow_creds: dict, caller_sys_id: str) -> list[dict]:
    """Fetch the last 10 incidents and requests for a known caller sys_id."""
    base_url = snow_creds["instance_url"]
    if snow_creds.get("auth_method") == "basic_auth":
        auth = aiohttp.BasicAuth(snow_creds["username"], snow_creds["password"])
        headers = {"Accept": "application/json"}
    else:
        auth = None
        headers = {"Accept": "application/json", "x-sn-apikey": snow_creds["api_key"]}

    tables = [
        ("incident", f"caller_id={caller_sys_id}"),
        ("sc_request", f"requested_for={caller_sys_id}"),
    ]
    tickets = []
    async with aiohttp.ClientSession() as http:
        for table, query in tables:
            async with http.get(
                f"{base_url}/api/now/table/{table}",
                headers=headers,
                auth=auth,
                params={
                    "sysparm_query": f"{query}^ORDERBYDESCsys_created_on",
                    "sysparm_fields": "number,short_description,state,priority,sys_created_on",
                    "sysparm_display_value": "true",
                    "sysparm_limit": "10",
                },
            ) as resp:
                data = await resp.json()
            for r in data.get("result", []):
                tickets.append({
                    "number": r.get("number", ""),
                    "short_description": r.get("short_description", ""),
                    "state": r.get("state", ""),
                    "priority": r.get("priority", ""),
                    "created_on": r.get("sys_created_on", ""),
                })

    # Sort combined list by created_on descending, return top 10
    tickets.sort(key=lambda t: t["created_on"], reverse=True)
    return tickets[:10]


async def snow_caller_lookup(snow_creds: dict, phone_number: str) -> dict | None:
    """Look up caller in ServiceNow sys_user by phone number.
    Tries both E.164 (+15555555555) and stripped (15555555555) formats.
    """
    base_url = snow_creds["instance_url"]
    clean_phone = phone_number.lstrip("+")
    query = (
        f"mobile_phone={phone_number}^ORphone={phone_number}"
        f"^ORmobile_phone={clean_phone}^ORphone={clean_phone}"
    )
    if snow_creds.get("auth_method") == "basic_auth":
        auth = aiohttp.BasicAuth(snow_creds["username"], snow_creds["password"])
        headers = {"Accept": "application/json"}
    else:
        auth = None
        headers = {"Accept": "application/json", "x-sn-apikey": snow_creds["api_key"]}

    async with aiohttp.ClientSession() as http:
        async with http.get(
            f"{base_url}/api/now/table/sys_user",
            headers=headers,
            auth=auth,
            params={
                "sysparm_query": query,
                "sysparm_fields": "sys_id,name,email,department,title",
                "sysparm_display_value": "true",
                "sysparm_limit": "1",
            },
        ) as resp:
            data = await resp.json()

    results = data.get("result", [])
    if not results:
        return None
    u = results[0]
    return {
        "sys_id": u.get("sys_id", ""),
        "name": u.get("name", ""),
        "email": u.get("email", ""),
        "department": u.get("department", "") if isinstance(u.get("department"), str) else (u.get("department") or {}).get("display_value", ""),
        "title": u.get("title", ""),
    }
