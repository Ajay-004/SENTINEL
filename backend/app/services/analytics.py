import re
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from typing import Optional

TARGETS = {
    "answerAccuracy": 88.5,
    "ndcgAt5": 92.0,
    "extractionAccuracy": 95.0,
}


def _now() -> datetime:
    return datetime.now(timezone.utc)


def _as_dt(value) -> Optional[datetime]:
    if isinstance(value, datetime):
        if value.tzinfo is None:
            return value.replace(tzinfo=timezone.utc)
        return value
    return None


def _normalize(question: str) -> str:
    text = (question or "").lower().strip()
    text = re.sub(r"[^a-z0-9 ]+", " ", text)
    return re.sub(r"\s+", " ", text).strip()


def _stream(db, name: str):
    try:
        return [snap.to_dict() or {} for snap in db.collection(name).stream()]
    except Exception:
        return []


def _events(db, days: int = 30) -> list[dict]:
    cutoff = _now() - timedelta(days=days)
    results: list[dict] = []
    try:
        for snap in db.collection("query_events").where("createdAt", ">=", cutoff).stream():
            data = snap.to_dict() or {}
            if _as_dt(data.get("createdAt")):
                results.append(data)
    except Exception:
        for data in _stream(db, "query_events"):
            created = _as_dt(data.get("createdAt"))
            if created and created >= cutoff:
                results.append(data)
    return results


def overview(db) -> dict:
    users = _stream(db, "users")
    documents = _stream(db, "documents")
    events = _events(db, 3650)
    total_questions = len(events)
    answered = sum(1 for event in events if event.get("answered"))
    unanswered = total_questions - answered
    indexed = sum(1 for document in documents if document.get("status") == "indexed")
    pending = sum(1 for document in documents if document.get("status") in {"processing", "queued", "uploading"})
    failed = sum(1 for document in documents if document.get("status") == "failed")
    return {
        "totalEmployees": len([user for user in users if user.get("role") != "admin"]),
        "totalAdmins": len([user for user in users if user.get("role") == "admin"]),
        "totalDocuments": len(documents),
        "processedDocuments": indexed,
        "pendingDocuments": pending,
        "failedDocuments": failed,
        "totalQuestions": total_questions,
        "answeredQuestions": answered,
        "unansweredQuestions": unanswered,
        "answerRate": round((answered / total_questions) * 100, 2) if total_questions else 0.0,
        "vectorChunks": sum(int(document.get("chunkCount") or 0) for document in documents),
    }


def dashboard(db) -> dict:
    now = _now()
    events = _events(db, 220)
    recent = [event for event in events if (_as_dt(event.get("createdAt")) or now) >= now - timedelta(days=30)]
    documents = _stream(db, "documents")

    daily_map: dict[str, dict] = {}
    for offset in range(13, -1, -1):
        key = (now - timedelta(days=offset)).date().isoformat()
        daily_map[key] = {"date": key, "total": 0, "answered": 0, "unanswered": 0}

    weekly_map: dict[str, dict] = {}
    for offset in range(7, -1, -1):
        day = (now - timedelta(weeks=offset)).date()
        start = day - timedelta(days=day.weekday())
        key = start.isoformat()
        weekly_map[key] = {"week": key, "total": 0, "answered": 0}

    monthly_map: dict[str, dict] = {}
    for offset in range(5, -1, -1):
        year = now.year
        month = now.month - offset
        while month <= 0:
            month += 12
            year -= 1
        key = f"{year:04d}-{month:02d}"
        monthly_map[key] = {"month": key, "total": 0, "answered": 0, "unanswered": 0}

    question_counter: Counter[str] = Counter()
    question_sample: dict[str, str] = {}
    doc_counter: Counter[str] = Counter()
    category_counter: Counter[str] = Counter()
    missing_counter: Counter[str] = Counter()
    missing_sample: dict[str, dict] = {}

    for event in recent:
        created = _as_dt(event.get("createdAt"))
        if not created:
            continue
        key = created.date().isoformat()
        if key in daily_map:
            daily_map[key]["total"] += 1
            if event.get("answered"):
                daily_map[key]["answered"] += 1
            else:
                daily_map[key]["unanswered"] += 1
        week_start = (created.date() - timedelta(days=created.date().weekday())).isoformat()
        if week_start in weekly_map:
            weekly_map[week_start]["total"] += 1
            if event.get("answered"):
                weekly_map[week_start]["answered"] += 1

        question = str(event.get("question") or "").strip()
        normalized = _normalize(question)
        if normalized:
            question_counter[normalized] += 1
            question_sample.setdefault(normalized, question)
            if not event.get("answered"):
                missing_counter[normalized] += 1
                missing_sample.setdefault(
                    normalized,
                    {
                        "question": question,
                        "department": event.get("department"),
                        "lastAsked": created.isoformat(),
                        "count": 0,
                    },
                )
        for source in event.get("sources") or []:
            name = source.get("documentName") or source.get("documentId")
            if name:
                doc_counter[name] += 1
            category = source.get("category") or "General"
            category_counter[category] += 1

    for event in events:
        created = _as_dt(event.get("createdAt"))
        if not created:
            continue
        month_key = f"{created.year:04d}-{created.month:02d}"
        if month_key in monthly_map:
            monthly_map[month_key]["total"] += 1
            if event.get("answered"):
                monthly_map[month_key]["answered"] += 1
            else:
                monthly_map[month_key]["unanswered"] += 1

    for normalized, count in missing_counter.items():
        if normalized in missing_sample:
            missing_sample[normalized]["count"] = count

    upload_daily: dict[str, int] = {}
    for offset in range(13, -1, -1):
        key = (now - timedelta(days=offset)).date().isoformat()
        upload_daily[key] = 0
    category_docs: Counter[str] = Counter()
    status_docs: Counter[str] = Counter()
    for document in documents:
        created = _as_dt(document.get("createdAt"))
        if created:
            key = created.date().isoformat()
            if key in upload_daily:
                upload_daily[key] += 1
        category_docs[document.get("category") or "General"] += 1
        status_docs[document.get("status") or "queued"] += 1

    response_times = [int(event.get("responseTimeMs") or 0) for event in recent]
    answered_events = [event for event in recent if event.get("answered")]
    scores = [float(event.get("topScore") or 0) for event in recent if event.get("topScore")]

    return {
        "generatedAt": now.isoformat(),
        "windowDays": 30,
        "totals": {
            "queries": len(recent),
            "answered": len(answered_events),
            "unanswered": len(recent) - len(answered_events),
            "answerRate": round((len(answered_events) / len(recent)) * 100, 2) if recent else 0.0,
            "avgResponseMs": round(sum(response_times) / len(response_times), 1) if response_times else 0.0,
            "avgTopScore": round(sum(scores) / len(scores), 4) if scores else 0.0,
        },
        "daily": list(daily_map.values()),
        "weekly": list(weekly_map.values()),
        "monthly": [
            {
                **item,
                "answerRate": round((item["answered"] / item["total"]) * 100, 2) if item["total"] else 0.0,
            }
            for item in monthly_map.values()
        ],
        "topQuestions": [
            {"question": question_sample.get(key, key), "count": count}
            for key, count in question_counter.most_common(8)
        ],
        "mostSearchedDocuments": [
            {"document": name, "count": count} for name, count in doc_counter.most_common(8)
        ],
        "mostSearchedCategories": [
            {"category": name, "count": count} for name, count in category_counter.most_common(8)
        ],
        "missingKnowledge": sorted(
            missing_sample.values(), key=lambda item: item.get("count", 0), reverse=True
        )[:8],
        "uploads": {
            "daily": [{"date": key, "count": value} for key, value in upload_daily.items()],
            "byCategory": [{"category": key, "count": value} for key, value in category_docs.most_common()],
            "byStatus": [{"status": key, "count": value} for key, value in status_docs.most_common()],
        },
    }


def performance(db) -> dict:
    events = _events(db, 30)
    answered = [event for event in events if event.get("answered")]
    response_times = [int(event.get("responseTimeMs") or 0) for event in events]
    top_scores = [float(event.get("topScore") or 0) for event in events if event.get("topScore")]
    citation_events = [event for event in answered if int(event.get("sourceCount") or 0) > 0]
    source_counts = [int(event.get("sourceCount") or 0) for event in answered]

    evaluation = None
    try:
        snap = db.collection("evaluations").document("latest").get()
        if snap.exists:
            raw = snap.to_dict() or {}
            evaluation = {}
            for key, value in raw.items():
                evaluation[key] = value.isoformat() if isinstance(value, datetime) else value
    except Exception:
        evaluation = None

    return {
        "measured": {
            "windowDays": 30,
            "queries": len(events),
            "answerRate": round((len(answered) / len(events)) * 100, 2) if events else 0.0,
            "avgResponseMs": round(sum(response_times) / len(response_times), 1) if response_times else 0.0,
            "avgRetrievalScore": round(sum(top_scores) / len(top_scores), 4) if top_scores else 0.0,
            "citationCoverage": round((len(citation_events) / len(answered)) * 100, 2) if answered else 0.0,
            "avgSourcesPerAnswer": round(sum(source_counts) / len(source_counts), 2) if source_counts else 0.0,
        },
        "evaluation": evaluation,
        "targets": {
            **TARGETS,
            "note": "Research targets only. Values above are measured from actual usage and stored evaluations.",
        },
    }
