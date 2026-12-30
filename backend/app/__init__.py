"""Vikāsa Flask application factory."""

import os

from flask import Flask
from flask_cors import CORS

from backend.app.config import config
from backend.app.utils.logging import get_logger, setup_logging
from backend.app.utils.errors import ConfigurationError, register_error_handlers
from backend.app.routes.devices import device_alerts, register_device_routes
from backend.app.routes.health import register_health_routes
from backend.app.routes.ml import register_ml_routes
from backend.app.routes.operations import data_quality_alerts, latest_by_plant, register_operations_routes
from backend.app.routes.sensor_data import register_sensor_routes


def create_storage_service():
    """Create storage service based on configuration."""
    if config.storage_backend == "firebase":
        from backend.app.services.firebase_storage import FirebaseStorage
        return FirebaseStorage()
    if config.storage_backend == "supabase":
        from backend.app.services.cached_storage import CachedStorage
        from backend.app.services.supabase_storage import SupabaseStorage
        return CachedStorage(SupabaseStorage(
            url=config.supabase_url,
            key=config.supabase_service_role_key,
            timeout=config.supabase_timeout_seconds,
        ))
    if config.storage_backend != "memory":
        # A typo must not silently fall back to a store that loses everything on restart.
        raise ConfigurationError(
            f"Unknown STORAGE_BACKEND '{config.storage_backend}'; use supabase, firebase or memory"
        )
    if config.flask_env != "development":
        # Memory storage is wiped on restart and not shared between gunicorn workers.
        raise ConfigurationError(
            "STORAGE_BACKEND=memory is only allowed with FLASK_ENV=development; "
            "set STORAGE_BACKEND to supabase or firebase"
        )
    get_logger().warning(
        "Using in-memory storage: readings are lost on restart and not shared between workers"
    )
    from backend.app.services.memory_storage import InMemoryStorage
    return InMemoryStorage()


def create_app() -> Flask:
    """Create and configure the Flask application."""
    app = Flask(__name__)

    # Load configuration
    app.config["STORAGE_BACKEND"] = config.storage_backend
    app.config["CORS_ORIGIN"] = config.cors_origin

    # Setup logging
    logger = setup_logging()

    # Configure CORS
    # CORS_ORIGIN accepts a comma-separated list (e.g. local dev + deployed frontend).
    # No cookies are used, so credentials stay off.
    origins = [origin.strip().rstrip("/") for origin in config.cors_origin.split(",") if origin.strip()]
    CORS(app, origins=origins + ["http://127.0.0.1:5173"])

    # Register error handlers
    register_error_handlers(app)

    # Create and initialize storage
    storage = create_storage_service()

    def ensure_storage():
        if not getattr(storage, "_initialized", False):
            import asyncio
            try:
                asyncio.run(storage.initialize())
                logger.info(f"Storage backend initialized: {config.storage_backend}")
            except Exception as e:
                logger.error(f"Storage initialization failed: {e}")
                raise

    app.before_request(ensure_storage)

    @app.teardown_appcontext
    def close_storage(exception=None):
        """Close storage on app shutdown."""
        pass  # Storage closed on explicit shutdown

    # Register routes
    app.register_blueprint(register_health_routes(storage))
    app.register_blueprint(register_sensor_routes(storage))
    app.register_blueprint(register_operations_routes(storage))
    app.register_blueprint(register_device_routes())
    app.register_blueprint(register_ml_routes(storage))

    from backend.app.services.telegram import get_telegram_service
    telegram = get_telegram_service()
    if telegram and telegram._initialized:
        from backend.app.services.alert_notifier import start_alert_notifier

        def collect_alerts(now):
            ensure_storage()
            return device_alerts(now) + data_quality_alerts(latest_by_plant(storage), now)

        start_alert_notifier(collect_alerts, telegram)
        logger.info("Telegram alerts enabled")

    # Store storage instance for access in routes
    app.storage = storage

    logger.info(
        "Vikāsa API started",
        extra={
            "storage_backend": config.storage_backend,
            "cors_origin": config.cors_origin,
            "api_port": config.api_port,
        },
    )

    return app


def main():
    """Entry point for running the application directly."""
    import asyncio

    app = create_app()
    storage = app.storage

    # Initialize storage before running
    asyncio.run(storage.initialize())

    try:
        app.run(
            host=config.api_host,
            port=config.api_port,
            # The server listens on the LAN for the ESP32, so the debugger is opt-in only.
            debug=os.getenv("FLASK_DEBUG", "").lower() in {"1", "true"},
            use_reloader=False,
        )
    finally:
        asyncio.run(storage.close())


if __name__ == "__main__":
    main()