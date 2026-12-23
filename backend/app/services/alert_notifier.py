"""Sends warning/critical alerts to Telegram once when they start and once when they clear."""

import asyncio
import html
import threading
from datetime import datetime, timezone

from backend.app.utils.logging import get_logger

CHECK_EVERY_SECONDS = 60
logger = get_logger(__name__)


def alert_key(alert: dict) -> tuple[str, str]:
    # Title + plant, not id: some ids carry the reading id and change with every reading.
    return alert["title"], alert.get("plantId", "")


def diff_alerts(active: dict[tuple[str, str], dict], alerts: list[dict]) -> tuple[list[dict], list[dict]]:
    """Return (new alerts, cleared alerts) and update `active` in place."""
    current = {alert_key(a): a for a in alerts if a["severity"] in ("warning", "critical")}
    new = [a for k, a in current.items() if k not in active]
    cleared = [a for k, a in active.items() if k not in current]
    active.clear()
    active.update(current)
    return new, cleared


def format_message(alert: dict, cleared: bool) -> str:
    head = "✅ <b>Resolved</b>" if cleared else ("🔴" if alert["severity"] == "critical" else "⚠️") + f" <b>{html.escape(alert['title'])}</b>"
    plant = html.escape(alert.get("plantId", ""))
    body = f"{html.escape(alert['title'])}" if cleared else html.escape(alert["detail"])
    return f"{head}\n{plant}: {body}" if plant else f"{head}\n{body}"


def start_alert_notifier(collect_alerts, telegram) -> threading.Thread:
    """collect_alerts(now) -> list of alert dicts, as served by /api/alerts.
    shortcut: one thread per process, so run one gunicorn worker or each worker sends its own copy."""
    active: dict[tuple[str, str], dict] = {}
    stop = threading.Event()

    def run():
        while not stop.wait(CHECK_EVERY_SECONDS):
            try:
                new, cleared = diff_alerts(active, collect_alerts(datetime.now(timezone.utc)))
                for alert, was_cleared in [(a, False) for a in new] + [(a, True) for a in cleared]:
                    asyncio.run(telegram.send_alert(format_message(alert, was_cleared)))
            except Exception as error:  # keep the loop alive through storage or network hiccups
                logger.error("Alert check failed: %s", type(error).__name__)

    thread = threading.Thread(target=run, name="telegram-alerts", daemon=True)
    thread.stop = stop  # type: ignore[attr-defined]
    thread.start()
    return thread
