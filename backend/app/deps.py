"""Request dependencies. Auth is fake on purpose: the UI sends the selected user's id."""

from fastapi import Depends, Header, HTTPException
from sqlalchemy.orm import Session

from app.db import get_db
from app.models import User


def current_user(x_user_id: int | None = Header(default=None), db: Session = Depends(get_db)) -> User:
    user = db.get(User, x_user_id) if x_user_id else None
    if user is None:
        raise HTTPException(401, "Pick a user (X-User-Id header)")
    return user


def require_admin(user: User = Depends(current_user)) -> User:
    if user.role != "admin":
        raise HTTPException(403, "Only admins can build workflows")
    return user
