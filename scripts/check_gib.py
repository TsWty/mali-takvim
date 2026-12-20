"""
GİB Duyurularını ve Vergi Takvimi sayfasını kontrol ederek
olası süre uzatımlarını tespit eden yardımcı script.
Standart kütüphane kullanır (ek paket gerektirmez).
"""

import json
import re
import urllib.request
from datetime import datetime, timezone, timedelta
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUTPUT_FILE = ROOT / "gib-uzatmalar.json"
GIB_ANNOUNCEMENTS_URL = "https://www.gib.gov.tr/duyurular"

KEYWORDS = [
    "uzat",
    "süre",
    "beyanname",
    "kdv",
    "muhtasar",
    "geçici vergi",
    "gelir vergisi",
    "kurumlar vergisi",
    "e-defter",
    "berat",
]


def fetch_html(url: str, timeout: int = 15) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "Mozilla/5.0 (compatible; MaliTakvimBot/1.0)"
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return resp.read().decode("utf-8", errors="replace")


def extract_relevant_headlines(html: str) -> list[str]:
    # Basit link/başlık metni ayıklama
    texts = re.findall(r">([^<]{15,220})<", html)
    matches = []
    seen = set()
    for raw in texts:
        clean = " ".join(raw.split())
        lower = clean.lower()
        if "uzat" in lower and any(k in lower for k in KEYWORDS[2:]):
            if clean not in seen:
                seen.add(clean)
                matches.append(clean)
    return matches[:10]


def main() -> None:
    tr_tz = timezone(timedelta(hours=3))
    now_iso = datetime.now(tr_tz).isoformat(timespec="seconds")

    existing = {"updatedAt": now_iso, "source": "GİB Kontrol", "extensions": [], "recentNotices": []}
    if OUTPUT_FILE.exists():
        try:
            existing = json.loads(OUTPUT_FILE.read_text(encoding="utf-8"))
        except Exception:
            pass

    notices = []
    status_note = "GİB duyuru kontrolü tamamlandı"
    try:
        html = fetch_html(GIB_ANNOUNCEMENTS_URL)
        notices = extract_relevant_headlines(html)
    except Exception as exc:
        status_note = f"GİB erişim uyarısı: {type(exc).__name__}"

    payload = {
        "updatedAt": now_iso,
        "source": status_note,
        "extensions": existing.get("extensions", []),
        "recentNotices": notices,
    }

    OUTPUT_FILE.write_text(json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    print(f"Güncellendi: {OUTPUT_FILE} | Bulunan uzatma duyurusu: {len(notices)}")


if __name__ == "__main__":
    main()
