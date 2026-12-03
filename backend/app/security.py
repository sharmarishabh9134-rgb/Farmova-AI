from datetime import datetime, timedelta, timezone
from typing import Annotated

import bcrypt
import jwt
from fastapi import Depends, HTTPException, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from .database import Db
from .models import User

bearer = HTTPBearer(auto_error=False)
ISSUER = "farmova-api"


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()


def verify_password(password: str, password_hash: str) -> bool:
    return bcrypt.checkpw(password.encode(), password_hash.encode())


def unauthorized() -> HTTPException:
    return HTTPException(401, "Invalid credentials", headers={"WWW-Authenticate": "Bearer"})


def issue_token(user: User, request: Request) -> str:
    settings = request.app.state.settings
    now = datetime.now(timezone.utc)
    return jwt.encode(
        {"sub": str(user.id), "ver": user.token_version, "iss": ISSUER,
         "iat": now, "exp": now + timedelta(minutes=settings.access_minutes)},
        settings.jwt_secret,
        algorithm="HS256",
    )


def current_user(
    request: Request,
    db: Db,
    credential: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> User:
    if credential is None:
        raise unauthorized()
    try:
        payload = jwt.decode(
            credential.credentials, request.app.state.settings.jwt_secret,
            algorithms=["HS256"], issuer=ISSUER,
            options={"require": ["sub", "iss", "iat", "exp", "ver"]},
        )
        user_id = int(payload["sub"])
        if not 0 < user_id <= 2147483647 or type(payload["ver"]) is not int:
            raise ValueError
    except (jwt.InvalidTokenError, ValueError):
        raise unauthorized() from None
    user = db.get(User, user_id)
    if user is None or user.token_version != payload["ver"]:
        raise unauthorized()
    return user


def optional_current_user(
    request: Request,
    db: Db,
    credential: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> User | None:
    if credential is None:
        return None
    return current_user(request, db, credential)


CurrentUser = Annotated[User, Depends(current_user)]
OptionalUser = Annotated[User | None, Depends(optional_current_user)]
