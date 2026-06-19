"""
기사 엑셀/CSV 업로드 파서.

컬럼:
  필수: 이름, 연락처
  선택: 근무시작, 근무종료
"""

import csv
import io
from dataclasses import dataclass, field
from datetime import time
from typing import Any

import openpyxl

_ALIASES: dict[str, str] = {
    "이름": "이름", "기사명": "이름", "성명": "이름", "name": "이름",
    "연락처": "연락처", "전화번호": "연락처", "휴대폰": "연락처", "phone": "연락처",
    "근무시작": "근무시작", "출근시간": "근무시작", "work_start": "근무시작",
    "근무종료": "근무종료", "퇴근시간": "근무종료", "work_end": "근무종료",
}

REQUIRED = {"이름", "연락처"}


@dataclass
class ParsedDriver:
    name: str
    phone: str
    work_start: time = field(default_factory=lambda: time(8, 0))
    work_end: time = field(default_factory=lambda: time(18, 0))


@dataclass
class UploadResult:
    parsed: list[ParsedDriver] = field(default_factory=list)
    errors: list[dict] = field(default_factory=list)


def parse_file(filename: str, content: bytes) -> UploadResult:
    ext = filename.rsplit(".", 1)[-1].lower()
    if ext in ("xlsx", "xls"):
        rows = _read_xlsx(content)
    elif ext == "csv":
        rows = _read_csv(content)
    else:
        raise ValueError(f"지원하지 않는 파일 형식: .{ext}")
    return _parse_rows(rows)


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
    text = content.decode("utf-8-sig")
    return [dict(row) for row in csv.DictReader(io.StringIO(text))]


def _parse_rows(rows: list[dict[str, Any]]) -> UploadResult:
    result = UploadResult()
    for i, raw in enumerate(rows, start=2):
        if not any(v for v in raw.values() if v is not None and str(v).strip()):
            continue
        row: dict[str, Any] = {}
        for raw_key, val in raw.items():
            normalized = _ALIASES.get(str(raw_key).strip(), "") or _ALIASES.get(str(raw_key).strip().lower(), "")
            if normalized:
                row[normalized] = val

        missing = [c for c in REQUIRED if not row.get(c) or str(row[c]).strip() == ""]
        if missing:
            result.errors.append({"row": i, "reason": f"필수 항목 누락: {', '.join(missing)}"})
            continue

        try:
            result.parsed.append(ParsedDriver(
                name=str(row["이름"]).strip(),
                phone=str(row["연락처"]).strip(),
                work_start=_parse_time(row.get("근무시작"), i) or time(8, 0),
                work_end=_parse_time(row.get("근무종료"), i) or time(18, 0),
            ))
        except ValueError as e:
            result.errors.append({"row": i, "reason": str(e)})

    return result


def build_template() -> bytes:
    from openpyxl.styles import Font, PatternFill
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "기사 업로드"
    headers = ["이름", "연락처", "근무시작", "근무종료"]
    ws.append(headers)
    fill = PatternFill(start_color="4472C4", end_color="4472C4", fill_type="solid")
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = fill
    ws.append(["홍길동", "010-1234-5678", "08:00", "18:00"])
    ws.append(["김철수", "010-9876-5432", "07:00", "17:00"])
    for col, w in zip(ws.columns, [14, 16, 10, 10]):
        ws.column_dimensions[col[0].column_letter].width = w
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _parse_bool(val: Any) -> bool:
    if val is None:
        return False
    return str(val).strip().upper() in ("O", "Y", "YES", "TRUE", "1", "예")


def _parse_time(val: Any, row: int) -> time | None:
    if val is None or str(val).strip() == "":
        return None
    s = str(val).strip().replace("시", ":").replace("분", "").replace(" ", "")
    if s.isdigit() and len(s) == 4:
        s = f"{s[:2]}:{s[2:]}"
    try:
        parts = s.split(":")
        return time(int(parts[0]), int(parts[1]))
    except Exception:
        raise ValueError(f"시간 형식 오류 (HH:MM): '{val}'")
