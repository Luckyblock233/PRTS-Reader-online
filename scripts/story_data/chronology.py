"""Project dated scene markers and reviewed evidence into navigable chapter anchors."""

import re


DATE = re.compile(
    r"(?P<year>[1-9][0-9]{2,3})\s*年"
    r"(?:\s*(?P<month>[0-9]{1,2})\s*月"
    r"(?:\s*(?P<day>[0-9]{1,2})\s*[日号]|\s*(?:上旬|中旬|下旬|初|中|末))?"
    r"|\s*(?:[春夏秋冬](?:季|天)?|初|中|末))?"
)
CALENDAR = re.compile(r"^(?:泰拉(?:历|纪元|纪年)\s*)?")
RANGE = re.compile(r"^\s*(?:[—–－~～-]+|至|到)\s*")
BARE_RANGE_START = re.compile(r"^([1-9][0-9]{2,3})(?=\s*[—–－~～至到-])")
CLOCK = re.compile(
    r"[0-9]{1,2}[:：][0-9]{2}(?::[0-9]{2})?(?:\s*[AP]\.?\s*M\.?)?(?:\s*[晴雨雪阴])?", re.I
)
TAGS = re.compile(r"<[^>]*>")
PANEL_BREAK = re.compile(r"</>|\\n|\n")
MONTH_DAYS = (31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31)


def plain_text(value):
    return TAGS.sub("", value).strip()


def date_parts(match):
    year = int(match["year"])
    month = int(match["month"]) if match["month"] else None
    day = int(match["day"]) if match["day"] else None
    if month is not None and not 1 <= month <= 12:
        return None
    if day is not None and not 1 <= day <= MONTH_DAYS[month - 1]:
        return None
    return year, month, day


def parse_date_stamp(text, *, location_stamp=False):
    text = CALENDAR.sub("", plain_text(text).rstrip("。"), count=1)
    text = BARE_RANGE_START.sub(r"\1年", text, count=1)
    start = DATE.match(text)
    if start is None or (parts := date_parts(start)) is None:
        return None
    year, month, day = parts
    tail = text[start.end() :]
    delimiter = RANGE.match(tail)
    end_year = year
    label = re.sub(r"\s+", "", start[0])
    if delimiter:
        end = DATE.match(tail[delimiter.end() :])
        if end is None or (end_parts := date_parts(end)) is None:
            return None
        end_year, end_month, end_day = end_parts
        if (end_year, end_month or 12, end_day or 31) < (year, month or 1, day or 1):
            return None
        label += "至" + re.sub(r"\s+", "", end[0])
        tail = tail[delimiter.end() + end.end() :]
    # Outside a location stamp, ordinary narration must be a standalone date or date and clock.
    suffix = tail.strip()
    if suffix and not CLOCK.fullmatch(suffix) and not (location_stamp and suffix[0] in "，,、。"):
        return None
    return {"year": year, "month": month, "day": day, "endYear": end_year, "label": label}


def chapter_chronology(chapter_id, lines, reviewed=()):
    entries = {}

    def record(date, line, reference=None):
        if date is None or date["label"] in entries:
            return
        item = {**date, "chapterId": chapter_id, "index": line["index"]}
        if reference:
            item["reference"] = reference
        entries[date["label"]] = item

    for line in lines:
        if not line["text"]:
            continue
        prop = str(line["raw"].get("prop") or "").lower()
        attrs = line["raw"].get("attributes") or {}
        if prop == "animtext" and attrs.get("name") == "group_location_stamp":
            for part in PANEL_BREAK.split(line["text"]):
                record(parse_date_stamp(part, location_stamp=True), line)
        elif line["kind"] == "narration" or prop in {"sticker", "subtitle"}:
            record(parse_date_stamp(line["text"]), line)

    for item in reviewed:
        matches = [line for line in lines if plain_text(line["text"]) == item["match"]]
        if len(matches) == 1:
            record(parse_date_stamp(item["date"]), matches[0], item.get("reference"))
    return list(entries.values())
