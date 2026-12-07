"""Strategy-Karteikarten aus der CSV in die App übernehmen.

Liest „05_Strategy Kopie/Strategy_Flashcards.csv“ (Spalten: Vorderseite, Rückseite, Deck) und schreibt
content/subjects/strategy/cards/flashcards.json als Deck „Key Frameworks“. Die Vorderseite beginnt mit „[NN Thema]“; NN ist die
Vorlesung des Kurses, daraus wird das App-Kapitel (f1–f9). Die ids hängen an der Frage, nicht an der
Zeile: Neu ordnen der CSV lässt den Lernstand stehen, eine umformulierte Frage zählt als neue Karte.

Aufruf:  python3 scripts/import_strategy_flashcards.py
"""

import csv
import hashlib
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "05_Strategy Kopie" / "Strategy_Flashcards.csv"
OUT = ROOT / "content" / "subjects" / "strategy" / "cards" / "flashcards.json"
DECK = "Key Frameworks"  # eigene Kachel im Training, getrennt von den übrigen Karten

# Vorlesung des Kurses → Kapitel der App. Vorlesungen ohne eigenes Kapitel gehen ins nächstliegende.
BY_LECTURE = {
    "01": "f1",  # Strategy and organization
    "02": "f2",  # Decision-making biases
    "03": "f3",  # Industries and markets (Teile → f4, s. u.)
    "04": "f5",  # Internal analysis
    "05": "f6",  # Business strategy (Teile → f7, s. u.)
    "06": "f8",  # Identity and positioning
    "07": "f9",  # Corporate strategy
    "08": "f8",  # Social status – Positionierung im Markt, wie Identität und Kategorien
    "09": "f9",  # International strategy
    "10": "f9",  # Corporate governance – Unternehmensebene
    "11": "f3",  # Non-market strategy – institutionelles Umfeld
}
# Themen, die in der App ein eigenes Kapitel haben
BY_TOPIC = [
    (r"^Industry life cycle|^Strategic groups|^Blue ocean", "f4"),
    (r"^Interactive price-quality|^Market velocity", "f7"),
]


def main() -> None:
    cards = []
    seen = set()
    with SRC.open(encoding="utf-8-sig", newline="") as f:
        for n, row in enumerate(csv.reader(f), 1):
            if not any(cell.strip() for cell in row):
                continue
            if len(row) < 2:
                sys.exit(f"Zeile {n}: erwartet Vorderseite und Rückseite")
            front, back = row[0].strip(), row[1].strip()
            m = re.match(r"\[(\d{2})\s+([^\]]+)\]\s*(.+)", front, re.S)
            if not m:
                sys.exit(f"Zeile {n}: Vorderseite ohne „[NN Thema]“: {front[:60]}")
            num, topic, question = m.group(1), m.group(2).strip(), m.group(3).strip()
            if num not in BY_LECTURE:
                sys.exit(f"Zeile {n}: unbekannte Vorlesung {num}")
            lecture = next((ch for pat, ch in BY_TOPIC if re.match(pat, topic)), BY_LECTURE[num])
            cid = "c-fc-" + hashlib.sha1(question.encode()).hexdigest()[:8]
            if cid in seen:
                sys.exit(f"Zeile {n}: Frage doppelt: {question[:60]}")
            seen.add(cid)
            cards.append({"id": cid, "lecture": lecture, "front": question, "back": back, "deck": DECK})

    cards.sort(key=lambda c: int(c["lecture"][1:]))  # stabil: innerhalb eines Kapitels CSV-Reihenfolge
    OUT.write_text(json.dumps(cards, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    per = {}
    for c in cards:
        per[c["lecture"]] = per.get(c["lecture"], 0) + 1
    print(f"{len(cards)} Karten → {OUT.relative_to(ROOT)}  ({', '.join(f'{k}: {v}' for k, v in per.items())})")


if __name__ == "__main__":
    main()
