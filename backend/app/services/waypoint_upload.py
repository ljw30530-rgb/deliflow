"""
엑셀/CSV 파일을 파싱해서 Waypoint 리스트로 변환하는 서비스.

지원 컬럼 (헤더 행 필수):
  필수: 거래처명, 주소
  선택: 납품시작, 납품마감, 하역시간, 냉장여부, 검수여부, 반품회수, 하역위치, 특이사항, 메모
"""

import csv
import io
import uuid
from dataclasses import dataclass, field
from datetime import time
from typing import Any

import openpyxl

# 컬럼 별칭 — 사용자가 약간 다르게 써도 인식
_ALIASES: dict[str, str] = {
    "거래처명": "거래처명", "거래처": "거래처명", "업체명": "거래처명", "이름": "거래처명", "name": "거래처명",
    "주소": "주소", "address": "주소",
    "납품시작": "납품시작", "납품시작시간": "납품시작", "시작시간": "납품시작",
    "납품마감": "납품마감", "납품마감시간": "납품마감", "마감시간": "납품마감",
    "하역시간": "하역시간", "하역시간(분)": "하역시간", "서비스시간": "하역시간",
    "냉장여부": "냉장여부", "냉장": "냉장여부",
    "검수여부": "검수여부", "검수": "검수여부",
    "반품회수": "반품회수", "반품회수여부": "반품회수", "반품": "반품회수",
    "하역위치": "하역위치",
    "특이사항": "특이사항",
    "메모": "메모", "비고": "메모", "notes": "메모",
}

REQUIRED = {"거래처명", "주소"}


@dataclass
class ParsedWaypoint:
    name: str
    address: str
    time_window_start: time | None = None
    time_window_end: time | None = None
    service_time_minutes: int = 15
    notes: str | None = None
    requires_refrigeration: bool = False
    requires_inspection: bool = False
    requires_return_pickup: bool = False
    unloading_location: str | None = None
    special_notes: str | None = None


@dataclass
class UploadResult:
    parsed: list[ParsedWaypoint] = field(default_factory=list)
    errors: list[dict] = field(default_factory=list)


def parse_file(filename: str, content: bytes) -> UploadResult:
    ext = filename.rsplit(".", 1)[-1].lower()
    if ext in ("xlsx", "xls"):
        rows = _read_xlsx(content)
    elif ext == "csv":
        rows = _read_csv(content)
    else:
        raise ValueError(f"지원하지 않는 파일 형식입니다: .{ext} (xlsx, csv만 가능)")

    return _parse_rows(rows)


# ── 파일 읽기 ──────────────────────────────────────────────────────────────

def _read_xlsx(content: bytes) -> list[dict[str, Any]]:
    wb = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
    ws = wb.active
    rows = list(ws.iter_rows(values_only=True))
    wb.close()

    if not rows:
        return []

    headers = [str(h).strip() if h is not None else "" for h in rows[0]]
    return [dict(zip(headers, row)) for row in rows[1:]]


def _read_csv(content: bytes) -> list[dict[str, Any]]:
    text = content.decode("utf-8-sig")  # BOM 처리
    reader = csv.DictReader(io.StringIO(text))
    return [dict(row) for row in reader]


# ── 파싱 & 검증 ───────────────────────────────────────────────────────────

def _parse_rows(rows: list[dict[str, Any]]) -> UploadResult:
    result = UploadResult()

    for i, raw in enumerate(rows, start=2):  # 2행부터 (1행 = 헤더)
        # 빈 행 스킵
        values = [v for v in raw.values() if v is not None and str(v).strip()]
        if not values:
            continue

        # 헤더 정규화
        row: dict[str, Any] = {}
        for raw_key, val in raw.items():
            normalized = _ALIASES.get(str(raw_key).strip().lower().replace(" ", ""), "")
            if not normalized:
                normalized = _ALIASES.get(str(raw_key).strip(), "")
            if normalized:
                row[normalized] = val

        # 필수 컬럼 체크
        missing = [col for col in REQUIRED if not row.get(col) or str(row[col]).strip() == ""]
        if missing:
            result.errors.append({"row": i, "reason": f"필수 항목 누락: {', '.join(missing)}"})
            continue

        try:
            wp = ParsedWaypoint(
                name=str(row["거래처명"]).strip(),
                address=str(row["주소"]).strip(),
                time_window_start=_parse_time(row.get("납품시작"), i),
                time_window_end=_parse_time(row.get("납품마감"), i),
                service_time_minutes=_parse_int(row.get("하역시간"), default=15),
                notes=_str_or_none(row.get("메모")),
                requires_refrigeration=_parse_bool(row.get("냉장여부")),
                requires_inspection=_parse_bool(row.get("검수여부")),
                requires_return_pickup=_parse_bool(row.get("반품회수")),
                unloading_location=_str_or_none(row.get("하역위치")),
                special_notes=_str_or_none(row.get("특이사항")),
            )
            result.parsed.append(wp)
        except ValueError as e:
            result.errors.append({"row": i, "reason": str(e)})

    return result


# ── 타입 변환 헬퍼 ─────────────────────────────────────────────────────────

def _parse_time(val: Any, row: int) -> time | None:
    if val is None or str(val).strip() == "":
        return None
    s = str(val).strip().replace("시", ":").replace("분", "").replace(" ", "")
    # 숫자만 있는 경우 (0900 → 09:00)
    if s.isdigit() and len(s) == 4:
        s = f"{s[:2]}:{s[2:]}"
    try:
        parts = s.split(":")
        return time(int(parts[0]), int(parts[1]))
    except Exception:
        raise ValueError(f"시간 형식 오류 (HH:MM 이어야 함): '{val}'")


def _parse_bool(val: Any) -> bool:
    if val is None:
        return False
    return str(val).strip().upper() in ("O", "Y", "YES", "TRUE", "1", "예", "오")


def _parse_int(val: Any, default: int) -> int:
    if val is None or str(val).strip() == "":
        return default
    try:
        return int(float(str(val)))
    except Exception:
        return default


def _str_or_none(val: Any) -> str | None:
    if val is None:
        return None
    s = str(val).strip()
    return s if s else None


# ── 템플릿 생성 ───────────────────────────────────────────────────────────

def build_template() -> bytes:
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "배송지 업로드"

    headers = [
        "거래처명", "주소", "납품시작", "납품마감",
        "하역시간", "냉장여부", "검수여부", "반품회수",
        "하역위치", "특이사항", "메모",
    ]
    ws.append(headers)

    # 헤더 스타일
    from openpyxl.styles import Font, PatternFill
    header_fill = PatternFill(start_color="4472C4", end_color="4472C4", fill_type="solid")
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = header_fill

    # 예시 행
    ws.append([
        "서울 물류센터", "서울시 강남구 테헤란로 123", "09:00", "12:00",
        "20", "O", "X", "X",
        "1층 하역장", "", "사전 연락 필요",
    ])
    ws.append([
        "부산 대리점", "부산시 해운대구 센텀로 45", "14:00", "17:00",
        "15", "X", "O", "X",
        "지하 주차장", "도착 10분 전 연락", "",
    ])

    # 컬럼 너비
    col_widths = [18, 35, 10, 10, 10, 8, 8, 8, 20, 20, 20]
    for col, width in zip(ws.columns, col_widths):
        ws.column_dimensions[col[0].column_letter].width = width

    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()
