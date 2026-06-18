from fastapi import APIRouter, HTTPException, status
from sqlalchemy import select

from app.core.deps import CurrentUser, DBDep
from app.models.company import Company
from app.schemas.base import ApiResponse, ok
from app.schemas.company import CompanyResponse, CompanyUpdate

router = APIRouter(prefix="/company", tags=["company"])


@router.get("", response_model=ApiResponse[CompanyResponse])
async def get_company(current_user: CurrentUser, db: DBDep):
    result = await db.execute(select(Company).where(Company.id == current_user.company_id))
    company = result.scalar_one_or_none()
    if not company:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")
    return ok(CompanyResponse.model_validate(company))


@router.patch("", response_model=ApiResponse[CompanyResponse])
async def update_company(body: CompanyUpdate, current_user: CurrentUser, db: DBDep):
    result = await db.execute(select(Company).where(Company.id == current_user.company_id))
    company = result.scalar_one_or_none()
    if not company:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company not found")

    for field, value in body.model_dump(exclude_none=True).items():
        setattr(company, field, value)

    await db.commit()
    await db.refresh(company)
    return ok(CompanyResponse.model_validate(company))
