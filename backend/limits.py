import time
from collections import Counter

from fastapi import Request
from fastapi.responses import JSONResponse

# path: (name, limit per visitor per day, limit for everyone per day)
RULES = {
    "/generate": ("gemini", 30, 300),
    "/expand": ("gemini", 30, 300),
    "/video-script": ("gemini", 30, 300),
    "/translate": ("gemini", 30, 300),
    "/summarize": ("gemini", 30, 300),
    "/speak": ("voice", 200, 2000),
    "/export": ("export", 5, 50),
}
counts: Counter = Counter()
current_day = None


async def limit_requests(request: Request, call_next):
    global current_day
    rule = RULES.get(request.url.path)
    if rule and request.method == "POST":
        today = time.strftime("%Y-%m-%d", time.gmtime())
        if today != current_day:
            counts.clear()
            current_day = today

        name, per_visitor, total = rule
        forwarded = request.headers.get("x-forwarded-for", "")
        visitor = forwarded.split(",")[0].strip() or (request.client.host if request.client else "unknown")
        if counts[name, visitor] >= per_visitor or counts[name, None] >= total:
            return JSONResponse({"detail": "Daily limit reached. Try again tomorrow."}, status_code=429)
        counts[name, visitor] += 1
        counts[name, None] += 1
    return await call_next(request)