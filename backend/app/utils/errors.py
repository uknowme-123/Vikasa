"""Custom exceptions and error handling for Vikāsa backend."""

from typing import Any, Optional
from flask import jsonify, Request
from werkzeug.exceptions import HTTPException


class VikasaError(Exception):
    """Base exception for Vikāsa backend errors."""

    def __init__(
        self,
        message: str,
        status_code: int = 500,
        error_code: Optional[str] = None,
        details: Optional[dict[str, Any]] = None,
    ):
        super().__init__(message)
        self.message = message
        self.status_code = status_code
        self.error_code = error_code or self.__class__.__name__
        self.details = details or {}

    def to_dict(self) -> dict[str, Any]:
        """Convert exception to dictionary for JSON response."""
        return {
            "code": self.error_code,
            "message": self.message,
            "details": self.details,
        }


class ValidationError(VikasaError):
    """Raised when request validation fails."""

    def __init__(self, message: str, details: Optional[dict[str, Any]] = None):
        super().__init__(message, status_code=400, error_code="VALIDATION_ERROR", details=details)


class NotFoundError(VikasaError):
    """Raised when a requested resource is not found."""

    def __init__(self, message: str, details: Optional[dict[str, Any]] = None):
        super().__init__(message, status_code=404, error_code="NOT_FOUND", details=details)


class UnauthorizedError(VikasaError):
    """Raised when a request lacks valid credentials."""

    def __init__(self, message: str, details: Optional[dict[str, Any]] = None):
        super().__init__(message, status_code=401, error_code="UNAUTHORIZED", details=details)


class DuplicateError(VikasaError):
    """Raised when attempting to create a duplicate resource."""

    def __init__(self, message: str, details: Optional[dict[str, Any]] = None):
        super().__init__(message, status_code=409, error_code="DUPLICATE_RESOURCE", details=details)


class StorageError(VikasaError):
    """Raised when storage operations fail."""

    def __init__(self, message: str, details: Optional[dict[str, Any]] = None):
        super().__init__(message, status_code=503, error_code="STORAGE_ERROR", details=details)


class FirebaseError(StorageError):
    """Raised when Firebase operations fail."""

    def __init__(self, message: str, details: Optional[dict[str, Any]] = None):
        super().__init__(message, details=details)
        self.error_code = "FIREBASE_ERROR"


class ConfigurationError(VikasaError):
    """Raised when configuration is invalid."""

    def __init__(self, message: str, details: Optional[dict[str, Any]] = None):
        super().__init__(message, status_code=500, error_code="CONFIGURATION_ERROR", details=details)


def _error_response(code: str, message: str, status_code: int, details: Optional[dict[str, Any]] = None):
    """Every error uses the documented envelope: success, error{code,message,details}, meta."""
    from backend.app.schemas.responses import ResponseEnvelope
    from backend.app.utils.logging import get_correlation_id

    body = ResponseEnvelope.error_response(
        code, message, details, request_id=get_correlation_id()
    ).model_dump(mode="json")
    response = jsonify(body)
    response.status_code = status_code
    return response


def register_error_handlers(app) -> None:
    """Register error handlers with the Flask application."""

    @app.errorhandler(VikasaError)
    def handle_vikasa_error(error: VikasaError):
        return _error_response(error.error_code, error.message, error.status_code, error.details)

    @app.errorhandler(HTTPException)
    def handle_http_error(error: HTTPException):
        return _error_response(
            error.name.upper().replace(" ", "_"), error.description or error.name, error.code or 500
        )

    @app.errorhandler(Exception)
    def handle_generic_error(error: Exception):
        from backend.app.utils.logging import get_logger
        get_logger().exception("Unhandled exception: %s", error)
        return _error_response("INTERNAL_ERROR", "An unexpected error occurred", 500)
