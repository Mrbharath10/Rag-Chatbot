from datetime import timedelta
import random
import uuid

from fastapi import APIRouter, Body, Depends, HTTPException, status
from sqlalchemy.orm import Session

from ..auth import (
    ACCESS_TOKEN_EXPIRE_MINUTES,
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from ..database import get_db
from ..models import User
from ..schemas import (
    DemoLoginRequest,
    TokenResponse,
    UserCreate,
    UserLogin,
    UserResponse,
)

router = APIRouter(
    prefix="/auth",
    tags=["Authentication"],
)

FAKE_FIRST_NAMES = [
    "Arjun", "Priya", "Karthik", "Divya", "Vikram",
    "Ananya", "Surya", "Meera", "Rohan", "Kavya",
]


@router.post(
    "/register",
    response_model=UserResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a new user account",
)
def register(user_data: UserCreate, db: Session = Depends(get_db)):
    clean_email = user_data.email.strip().lower()
    if "@" not in clean_email:
        raise HTTPException(status_code=400, detail="Please enter a valid email address")

    existing_user = db.query(User).filter(User.email == clean_email).first()
    if existing_user:
        raise HTTPException(status_code=400, detail="Email already registered")

    new_user = User(
        email=clean_email,
        password_hash=hash_password(user_data.password),
        full_name=user_data.full_name,
        role="user",
        is_email_verified=False,
        is_active=True,
    )

    db.add(new_user)
    try:
        db.commit()
        db.refresh(new_user)
    except Exception:
        db.rollback()
        raise HTTPException(
            status_code=500,
            detail="Could not create user in database",
        )

    return new_user


@router.post(
    "/login",
    response_model=TokenResponse,
    summary="Login and receive a JWT access token",
)
def login(user_data: UserLogin, db: Session = Depends(get_db)):
    clean_email = user_data.email.strip().lower()
    user = db.query(User).filter(User.email == clean_email).first()
    if not user or not verify_password(user_data.password, user.password_hash):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if not user.is_active:
        raise HTTPException(status_code=403, detail="Account is disabled")

    access_token = create_access_token(
        data={"sub": str(user.id), "role": user.role},
        expires_delta=timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES),
    )

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        role=user.role,
    )


@router.post(
    "/demo-login",
    response_model=TokenResponse,
    summary="One-click demo or fake user login",
)
def demo_login(
    payload: DemoLoginRequest = Body(default=DemoLoginRequest()),
    db: Session = Depends(get_db),
):
    if payload.role == "admin":
        user = db.query(User).filter(User.email == "admin@ragchatbot.com").first()
        if not user:
            user = db.query(User).filter(User.role == "admin").first()
        if not user:
            user = User(
                full_name="System Admin",
                email="admin@ragchatbot.com",
                password_hash=hash_password("Admin@1234"),
                role="admin",
                is_email_verified=True,
                is_active=True,
            )
            db.add(user)
            db.commit()
            db.refresh(user)
    elif payload.create_fake:
        suffix = uuid.uuid4().hex[:5]
        name = (payload.full_name or "").strip() or f"{random.choice(FAKE_FIRST_NAMES)} (Demo)"
        fake_email = f"fake.{suffix}@demo.ragchatbot.com"
        user = User(
            full_name=name,
            email=fake_email,
            password_hash=hash_password("DemoPass@123"),
            role="user",
            is_email_verified=True,
            is_active=True,
        )
        db.add(user)
        db.commit()
        db.refresh(user)
    else:
        demo_email = "demo.user@ragchatbot.com"
        user = db.query(User).filter(User.email == demo_email).first()
        if not user:
            user = User(
                full_name="Demo User",
                email=demo_email,
                password_hash=hash_password("DemoPass@123"),
                role="user",
                is_email_verified=True,
                is_active=True,
            )
            db.add(user)
            db.commit()
            db.refresh(user)

    if not user.is_active:
        user.is_active = True
        db.commit()

    access_token = create_access_token(
        data={"sub": str(user.id), "role": user.role},
        expires_delta=timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES),
    )

    return TokenResponse(
        access_token=access_token,
        token_type="bearer",
        role=user.role,
    )


@router.get(
    "/me",
    response_model=UserResponse,
    summary="Return the currently authenticated user",
)
def read_users_me(current_user: User = Depends(get_current_user)):
    return current_user
