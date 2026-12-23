"""Request validation logic for Vikāsa sensor data API."""

from typing import Optional, Dict, Any
from datetime import datetime, timezone, timedelta

from backend.app.schemas.sensor import SensorReadingCreate
from backend.app.utils.errors import ValidationError
from backend.app.config import config


def _as_utc(value: datetime) -> datetime:
    """Treat timestamps without an offset as UTC so comparisons never mix naive and aware."""
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value


def validate_sensor_reading(data: Dict[str, Any]) -> SensorReadingCreate:
    """Validate and parse sensor reading request data.
    
    Args:
        data: Raw request JSON data
        
    Returns:
        Validated SensorReadingCreate model
        
    Raises:
        ValidationError: If validation fails
    """
    if not data:
        raise ValidationError("Request body is required")

    # Check required fields
    required_fields = ["reading_id", "plant_id", "session_id", "timestamp", "operator_id"]
    missing = [field for field in required_fields if field not in data or not data[field]]
    if missing:
        raise ValidationError(
            f"Missing required fields: {', '.join(missing)}",
            details={"missing_fields": missing},
        )

    # Firmware sends "UNSYNCED" when NTP failed; keep the reading, stamp it with
    # server receive time, and record that in notes so it stays distinguishable.
    if data.get("timestamp") == "UNSYNCED":
        data = dict(data)
        data["timestamp"] = datetime.now(timezone.utc).isoformat()
        flag = "timestamp=server receive time (device clock unsynced)"
        # notes is capped at 512 chars; trim the device's text, never the flag
        data["notes"] = f"{str(data['notes'])[:512 - len(flag) - 2]}; {flag}" if data.get("notes") else flag

    # Validate timestamp format and reasonableness
    timestamp_str = data.get("timestamp")
    if timestamp_str:
        if not isinstance(timestamp_str, str):
            raise ValidationError("timestamp must be an ISO 8601 string", details={"timestamp": timestamp_str})
        try:
            timestamp = datetime.fromisoformat(timestamp_str.replace("Z", "+00:00"))
            if timestamp.tzinfo is None:
                timestamp = timestamp.replace(tzinfo=timezone.utc)  # no offset given: assume UTC
            # Check timestamp is not too far in future (allow 5 min clock skew)
            now = datetime.now(timezone.utc)
            if timestamp > now + timedelta(minutes=5):
                raise ValidationError(
                    "Timestamp cannot be in the future",
                    details={"timestamp": timestamp_str, "max_allowed": now.isoformat()},
                )
            # Check timestamp is not too old (1 year)
            if timestamp < now - timedelta(days=365):
                raise ValidationError(
                    "Timestamp is too old (more than 1 year)",
                    details={"timestamp": timestamp_str, "min_allowed": (now - timedelta(days=365)).isoformat()},
                )
        except ValueError as e:
            if "Timestamp cannot" in str(e) or "Timestamp is too old" in str(e):
                raise
            raise ValidationError(
                "Invalid timestamp format. Use ISO 8601 (e.g., 2026-10-04T10:30:00Z)",
                details={"timestamp": timestamp_str},
            )

    # Pydantic (SensorReadingCreate) enforces ID pattern, numeric ranges, finiteness and
    # calibration consistency; only checks it cannot express live above.
    try:
        return SensorReadingCreate(**data)
    except Exception as e:
        # Convert Pydantic validation errors to our format
        from pydantic import ValidationError as PydanticValidationError
        if isinstance(e, PydanticValidationError):
            errors = []
            for err in e.errors():
                field = ".".join(str(loc) for loc in err["loc"])
                errors.append(f"{field}: {err['msg']}")
            raise ValidationError(
                "Validation failed",
                details={"errors": errors},
            )
        raise ValidationError(str(e))


def validate_pagination_params(
    page: Optional[int] = None,
    page_size: Optional[int] = None,
    plant_id: Optional[str] = None,
    session_id: Optional[str] = None,
    start_time: Optional[str] = None,
    end_time: Optional[str] = None,
) -> tuple[int, int, Optional[str], Optional[str], Optional[datetime], Optional[datetime]]:
    """Validate and normalize pagination parameters."""
    # Defaults
    if page is not None and page < 1:
        raise ValidationError("page must be at least 1")
    if page_size is not None and not 1 <= page_size <= 1000:
        raise ValidationError("page_size must be between 1 and 1000")

    validated_page = page or 1
    validated_page_size = page_size or 50

    # Validate plant_id
    validated_plant_id = plant_id.strip() if plant_id else None

    # Validate session_id
    validated_session_id = session_id.strip() if session_id else None

    # Validate timestamps
    validated_start_time = None
    validated_end_time = None

    if start_time:
        try:
            validated_start_time = _as_utc(datetime.fromisoformat(start_time.replace("Z", "+00:00")))
        except ValueError:
            raise ValidationError(
                "Invalid start_time format. Use ISO 8601.",
                details={"start_time": start_time},
            )

    if end_time:
        try:
            validated_end_time = _as_utc(datetime.fromisoformat(end_time.replace("Z", "+00:00")))
        except ValueError:
            raise ValidationError(
                "Invalid end_time format. Use ISO 8601.",
                details={"end_time": end_time},
            )

    if validated_start_time and validated_end_time and validated_start_time > validated_end_time:
        raise ValidationError(
            "start_time must be before end_time",
            details={"start_time": start_time, "end_time": end_time},
        )

    return (
        validated_page,
        validated_page_size,
        validated_plant_id,
        validated_session_id,
        validated_start_time,
        validated_end_time,
    )