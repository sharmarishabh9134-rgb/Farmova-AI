from fastapi import APIRouter, Depends, HTTPException, Request, Response
from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError

from ..database import Db, commit
from ..models import FarmerProfile, User
from ..schemas import (
    AccountOut, FarmerRegistration, LanguageInput, Login, PasswordChange,
    PhoneInput, ProfileInput, ProfileOut, Register, Token,
)
from ..security import CurrentUser, hash_password, issue_token, unauthorized, verify_password
from ..services.auth_limits import limit_login, limit_password_change, limit_registration

auth = APIRouter(prefix="/auth", tags=["auth"])
farmers = APIRouter(prefix="/farmers", tags=["farmers"])


@auth.post("/register", response_model=ProfileOut, status_code=201,
           dependencies=[Depends(limit_registration)])
def register(body: FarmerRegistration | Register, db: Db):
    email = body.email.casefold()
    if db.scalar(select(User.id).where(User.email == email)) is not None:
        raise HTTPException(409, "Email address is already registered")
    name = body.full_name if isinstance(body, FarmerRegistration) else body.display_name
    profile = FarmerProfile(display_name=name, region=body.region)
    if isinstance(body, FarmerRegistration):
        profile.phone_number = body.phone_number
        profile.preferred_language = body.preferred_language
    db.add(User(email=email, password_hash=hash_password(body.password), profile=profile))
    try:
        db.commit()
    except IntegrityError as exc:
        db.rollback()
        if getattr(getattr(exc.orig, "diag", None), "constraint_name", None) == "users_email_key":
            raise HTTPException(409, "Email address is already registered") from None
        raise
    return profile


@auth.post("/login", response_model=Token, dependencies=[Depends(limit_login)])
def login(body: Login, request: Request, db: Db):
    user = db.scalar(select(User).where(User.email == body.email.casefold()))
    password_hash = user.password_hash if user else request.app.state.dummy_hash
    verified = verify_password(body.password, password_hash)
    if not verified or user is None:
        raise unauthorized()
    return Token(access_token=issue_token(user, request))


@auth.post("/logout", status_code=204)
def logout(user: CurrentUser, db: Db):
    db.execute(update(User).where(User.id == user.id).values(token_version=User.token_version + 1))
    commit(db)
    return Response(status_code=204)


@farmers.get("/me", response_model=ProfileOut)
def profile(user: CurrentUser):
    return user.profile


@farmers.put("/me", response_model=ProfileOut)
def update_profile(body: ProfileInput, user: CurrentUser, db: Db):
    profile = user.profile
    profile.display_name = body.display_name
    profile.region = body.region
    commit(db)
    return profile


@farmers.patch("/me/phone", response_model=ProfileOut)
def update_phone(body: PhoneInput, user: CurrentUser, db: Db):
    user.profile.phone_number = body.phone_number
    commit(db)
    return user.profile


@farmers.patch("/me/language", response_model=ProfileOut)
def update_language(body: LanguageInput, user: CurrentUser, db: Db):
    user.profile.preferred_language = body.preferred_language
    commit(db)
    return user.profile


@farmers.get("/me/account", response_model=AccountOut)
def account(user: CurrentUser):
    return user


@farmers.put("/me/password", status_code=204, dependencies=[Depends(limit_password_change)])
def change_password(body: PasswordChange, user: CurrentUser, db: Db):
    if not verify_password(body.current_password, user.password_hash):
        raise unauthorized()
    changed = db.scalar(
        update(User)
        .where(User.id == user.id, User.token_version == user.token_version)
        .values(password_hash=hash_password(body.new_password), token_version=User.token_version + 1)
        .returning(User.id)
    )
    if changed is None:
        raise unauthorized()
    commit(db)
    return Response(status_code=204)
