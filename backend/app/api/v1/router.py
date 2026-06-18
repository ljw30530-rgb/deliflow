from fastapi import APIRouter

from app.api.v1.endpoints import auth, companies, dispatch, driver_mobile, drivers, vehicles, waypoints

router = APIRouter(prefix="/api/v1")

router.include_router(auth.router)
router.include_router(companies.router)
router.include_router(vehicles.router)
router.include_router(drivers.router)
router.include_router(waypoints.router)
router.include_router(dispatch.router)
router.include_router(driver_mobile.router)
