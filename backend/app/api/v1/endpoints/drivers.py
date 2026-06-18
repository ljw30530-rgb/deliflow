import uuid

from fastapi import APIRouter, HTTPException, Query, status
from sqlalchemy import select

from app.core.deps import CurrentUser, DBDep
from app.models.driver import Driver
from app.schemas.base import ApiResponse, ok
from app.schemas.driver import DriverCreate, DriverResponse, DriverUpdate

router = APIRouter(prefix="/drivers", tags=["drivers"])


@router.get("", response_model=ApiResponse[list[DriverResponse]])
async def list_drivers(
    current_user: CurrentUser,
    db: DBDep,
    active_only: bool = Query(True),
    offset: int = Query(0, ge=0),
    limit: int = Query(50, ge=1, le=200),
):
    stmt = select(Driver).where(Driver.company_id == current_user.company_id)
    if active_only:
        stmt = stmt.where(Driver.is_active.is_(True))
    stmt = stmt.offset(offset).limit(limit)

    result = await db.execute(stmt)
    drivers = result.scalars().all()
    return ok([DriverResponse.model_validate(d) for d in drivers], meta={"count": len(drivers)})


@router.post("", response_model=ApiResponse[DriverResponse], status_code=status.HTTP_201_CREATED)
async def create_driver(body: DriverCreate, current_user: CurrentUser, db: DBDep):
    driver = Driver(company_id=current_user.company_id, **body.model_dump())
    db.add(driver)
    await db.commit()
    await db.refresh(driver)
    return ok(DriverResponse.model_validate(driver))


@router.get("/{driver_id}", response_model=ApiResponse[DriverResponse])
async def get_driver(driver_id: uuid.UUID, current_user: CurrentUser, db: DBDep):
    driver = await _get_or_404(db, driver_id, current_user.company_id)
    return ok(DriverResponse.model_validate(driver))


@router.patch("/{driver_id}", response_model=ApiResponse[DriverResponse])
async def update_driver(driver_id: uuid.UUID, body: DriverUpdate, current_user: CurrentUser, db: DBDep):
    driver = await _get_or_404(db, driver_id, current_user.company_id)
    for field, value in body.model_dump(exclude_none=True).items():
        setattr(driver, field, value)
    await db.commit()
    await db.refresh(driver)
    return ok(DriverResponse.model_validate(driver))


@router.delete("/{driver_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_driver(driver_id: uuid.UUID, current_user: CurrentUser, db: DBDep):
    driver = await _get_or_404(db, driver_id, current_user.company_id)
    driver.is_active = False
    await db.commit()


async def _get_or_404(db: DBDep, driver_id: uuid.UUID, company_id: uuid.UUID) -> Driver:
    result = await db.execute(
        select(Driver).where(Driver.id == driver_id, Driver.company_id == company_id)
    )
    driver = result.scalar_one_or_none()
    if not driver:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Driver not found")
    return driver
