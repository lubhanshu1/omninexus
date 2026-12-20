import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from sqlalchemy.exc import OperationalError, TimeoutError as PoolTimeout
from fastapi import Depends, FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.openapi.utils import get_openapi
from fastapi.responses import JSONResponse

from app.api.admin import router as admin_router
from app.api.auth import router as auth_router
from app.api.career import router as career_router
from app.api.future_lab import router as future_lab_router
from app.api.health import router as health_router
from app.api.intelligence import router as intelligence_router
from app.api.ai_assistant import router as ai_assistant_router
from app.api.observatory import router as observatory_router
from app.api.skill_intelligence import router as skill_intelligence_router

from app.core.config import settings
from app.database import ensure_database_schema, get_db


# ============================================================
# OMNINEXUS STARTUP / SHUTDOWN LIFECYCLE
# ============================================================

logger = logging.getLogger("uvicorn.error")


async def initialize_database() -> bool:
    try:
        await asyncio.to_thread(ensure_database_schema)
        return True
    except (OperationalError, PoolTimeout) as exc:
        # Connection errors may include credentials. Keep details out of logs.
        logger.warning("Database not ready (%s). Retrying startup.", type(exc).__name__)
        return False


async def recover_database(app: FastAPI):
    delay = 3
    while True:
        await asyncio.sleep(delay)
        if await initialize_database():
            app.state.schema_ready = True
            logger.info("OmniNexus database is ready")
            return
        delay = min(delay * 2, 60)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Keep serving liveness and CORS while the database is waking up. Never
    # process account requests before schema initialization has succeeded.
    app.state.schema_ready = await initialize_database()
    recovery = None if app.state.schema_ready else asyncio.create_task(recover_database(app))
    try:
        yield
    finally:
        if recovery is not None:
            recovery.cancel()
            with suppress(asyncio.CancelledError):
                await recovery


# ============================================================
# APPLICATION
# ============================================================

app = FastAPI(
    title="OmniNexus Intelligence API",

    description="""
OmniNexus Workforce Intelligence API.

Core capabilities:

• Secure authentication
• Talent identity management
• Career intelligence
• Skill graph analysis
• Workforce forecasting
• System health monitoring
• Authenticated database administration
""",

    version="1.1.1",

    lifespan=lifespan,

    docs_url="/docs" if settings.ENVIRONMENT.strip().lower() != "production" else None,

    redoc_url="/redoc" if settings.ENVIRONMENT != "production" else None,

    openapi_url="/openapi.json" if settings.ENVIRONMENT != "production" else None,
)


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    """Return a JSON error with CORS headers instead of a browser-level CORS failure."""
    origin = request.headers.get("origin")
    headers = {}
    if origin and origin in settings.CORS_ORIGINS:
        headers["Access-Control-Allow-Origin"] = origin
        headers["Vary"] = "Origin"
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error."},
        headers=headers,
    )


@app.middleware("http")
async def request_size_guard(request: Request, call_next):
    if request.url.path.startswith("/api/") and not getattr(request.app.state, "schema_ready", False):
        return JSONResponse(
            status_code=503,
            content={"status": "starting", "detail": "Database is starting. Please try again shortly."},
            headers={"Retry-After": "5", "Cache-Control": "no-store"},
        )
    content_length = request.headers.get("content-length")
    if content_length:
        try:
            parsed_length = int(content_length)
            if parsed_length < 0:
                return JSONResponse(status_code=400, content={"detail": "Invalid Content-Length."})
            limit = 5_000_000 if request.url.path.endswith("/parse-resume-file") else 1_000_000
            if parsed_length > limit:
                return JSONResponse(
                    status_code=413,
                    content={"detail": f"Request body exceeds the {limit // 1_000_000} MB limit."},
                )
        except ValueError:
            return JSONResponse(status_code=400, content={"detail": "Invalid Content-Length."})
    return await call_next(request)


# ============================================================
# CORS
# ============================================================

app.add_middleware(
    CORSMiddleware,

    allow_origins=settings.CORS_ORIGINS,

    # Accept the configured Vercel production and preview URL pattern. Exact
    # custom domains continue to be controlled by CORS_ORIGINS.
    allow_origin_regex=settings.CORS_ORIGIN_REGEX,

    # Vercel preview + production domains, while preserving local development.
    # Authentication uses an explicit Authorization header, not browser cookies.
    allow_credentials=False,

    allow_methods=["*"],

    allow_headers=["*"],
)


# ============================================================
# API ROUTERS
# ============================================================

# ------------------------------------------------------------
# Health
# ------------------------------------------------------------

app.include_router(
    health_router,
)


# ------------------------------------------------------------
# Unified Evidence-backed Intelligence
# ------------------------------------------------------------

app.include_router(
    intelligence_router,
)

app.include_router(
    ai_assistant_router,
)


# ------------------------------------------------------------
# Workforce Observatory
# ------------------------------------------------------------

app.include_router(
    observatory_router,
)


# ------------------------------------------------------------
# Skill Intelligence
# ------------------------------------------------------------

app.include_router(
    skill_intelligence_router,
)


# ------------------------------------------------------------
# Authentication
# ------------------------------------------------------------

app.include_router(
    auth_router,
)


# ------------------------------------------------------------
# Career Intelligence
# ------------------------------------------------------------

app.include_router(
    career_router,
)


# ------------------------------------------------------------
# Future Shock Intelligence
# ------------------------------------------------------------

app.include_router(
    future_lab_router,
)


# ------------------------------------------------------------
# Database / Administration
# ------------------------------------------------------------

app.include_router(
    admin_router,
)


# ============================================================
# ROOT SYSTEM ENDPOINT
# ============================================================

@app.get(
    "/",
    include_in_schema=False,
)
async def root():
    """
    OmniNexus root endpoint.
    """

    return {
        "status": "online",

        "service": (
            "OmniNexus Intelligence API"
        ),

        "version": app.version,

        "message": (
            "OmniNexus API is running"
        ),

        "modules": {
            "authentication": True,
            "career_intelligence": True,
            "skill_graph": True,
            "database_console": True,
            "health_monitoring": True,
        },
    }


# ============================================================
# SYSTEM STATUS
# ============================================================

@app.get(
    "/api/v1/system/status",
    tags=["system"],
    summary="Get OmniNexus system status",
)
# Synchronous SQLAlchemy calls must run in FastAPI's worker pool.
def system_status(db=Depends(get_db)):
    """
    Lightweight system status endpoint.

    Useful for:
        - frontend dashboards
        - observatory
        - monitoring
        - deployment verification
    """

    try:
        from sqlalchemy import text
        db.execute(text("SELECT 1"))
        database_status = "online"
        overall = "online"
    except Exception:
        database_status = "offline"
        overall = "degraded"

    return {
        "status": overall,
        "service": "OmniNexus Intelligence API",
        "version": app.version,
        "environment": settings.ENVIRONMENT,
        "modules": {
            "authentication": "online",
            "career": "online",
            "database": database_status,
            "health": "online",
            "admin": "online",
        },
        "checks": {
            "database_query": database_status == "online",
        },
    }


# ============================================================
# OPENAPI CUSTOMIZATION
# ============================================================

def custom_openapi():
    """
    Customize Swagger/OpenAPI schema.

    Adds JWT Bearer authentication so protected
    endpoints can be tested directly from Swagger.
    """

    if app.openapi_schema:
        return app.openapi_schema

    openapi_schema = get_openapi(
        title=app.title,

        version=app.version,

        description=app.description,

        routes=app.routes,
    )

    # --------------------------------------------------------
    # JWT SECURITY
    # --------------------------------------------------------

    if "components" not in openapi_schema:
        openapi_schema["components"] = {}

    if "securitySchemes" not in openapi_schema["components"]:
        openapi_schema["components"][
            "securitySchemes"
        ] = {}

    openapi_schema["components"][
        "securitySchemes"
    ]["BearerAuth"] = {
        "type": "http",

        "scheme": "bearer",

        "bearerFormat": "JWT",

        "description": (
            "Enter your OmniNexus JWT token."
        ),
    }

    # --------------------------------------------------------
    # API METADATA
    # --------------------------------------------------------

    openapi_schema["info"]["x-omninexus"] = {
        "platform": "Workforce Intelligence OS",

        "authentication": "JWT",

        "database": "SQLAlchemy",

        "database_engine": "PostgreSQL" if settings.DATABASE_URL.startswith(("postgres://", "postgresql://", "postgresql+psycopg://")) else "SQLite",

        "modules": [
            "Authentication",
            "Career Intelligence",
            "Skill Graph",
            "Database Console",
            "Health Monitoring",
        ],
    }

    app.openapi_schema = openapi_schema

    return app.openapi_schema


app.openapi = custom_openapi