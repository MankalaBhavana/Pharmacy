"""Dynamic invoice-line extraction for GRN entry — CSV, plain text, PDF text layer and OCR.

No configuration or paid API: columns are discovered from header synonyms + fuzzy matching, and
(when headers are missing) from the shape of the data. Items are matched to the Drug Master by
fuzzy name. Everything is returned as an editable draft with per-line warnings.
"""
import calendar
import csv
import io
import re
from datetime import date, datetime
from difflib import SequenceMatcher, get_close_matches

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.errors import ValidationFailed
from app.models import Item

SYNONYMS: dict[str, list[str]] = {
    "item_name": ["item", "itemname", "description", "product", "productname", "particulars", "drug", "drugname",
                  "medicine", "medicinename", "name", "goods", "material", "brand", "brandname"],
    "batch_no": ["batch", "batchno", "batchnumber", "lot", "lotno", "batchlot"],
    "mfg_date": ["mfg", "mfgdate", "manufacturingdate", "mfd", "manufactured", "mfgdt"],
    "expiry_date": ["exp", "expiry", "expirydate", "expdate", "expirationdate", "expdt", "bestbefore", "useby"],
    "qty": ["qty", "quantity", "billedqty", "qtyrecd", "received", "recdqty", "units", "nos", "pack"],
    "free_qty": ["free", "freeqty", "bonus", "bonusqty", "fqty", "scheme", "freeunits"],
    "rate": ["rate", "ptr", "pts", "purchaserate", "unitrate", "cost", "price", "unitprice", "buyrate", "netrate"],
    "mrp": ["mrp", "maxretailprice", "retailprice", "mrpperunit"],
    "gst_rate": ["gst", "gstpct", "gstrate", "tax", "taxpct", "taxrate", "gstpercent", "igst", "vat"],
    "discount_pct": ["disc", "discount", "discpct", "discountpct", "dis", "discpercent"],
    "hsn": ["hsn", "hsncode", "hsnsac", "sac"],
}
NUMERIC = {"qty", "free_qty", "rate", "mrp", "gst_rate", "discount_pct"}


def _norm(h: str) -> str:
    return re.sub(r"[^a-z0-9]", "", h.lower())


def map_headers(headers: list[str], sample_rows: list[list[str]] | None = None) -> dict[int, str]:
    """column index -> canonical field. Exact synonym, then fuzzy, then content sniffing."""
    mapping: dict[int, str] = {}
    used: set[str] = set()
    norm = [_norm(h) for h in headers]
    flat = {syn: f for f, syns in SYNONYMS.items() for syn in syns}
    for i, h in enumerate(norm):  # exact
        f = flat.get(h)
        if f and f not in used:
            mapping[i], _ = f, used.add(f)
    for i, h in enumerate(norm):  # fuzzy
        if i in mapping or not h:
            continue
        m = get_close_matches(h, list(flat), n=1, cutoff=0.78)
        if m and flat[m[0]] not in used:
            mapping[i] = flat[m[0]]
            used.add(flat[m[0]])
        else:  # substring ("Batch No." / "Exp Date")
            for syn, f in flat.items():
                if len(syn) >= 3 and f not in used and (syn in h or (len(h) >= 4 and h in syn)):
                    mapping[i], _ = f, used.add(f)
                    break
    if sample_rows:  # content sniff for unnamed columns
        for i in range(len(headers)):
            if i in mapping:
                continue
            col = [r[i] for r in sample_rows if i < len(r) and r[i].strip()]
            if col and sum(parse_date(c) is not None for c in col) >= max(1, len(col) * 0.8):
                f = "expiry_date" if "expiry_date" not in used else ("mfg_date" if "mfg_date" not in used else None)
                if f:
                    mapping[i], _ = f, used.add(f)
    return mapping


_MONTHS = {m.lower(): i for i, m in enumerate(calendar.month_abbr) if m}


def parse_date(v: str | None) -> date | None:
    if not v:
        return None
    t = v.strip()
    if not t:
        return None
    m = re.fullmatch(r"(\d{1,2})\s*[/\-. ]\s*(\d{2}|\d{4})", t)  # MM/YY or MM/YYYY → end of month
    if m and 1 <= int(m[1]) <= 12:
        y = int(m[2]) + (2000 if len(m[2]) == 2 else 0)
        return date(y, int(m[1]), calendar.monthrange(y, int(m[1]))[1])
    m = re.fullmatch(r"([A-Za-z]{3})[a-z]*[\s\-/.,]*(\d{2}|\d{4})", t)  # Mar-27 / March 2027
    if m and m[1].lower() in _MONTHS:
        y = int(m[2]) + (2000 if len(m[2]) == 2 else 0)
        mo = _MONTHS[m[1].lower()]
        return date(y, mo, calendar.monthrange(y, mo)[1])
    for fmt in ("%Y-%m-%d", "%d-%m-%Y", "%d/%m/%Y", "%d.%m.%Y", "%d-%b-%Y", "%d %b %Y", "%d/%m/%y", "%d-%m-%y",
                "%d-%b-%y", "%Y/%m/%d"):
        try:
            return datetime.strptime(t, fmt).date()
        except ValueError:
            pass
    return None


def parse_num(v: str | None) -> float | None:
    if v is None:
        return None
    t = re.sub(r"[₹$,\s%]|rs\.?|inr", "", str(v).lower())
    try:
        return float(t)
    except ValueError:
        return None


def _normname(s: str) -> str:
    s = re.sub(r"\b(tab|tabs|tablet|tablets|cap|caps|capsule|inj|syp|syrup)\b\.?", " ", s.lower())
    return re.sub(r"[^a-z0-9]+", " ", s).strip()


def match_item(name: str, items: list[Item]) -> tuple[Item | None, float]:
    n = _normname(name)
    if not n:
        return None, 0.0
    best, score = None, 0.0
    for it in items:
        for cand in (f"{it.brand_name} {it.strength}", it.brand_name, f"{it.generic_name} {it.strength}", it.code):
            c = _normname(cand)
            sc = 1.0 if c == n else SequenceMatcher(None, n, c).ratio()
            if c and (c in n or n in c):
                sc = max(sc, 0.85)
            if sc > score:
                best, score = it, sc
    return (best, score) if score >= 0.6 else (None, score)


def _finish(rows: list[dict], items: list[Item]) -> list[dict]:
    out = []
    for r in rows:
        warn: list[str] = []
        it, score = match_item(r.get("item_name") or "", items)
        if it is None:
            warn.append("Item not matched to Drug Master — pick one")
        elif score < 0.85:
            warn.append(f"Item matched with low confidence ({score:.0%}) — verify")
        for need in ("batch_no", "expiry_date", "qty", "rate"):
            if r.get(need) in (None, ""):
                warn.append(f"Missing {need.replace('_', ' ')}")
        if r.get("mrp") in (None, "") and it is not None:
            r["mrp"] = float(it.default_mrp)
        r["item_id"] = it.id if it else None
        r["match_score"] = round(score, 2)
        r["gst_rate"] = r.get("gst_rate") if r.get("gst_rate") is not None else (float(it.gst_rate) if it else 12.0)
        r.setdefault("free_qty", 0)
        r.setdefault("discount_pct", 0)
        for k in ("free_qty", "discount_pct"):
            if r.get(k) is None:
                r[k] = 0
        r["warnings"] = warn
        out.append(r)
    return out


def _rows_to_records(headers: list[str], rows: list[list[str]]) -> list[dict]:
    mapping = map_headers(headers, rows[:20])
    if "item_name" not in mapping.values():
        raise ValidationFailed("Could not find an item/description column in the file")
    recs = []
    for row in rows:
        if not any(c.strip() for c in row):
            continue
        rec: dict = {}
        for i, f in mapping.items():
            raw = row[i].strip() if i < len(row) else ""
            if f in ("expiry_date", "mfg_date"):
                d = parse_date(raw)
                rec[f] = d.isoformat() if d else None
            elif f in NUMERIC:
                rec[f] = parse_num(raw)
            else:
                rec[f] = raw or None
        if not rec.get("item_name") or re.fullmatch(r"(?i)\s*(total|sub\s*total|grand total).*", rec["item_name"]):
            continue
        for k in ("qty", "free_qty"):
            if rec.get(k) is not None:
                rec[k] = int(rec[k])
        recs.append(rec)
    return recs


def parse_csv_text(text: str, items: list[Item]) -> list[dict]:
    text = text.lstrip("﻿")
    try:
        dialect = csv.Sniffer().sniff(text[:4096], delimiters=",;\t|")
    except csv.Error:
        dialect = csv.excel
    table = [r for r in csv.reader(io.StringIO(text), dialect) if any(c.strip() for c in r)]
    if len(table) < 2:
        raise ValidationFailed("File has no data rows")
    return _finish(_rows_to_records(table[0], table[1:]), items)


_DATE_TOKEN = re.compile(r"(?<![\d.])(?:\d{1,2}[/\-]\d{2,4}|\d{1,2}[/\-]\d{1,2}[/\-]\d{2,4}|[A-Za-z]{3}[\-/ ]\d{2,4})(?![\d.])")
_NUM_TOKEN = re.compile(r"[₹\d.,%]+")
_BATCH_TOKEN = re.compile(r"(?=.*\d)(?=.*[A-Za-z])[A-Za-z0-9\-/]{3,15}")


def parse_free_text(text: str, items: list[Item]) -> list[dict]:
    """OCR / unstructured text. Table-like (header found) → column mapping; otherwise per-line heuristics."""
    lines = [l.rstrip() for l in text.splitlines() if l.strip()]
    split = lambda l: [c.strip() for c in re.split(r"\s{2,}|\t|\|", l.strip()) if c.strip()]
    for idx, l in enumerate(lines[:40]):  # find a header row
        cells = split(l)
        if len(cells) >= 4 and len(map_headers(cells)) >= 4:
            body = [split(x) for x in lines[idx + 1:]]
            try:
                return _finish(_rows_to_records(cells, [r for r in body if len(r) >= 3]), items)
            except ValidationFailed:
                break
    recs = []
    for l in lines:
        dates = _DATE_TOKEN.findall(l)
        if not dates:
            continue
        exp = None
        for d in dates:
            pd = parse_date(d)
            if pd and (exp is None or pd > exp):
                exp = pd
        toks = _DATE_TOKEN.sub(" ", l).split()
        if len(toks) > 2 and re.fullmatch(r"\d{1,3}[.)]?", toks[0]) and not _NUM_TOKEN.fullmatch(toks[1]):
            toks = toks[1:]  # serial number column
        ts = len(toks)  # start of the trailing run of numeric tokens
        while ts > 1 and _NUM_TOKEN.fullmatch(toks[ts - 1]) and parse_num(toks[ts - 1]) is not None:
            ts -= 1
        cands = [i for i in range(1, ts) if _BATCH_TOKEN.fullmatch(toks[i])]
        bi = cands[-1] if cands else None
        batch = toks[bi] if bi is not None else None
        name = " ".join(toks[: bi if bi is not None else ts]).strip(" -:.")
        nums = [parse_num(t) for t in toks[ts:]]
        rec = {"item_name": name, "batch_no": batch, "expiry_date": exp.isoformat() if exp else None}
        if len(nums) >= 4:
            rec.update(qty=int(nums[0]), free_qty=int(nums[1]), rate=nums[2], mrp=nums[3])
            if len(nums) >= 5:
                rec["gst_rate"] = nums[4]
        elif len(nums) == 3:
            rec.update(qty=int(nums[0]), rate=nums[1], mrp=nums[2])
        elif len(nums) == 2:
            rec.update(qty=int(nums[0]), rate=nums[1])
        if name and rec.get("qty"):
            recs.append(rec)
    if not recs:
        raise ValidationFailed("No invoice lines could be recognised in the document text")
    return _finish(recs, items)


def extract_text(filename: str, data: bytes) -> tuple[str, str]:
    """Return (text, source) where source is CSV or OCR."""
    name = filename.lower()
    if name.endswith((".csv", ".tsv", ".txt")):
        return data.decode("utf-8-sig", errors="replace"), "CSV"
    if name.endswith(".pdf"):
        from pypdf import PdfReader
        text = "\n".join((p.extract_text() or "") for p in PdfReader(io.BytesIO(data)).pages)
        if text.strip():
            return text, "OCR"
        raise ValidationFailed("PDF has no text layer (scanned). Upload it as an image so local OCR can read it.")
    if name.endswith((".png", ".jpg", ".jpeg", ".tif", ".tiff", ".bmp", ".webp")):
        try:
            import pytesseract
            from PIL import Image
            return pytesseract.image_to_string(Image.open(io.BytesIO(data)), config="--psm 6"), "OCR"
        except Exception as e:  # missing binary / libs
            raise ValidationFailed(
                "Local OCR is unavailable (install the free Tesseract engine and `pytesseract`). "
                f"Detail: {type(e).__name__}"
            ) from e
    raise ValidationFailed("Unsupported file type. Use CSV, TXT, PDF or an image (PNG/JPG).")


def extract_lines(s: Session, filename: str, data: bytes) -> tuple[list[dict], str]:
    text, source = extract_text(filename, data)
    items = list(s.scalars(select(Item).where(Item.is_active.is_(True))))
    looks_csv = filename.lower().endswith((".csv", ".tsv")) or (
        source == "CSV" and text.count(",") + text.count(";") + text.count("\t") >= text.count("\n"))
    try:
        rows = parse_csv_text(text, items) if looks_csv else parse_free_text(text, items)
    except ValidationFailed:
        if looks_csv:
            raise
        rows = parse_free_text(text, items)
    return rows, source
