"""Tiny helper the mock connectors use to persist fake records in ``mock_records``."""

from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.models import MockRecord, utcnow


class MockStore:
    def __init__(self, db: Session, system: str):
        self.db = db
        self.system = system

    def get(self, entity: str, external_id: str) -> MockRecord | None:
        return self.db.scalar(
            select(MockRecord).where(
                MockRecord.system == self.system,
                MockRecord.entity == entity,
                MockRecord.external_id == external_id,
            )
        )

    def find(self, entity: str, **match: Any) -> MockRecord | None:
        """Case-insensitive match on top-level string fields (fine for demo-sized tables)."""
        for rec in self.list(entity):
            if all(str(rec.data.get(k, "")).lower() == str(v).lower() for k, v in match.items()):
                return rec
        return None

    def list(self, entity: str) -> list[MockRecord]:
        return list(
            self.db.scalars(
                select(MockRecord)
                .where(MockRecord.system == self.system, MockRecord.entity == entity)
                .order_by(MockRecord.id)
            )
        )

    def put(self, entity: str, external_id: str, data: dict[str, Any], run_id: int | None = None) -> MockRecord:
        rec = self.get(entity, external_id)
        if rec is None:
            rec = MockRecord(system=self.system, entity=entity, external_id=external_id, data=data, run_id=run_id)
            self.db.add(rec)
        else:
            rec.data = dict(data)  # new object so the JSON change is tracked
            rec.updated_at = utcnow()
        self.db.flush()
        return rec

    def next_number(self, entity: str, start: int) -> int:
        count = self.db.scalar(
            select(func.count()).select_from(MockRecord).where(
                MockRecord.system == self.system, MockRecord.entity == entity
            )
        )
        return start + (count or 0)
