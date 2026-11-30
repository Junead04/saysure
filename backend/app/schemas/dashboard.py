from pydantic import BaseModel

from app.schemas.call_log import CallLogSummary


class CallVolumeDay(BaseModel):
    date: str  # YYYY-MM-DD (UTC)
    count: int


class SentimentBreakdown(BaseModel):
    positive: int = 0
    neutral: int = 0
    negative: int = 0
    unclassified: int = 0


class CsatStats(BaseModel):
    avg_score: float | None = None
    total_rated: int = 0
    distribution: dict[str, int] = {}  # "1" through "10" → count


class DashboardStats(BaseModel):
    total_calls_today: int
    total_calls_this_week: int
    avg_duration_seconds: float
    total_agents: int
    total_numbers: int
    recent_calls: list[CallLogSummary]
    call_volume_last_7_days: list[CallVolumeDay] = []
    sentiment_breakdown: SentimentBreakdown = SentimentBreakdown()
    csat: CsatStats = CsatStats()
