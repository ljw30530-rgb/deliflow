"""
차량 엑셀/CSV 업로드 파서.

컬럼:
  필수: 차량명, 차량번호
  선택: 적재량(kg), 냉장여부, 운행시작, 운행종료
"""

import csv
import io
from dataclasses import dataclass, field
from datetime import time
from typing import Any

import openpyxl

_ALIASES: dict[str, str] = {
    "차량명": "차량명", "차량이름": "차량명", "name": "차량명",
    "차량번호": "차량번호", "번호판": "차량번호", "license_plate": "차량번호",
    "적재량": "적재량", "적재량(kg)": "적재량", "용량": "적재량", "capacity": "적재량",
    "냉장여부": "냉장여부", "냉장": "냉장여부",
    "운행시작": "운행시작", "시작시간": "운행시작", "available_from": "운행시작",
    "운행종료": "운행종료", "종료시간": "운행종료", "available_until": "운행종료",
}

REQUIRED = {"차량명", "차량번호"}


@dataclass
class ParsedVehicle:
    name: str
    license_plate: str
    capacity_kg: float = 1000.0
    is_refrigerated: bool = False
    available_from: time = field(default_factory=lambda: time(8, 0))
    available_until: time = field(default_factory=lambda: time(20, 0))


@dataclass
class UploadResult:
    parsed: list[ParsedVehicle] = field(default_factory=list)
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
            key = str(raw_key).strip().lower().replace(" ", "").replace("(", "").replace(")", "")
            normalized = _ALIASES.get(key) or _ALIASES.get(str(raw_key).strip(), "")
            if normalized:
                row[normalized] = val

        missing = [c for c in REQUIRED if not row.get(c) or str(row[c]).strip() == ""]
        if missing:
            result.errors.append({"row": i, "reason": f"필수 항목 누락: {', '.join(missing)}"})
            continue

        try:
            result.parsed.append(ParsedVehicle(
                name=str(row["차량명"]).strip(),
                license_plate=str(row["차량번호"]).strip(),
                capacity_kg=_parse_float(row.get("적재량"), 1000.0),
                is_refrigerated=_parse_bool(row.get("냉장여부")),
                available_from=_parse_time(row.get("운행시작"), i) or time(8, 0),
                available_until=_parse_time(row.get("운행종료"), i) or time(20, 0),
            ))
        except ValueError as e:
            result.errors.append({"row": i, "reason": str(e)})

    return result


def build_template() -> bytes:
    from openpyxl.styles import Font, PatternFill
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "차량 업로드"
    headers = ["차량명", "차량번호", "적재량(kg)", "냉장여부", "운행시작", "운행종료"]
    ws.append(headers)
    fill = PatternFill(start_color="4472C4", end_color="4472C4", fill_type="solid")
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = fill
    ws.append(["1톤 냉장차", "서울 12가 3456", "1000", "O", "08:00", "20:00"])
    ws.append(["2.5톤 일반차", "경기 34나 5678", "2500", "X", "07:00", "19:00"])
    for col, w in zip(ws.columns, [18, 18, 12, 10, 10, 10]):
        ws.column_dimensions[col[0].column_letter].width = w
    buf = io.BytesIO()
    wb.save(buf)
    return buf.getvalue()


def _parse_float(val: Any, default: float) -> float:
    if val is None or str(val).strip() == "":
        return default
    try:
        return float(str(val))
    except Exception:
        return default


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
