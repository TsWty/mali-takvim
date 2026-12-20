"""
GİB resmi alt sitelerini (e-Defter, e-Belge) ve Google Haberler TR RSS akışını
kontrol ederek olası süre uzatımı duyurularını gib-uzatmalar.json dosyasına işler.
Sadece Python standart kütüphanesi kullanır (ek paket gerektirmez).
"""

import html as html_lib
import json
import re
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTPUT_FILE = ROOT / "gib-uzatmalar.json"

EDEFTER_URL = "https://www.edefter.gov.tr/duyurular.html"
EBELGE_URL = "https://ebelge.gib.gov.tr/duyurular.html"
GNEWS_RSS_URL = (
    "https://news.google.com/rss/search?"
    "q=G%C4%B0B+uzat%C4%B1ld%C4%B1+(KDV+OR+muhtasar+OR+%22ge%C3%A7ici+vergi%22+OR+%22e-defter%22+OR+beyanname)+when:14d"
    "&hl=tr&gl=TR&ceid=TR:tr"
)

USER_AGENT = "Mozilla/5.0 (compatible; MaliTakvimBot/2.0; +https://github.com/TsWty/mali-takvim)"


def fetch_text(url: str, timeout: int = 15) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace")


def clean_text(raw: str) -> str:
    unescaped = html_lib.unescape(raw)
    stripped = re.sub(r"<[^>]+>", " ", unescaped)
    return " ".join(stripped.split())


def extract_html_notices(content: str, base_url: str, source_name: str, keywords: tuple[str, ...]) -> list[dict]:
    notices: list[dict] = []
    # Anchor link başlıklarını yakala
    anchors = re.findall(r'<a[^>]+href=["\']([^"\']+)["\'][^>]*>(.*?)</a>', content, flags=re.I | re.S)
    for href, inner in anchors:
        title = clean_text(inner)
        if len(title) < 18 or len(title) > 220:
            continue
        low = title.lower()
        if any(k in low for k in ("uzat", "süre")) and any(k in low for k in keywords):
            url = href
            if url.startswith("/"):
                origin = re.match(r"^(https?://[^/]+)", base_url)
                if origin:
                    url = origin.group(1) + url
            elif not url.startswith("http"):
                url = base_url
            notices.append({
                "title": title,
                "source": source_name,
                "url": url,
                "publishedAt": "",
            })
    return notices[:6]


def parse_gnews_rss(xml_text: str) -> list[dict]:
    notices: list[dict] = []
    root = ET.fromstring(xml_text)
    for item in root.findall("./channel/item"):
        title = clean_text(item.findtext("title") or "")
        link = (item.findtext("link") or "").strip()
        pub_date = (item.findtext("pubDate") or "").strip()
        if not title:
            continue
        notices.append({
            "title": title,
            "source": "GİB Haber Akışı",
            "url": link,
            "publishedAt": pub_date,
        })
    return notices[:6]


def main() -> None:
    tr_tz = timezone(timedelta(hours=3))
    now_iso = datetime.now(tr_tz).isoformat(timespec="seconds")

    existing = {"extensions": [], "recentNotices": []}
    if OUTPUT_FILE.exists():
        try:
            existing = json.loads(OUTPUT_FILE.read_text(encoding="utf-8"))
        except Exception:
            pass

    collected: list[dict] = []
    checked_sources: dict[str, str] = {}

    # 1. e-Defter Resmi Duyurular
    try:
        html_edef = fetch_text(EDEFTER_URL)
        found = extract_html_notices(html_edef, EDEFTER_URL, "e-Defter.gov.tr", ("berat", "defter", "süre", "yükle"))
        collected.extend(found)
        checked_sources["edefter"] = "ok"
    except Exception as exc:
        checked_sources["edefter"] = f"error:{type(exc).__name__}"

    # 2. e-Belge Resmi Duyurular
    try:
        html_ebelge = fetch_text(EBELGE_URL)
        found = extract_html_notices(html_ebelge, EBELGE_URL, "eBelge GİB", ("fatura", "defter", "belge", "arşiv", "irsaliye"))
        collected.extend(found)
        checked_sources["ebelge"] = "ok"
    except Exception as exc:
        checked_sources["ebelge"] = f"error:{type(exc).__name__}"

    # 3. Google Haberler TR — Son 14 Gün GİB Uzatma Haberleri
    try:
        rss_xml = fetch_text(GNEWS_RSS_URL)
        found = parse_gnews_rss(rss_xml)
        collected.extend(found)
        checked_sources["newsRss"] = "ok"
    except Exception as exc:
        checked_sources["newsRss"] = f"error:{type(exc).__name__}"

    # Yinelenenleri temizle
    deduped: list[dict] = []
    seen: set[str] = set()
    for n in collected:
        key = n["title"].lower()[:90]
        if key in seen:
            continue
        seen.add(key)
        deduped.append(n)

    payload = {
        "updatedAt": now_iso,
        "source": "e-Defter.gov.tr · eBelge GİB · Haber Akışı",
        "checkedSources": checked_sources,
        "extensions": existing.get("extensions", []),
        "recentNotices": deduped[:10],
    }

    OUTPUT_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Güncellendi: {OUTPUT_FILE} | Duyuru sayısı: {len(payload['recentNotices'])} | Kaynaklar: {checked_sources}")


if __name__ == "__main__":
    main()
