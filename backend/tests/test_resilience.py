"""Behaviour under free-tier limits: reranker quotas, embedding rate limits, and resumable ingestion."""

from __future__ import annotations

from collections.abc import Sequence
from hashlib import sha256
from typing import Any

import pytest

from footnote.corpus.licenses import make_license
from footnote.corpus.pipeline import Ingestor, IngestReport
from footnote.db.repo import MemoryRepo
from footnote.domain import Chunk, Document, Section
from footnote.retrieval.store import Hit, MemoryStore, TokenPacer
from footnote.services import Services
from footnote.settings import CONFIG_DIR

QUESTION = "When did Woodson launch Negro History Week?"


async def test_rerank_failure_keeps_the_hybrid_order(services: Services, monkeypatch: pytest.MonkeyPatch) -> None:
    async def quota_exhausted(*args: Any, **kwargs: Any) -> list[Hit]:
        raise RuntimeError("429 TOO_MANY_REQUESTS: monthly rerank limit reached")

    monkeypatch.setattr(services.retriever.store, "rerank", quota_exhausted)
    fallback = await services.retriever.search(QUESTION, strategy="hybrid_rerank", k=3)
    hybrid = await services.retriever.search(QUESTION, strategy="hybrid", k=3)
    assert fallback
    assert [p.id for p in fallback] == [p.id for p in hybrid]


async def test_rerank_failure_is_raised_when_fallback_is_off(
    services: Services, monkeypatch: pytest.MonkeyPatch
) -> None:
    async def quota_exhausted(*args: Any, **kwargs: Any) -> list[Hit]:
        raise RuntimeError("429 TOO_MANY_REQUESTS")

    monkeypatch.setattr(services.retriever.store, "rerank", quota_exhausted)
    services.retriever.rerank_fallback = False  # what evaluations do
    with pytest.raises(RuntimeError, match="429"):
        await services.retriever.search(QUESTION, strategy="hybrid_rerank", k=3)


async def test_token_pacer_waits_out_the_minute_when_the_budget_is_spent() -> None:
    now = [0.0]
    waits: list[float] = []

    async def fake_sleep(seconds: float) -> None:
        waits.append(seconds)
        now[0] += seconds

    pacer = TokenPacer(100, clock=lambda: now[0], sleep=fake_sleep)
    await pacer.spend(60)
    now[0] = 10.0
    await pacer.spend(30)  # 90 of 100 this minute
    assert waits == []
    await pacer.spend(30)  # would make 120: wait for the window to end
    assert waits == [50.0]
    now[0] += 61
    await pacer.spend(100)  # a fresh window
    assert waits == [50.0]


async def test_failed_indexing_leaves_the_document_for_the_next_run() -> None:
    class RateLimitedStore(MemoryStore):
        async def upsert(self, chunks: Sequence[Chunk]) -> int:
            raise RuntimeError("429 embedding rate limit")

    text = (
        "Carter G. Woodson founded the Association for the Study of Negro Life and History in 1915. "
        "He launched Negro History Week in February 1926. "
        "The week later grew into Black History Month."
    )
    doc = Document(
        id="test-doc",
        title="Test document",
        kind="paper",
        year=2020,
        scholar_ids=["s"],
        source_url="https://example.org/test-doc",
        license=make_license("PD-US", "Test document: fixture"),
        sha256=sha256(text.encode()).hexdigest(),
        text=text,
        sections=[Section(title="Body", start=0, end=len(text))],
    )
    repo = MemoryRepo()
    ingestor = Ingestor(
        repo=repo,
        store=RateLimitedStore(),
        fetcher=None,  # type: ignore[arg-type]  # _store never fetches
        manifest_path=CONFIG_DIR / "corpus.yaml",
    )
    with pytest.raises(RuntimeError, match="429"):
        await ingestor._store(doc, IngestReport(), force=False)
    # Not recorded as stored, so the next run indexes it instead of skipping it as unchanged.
    assert await repo.get_document(doc.id) is None
