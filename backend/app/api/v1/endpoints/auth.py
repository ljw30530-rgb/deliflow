from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.core.deps import CurrentUser, DBDep
from app.core.security import create_access_token, hash_password, verify_password
from app.models.admin import AdminUser
from app.models.company import Company
from app.schemas.auth import LoginRequest, MeResponse, RegisterRequest, TokenResponse
from app.schemas.base import ApiResponse, ok

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/register", response_model=ApiResponse[TokenResponse], status_code=status.HTTP_201_CREATED)
async def register(body: RegisterRequest, db: DBDep):
    existing = await db.execute(select(AdminUser).where(AdminUser.email == body.email))
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email already registered")

    company = Company(name=body.company_name, business_number=body.business_number)
    db.add(company)
    await db.flush()  # company.id 확보

    user = AdminUser(
        company_id=company.id,
        email=body.email,
        name=body.admin_name,
        hashed_password=hash_password(body.password),
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)

    token = create_access_token(user.id, company.id)
    return ok(TokenResponse(access_token=token))


@router.post("/login", response_model=ApiResponse[TokenResponse])
async def login(body: LoginRequest, db: DBDep):
    result = await db.execute(select(AdminUser).where(AdminUser.email == body.email))
    user = result.scalar_one_or_none()

    if not user or not verify_password(body.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials")

    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Inactive account")

    token = create_access_token(user.id, user.company_id)
    return ok(TokenResponse(access_token=token))


@router.get("/me", response_model=ApiResponse[MeResponse])
async def me(current_user: CurrentUser):
    return ok(MeResponse.model_validate(current_user))
