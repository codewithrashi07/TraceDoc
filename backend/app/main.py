import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes import router
from app.core.config import settings
from app.core.database import init_db
from app.retrieval.hybrid_engine import retrieval_engine

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("tracedoc")


@asynccontextmanager
async def lifespan(app: FastAPI):
    settings.storage_path
    init_db()
    stats = retrieval_engine.rebuild_index()
    logger.info("TraceDoc started. Initial index: %s", stats)
    yield


app = FastAPI(
    title="TraceDoc API",
    description="Evidence-First AI Document Intelligence Platform",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(router)


@app.get("/")
def root():
    return {
        "name": "TraceDoc API",
        "tagline": "Don't just summarize the documents — show me why I should trust the summary.",
        "docs": "/docs",
        "health": "/api/health",
    }
