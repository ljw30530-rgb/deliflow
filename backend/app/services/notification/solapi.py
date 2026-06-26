"""
Solapi API 클라이언트.
카카오 알림톡 발송 + SMS 자동 폴백을 단일 API 호출로 처리.

Docs: https://docs.solapi.com/api-reference/messages
Auth: HMAC-SHA256 (apiKey + date + salt → signature)
"""

import hashlib
import hmac
import uuid
from dataclasses import dataclass
from datetime import datetime, timezone

import httpx

from app.config import settings

_BASE_URL = "https://api.solapi.com"
_SEND_URL = f"{_BASE_URL}/messages/v4/send-many/detail"


@dataclass
class SolapiMessage:
    to: str                    # 수신번호
    driver_name: str           # 알림톡 변수
    dispatch_date: str         # 알림톡 변수 (YYYY-MM-DD)
    waypoint_count: int        # 알림톡 변수
    driver_link: str           # 알림톡 변수


@dataclass
class SendResult:
    to: str
    success: bool
    channel: str | None = None  # "kakao" | "sms"
    message_id: str | None = None
    error: str | None = None


async def send_messages(messages: list[SolapiMessage]) -> list[SendResult]:
    """여러 기사에게 알림톡(+SMS 폴백) 일괄 발송."""
    if not messages:
        return []

    import os
    print(f"[SOLAPI] settings.API_KEY len={len(settings.SOLAPI_API_KEY)}, os.environ len={len(os.environ.get('SOLAPI_API_KEY', ''))}")
    if not settings.SOLAPI_API_KEY or not settings.SOLAPI_API_SECRET:
        # API 키 미설정 시 dry-run (개발 환경)
        return [
            SendResult(to=m.to, success=True, channel="dry-run", message_id=f"dry-{i}")
            for i, m in enumerate(messages)
        ]

    payload = {"messages": [_build_payload(m) for m in messages]}
    headers = {"Authorization": _make_auth_header(), "Content-Type": "application/json"}

    async with httpx.AsyncClient(timeout=15.0) as client:
        try:
            resp = await client.post(_SEND_URL, json=payload, headers=headers)
            resp.raise_for_status()
            data = resp.json()
        except httpx.HTTPStatusError as e:
            error_msg = f"Solapi HTTP {e.response.status_code}: {e.response.text[:200]}"
            return [SendResult(to=m.to, success=False, error=error_msg) for m in messages]
        except httpx.RequestError as e:
            error_msg = f"네트워크 오류: {e}"
            return [SendResult(to=m.to, success=False, error=error_msg) for m in messages]

    print(f"[SOLAPI] response keys: {list(data.keys())}, data: {str(data)[:500]}")
    return _parse_results(messages, data)


# ── 페이로드 구성 ─────────────────────────────────────────────────────────

def _build_payload(msg: SolapiMessage) -> dict:
    phone = _normalize_phone(msg.to)
    sms_text = (
        f"[Deliflow] {msg.driver_name}님 오늘({msg.dispatch_date}) "
        f"배송 {msg.waypoint_count}건\n"
        f"링크: {msg.driver_link}\n(당일 만료)"
    )

    payload: dict = {
        "to": phone,
        "from": settings.SOLAPI_SENDER_PHONE,
    }

    if settings.SOLAPI_KAKAO_PF_ID and settings.SOLAPI_KAKAO_TEMPLATE_ID:
        # 알림톡 + SMS 자동 폴백
        payload["type"] = "ATA"
        payload["kakaoOptions"] = {
            "pfId": settings.SOLAPI_KAKAO_PF_ID,
            "templateId": settings.SOLAPI_KAKAO_TEMPLATE_ID,
            "variables": {
                "#{이름}": msg.driver_name,
                "#{날짜}": msg.dispatch_date,
                "#{건수}": str(msg.waypoint_count),
                "#{링크}": msg.driver_link,
            },
            "disableSms": False,        # 알림톡 실패 시 SMS로 자동 폴백
            "smsOptions": {
                "type": "LMS" if len(sms_text.encode("euc-kr", errors="ignore")) > 90 else "SMS",
                "content": sms_text,
            },
        }
    else:
        # 알림톡 미설정 → SMS 직접 발송
        payload["type"] = "LMS"
        payload["text"] = sms_text

    return payload


def _normalize_phone(phone: str) -> str:
    """010-1234-5678 → 01012345678"""
    return phone.replace("-", "").replace(" ", "")


# ── 응답 파싱 ─────────────────────────────────────────────────────────────

def _parse_results(messages: list[SolapiMessage], data: dict) -> list[SendResult]:
    """Solapi 응답 → SendResult 리스트. 순서 보장 (messages 순서 기준)."""
    result_list = data.get("resultList", [])
    results: list[SendResult] = []

    for i, msg in enumerate(messages):
        if i >= len(result_list):
            results.append(SendResult(to=msg.to, success=False, error="응답 없음"))
            continue

        r = result_list[i]
        status = r.get("status", "")
        success = status in ("PENDING", "SENDING", "COMPLETE", "SENT")
        channel = _detect_channel(r)

        results.append(SendResult(
            to=msg.to,
            success=success,
            channel=channel,
            message_id=r.get("messageId"),
            error=None if success else r.get("reason", status),
        ))

    return results


def _detect_channel(result: dict) -> str:
    msg_type = result.get("type", "")
    if msg_type in ("ATA", "CTA"):
        return "kakao"
    return "sms"


# ── HMAC 인증 헤더 ────────────────────────────────────────────────────────

def _make_auth_header() -> str:
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z")
    salt = uuid.uuid4().hex
    signature = hmac.new(
        settings.SOLAPI_API_SECRET.encode(),
        (now + salt).encode(),
        hashlib.sha256,
    ).hexdigest()
    return f"HMAC-SHA256 apiKey={settings.SOLAPI_API_KEY}, date={now}, salt={salt}, signature={signature}"
