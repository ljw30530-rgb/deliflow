from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    DATABASE_URL: str = "postgresql+asyncpg://postgres:password@localhost:5432/deliflow"
    SECRET_KEY: str = "change-this"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # 카카오 지도 REST API (주소→좌표 변환)
    KAKAO_REST_API_KEY: str = ""

    # Solapi (카카오 알림톡 + SMS 통합 게이트웨이)
    SOLAPI_API_KEY: str = ""
    SOLAPI_API_SECRET: str = ""
    SOLAPI_SENDER_PHONE: str = ""   # 발신번호 (등록된 번호)
    SOLAPI_KAKAO_PF_ID: str = ""    # 카카오채널 pfId (KA01PF...)
    SOLAPI_KAKAO_TEMPLATE_ID: str = ""  # 알림톡 템플릿 코드

    # 기사 링크 기본 URL (프론트엔드 배포 URL)
    DRIVER_LINK_BASE_URL: str = "http://localhost:3000/d"

    class Config:
        env_file = ".env"


settings = Settings()
