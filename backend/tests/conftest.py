import os

os.environ.setdefault("ENABLE_SCHEDULER", "0")

import pytest
from sqlalchemy import create_engine, select
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from app.db import Base
from app.models import User, Workflow
from app.seed import seed


# SQLite by default (fast, no setup). Set TEST_DATABASE_URL to run the same suite on Postgres;
# that database is wiped between tests.
TEST_DATABASE_URL = os.getenv("TEST_DATABASE_URL")


@pytest.fixture
def db():
    if TEST_DATABASE_URL:
        engine = create_engine(TEST_DATABASE_URL)
    else:
        engine = create_engine("sqlite://", poolclass=StaticPool, connect_args={"check_same_thread": False})
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine, autoflush=False, expire_on_commit=False)()
    try:
        yield session
    finally:
        session.rollback()
        session.close()
        Base.metadata.drop_all(engine)
        engine.dispose()


@pytest.fixture
def seeded(db):
    seed(db)
    db.commit()
    return db


@pytest.fixture
def users(seeded):
    return {u.email.split(".")[0]: u for u in seeded.scalars(select(User))}


def workflow_named(db, name: str) -> Workflow:
    return db.scalar(select(Workflow).where(Workflow.name == name))
