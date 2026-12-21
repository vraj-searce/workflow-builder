from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.connectors import all_connectors
from app.db import get_db
from app.deps import current_user
from app.models import MockRecord, User
from app.schemas import MockRecordOut, UserOut

router = APIRouter(prefix="/api", tags=["misc"])


@router.get("/users", response_model=list[UserOut])
def list_users(db: Session = Depends(get_db)):
    # Unauthenticated on purpose: it feeds the fake-login user switcher.
    return db.scalars(select(User).order_by(User.id)).all()


@router.get("/connectors")
def connectors(_: User = Depends(current_user)):
    return [c.to_catalog() for c in all_connectors()]


@router.get("/mock-data", response_model=list[MockRecordOut])
def mock_data(system: str | None = None, db: Session = Depends(get_db), _: User = Depends(current_user)):
    q = select(MockRecord).order_by(MockRecord.system, MockRecord.entity, MockRecord.id.desc())
    if system:
        q = q.where(MockRecord.system == system)
    return db.scalars(q).all()
