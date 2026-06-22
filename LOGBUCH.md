# Logbuch – Moodle Lernassistent

**Projekt:** KI-gestützter Lernassistent mit Moodle-Integration  
**Technologien:** React · FastAPI · Apache Tika · Ollama  

---

## 2026-06-16

### Mockup UI (Frontend)

**Aufgabe:** Prototyp einer Web-App, bei der man eine Moodle-Kursdatei hochladen kann, die KI Handlungskompetenzen erkennt, Aufgaben erstellt und eine Skill-Matrix aufbaut.

**Umgesetzt:**
- React/Vite-App mit 5 Ansichten: Upload → Analyse → Übersicht → Übung → Abschluss
- Skill-Matrix in der Seitenleiste: zeigt alle Kompetenzbereiche mit Fortschrittsbalken (0–100 %)
- Balken wächst bei richtiger Antwort (+20 %), sinkt bei falscher (−8 %), wird grün ab 80 %
- Streak-Banner ab 3 aufeinanderfolgenden richtigen Antworten
- Hinweis-System pro Aufgabe, farbige Schwierigkeitsbadges (Einfach / Mittel / Schwer)
- Demo-Modus (funktioniert ohne Backend und ohne Datei)
- 18 vordefinierte Aufgaben über 5 Mathematik-Kompetenzbereiche als Fallback

**Dateien:** `webapp/src/App.jsx`, `webapp/src/App.css`

---

### Tika-Backend-Integration

**Aufgabe:** Echte Moodle-ZIP-Dateien (.mbz / .zip) verarbeiten – Tika für PDF/Word/OCR, Ollama für KI-Analyse.

**Umgesetzt:**
- `main.py` komplett neu als FastAPI-Server (ersetzt den alten HTTP-Server)
- Endpunkte: `GET /health`, `GET /models`, `POST /chat`, `POST /analyze`
- ZIP-Entpackung mit Python `zipfile`, Moodle-Struktur wird automatisch erkannt:
  - `questions.xml` → Aufgabentexte extrahieren
  - `course.xml`, `moodle_backup.xml` → Kursinfo
  - Aktivitäts-XMLs → Beschreibungen
  - PDF / Word / PPT → Apache Tika (mit OCR-Unterstützung)
- Tika ist optional: ohne Java fällt es auf den eingebauten XML-Parser zurück
- Lokales Tika-JAR wird automatisch erkannt, wenn es im Projektverzeichnis liegt
- Ollama-Prompt generiert strukturiertes JSON mit Kompetenzbereichen und Aufgaben
- Frontend zeigt grünes Banner bei echter KI-Analyse, gelbes Warn-Banner bei Fallback

**Dateien:** `main.py`, `requirements.txt`, `webapp/src/App.jsx`

---

### Kleinere Fixes & Verbesserungen

- Demo-XML auf alle 5 Kompetenzbereiche erweitert (war vorher nur Arithmetik)
- Lernziele-Statistik in der Übersicht korrigiert (summiert alle Skills aller Bereiche)

---

## 2026-06-17

### Tika-JAR lokal ablegen

**Aufgabe:** Tika-JAR manuell herunterladen und im Projektverzeichnis ablegen, statt automatischen Download.

**Umgesetzt:**
- `main.py`: 4 Zeilen vor dem Tika-Import suchen nach `tika*.jar` im Projektverzeichnis
- Wenn gefunden: `TIKA_SERVER_JAR`-Umgebungsvariable automatisch gesetzt
- Kein Dateiname nötig – jede Datei die mit `tika` beginnt und auf `.jar` endet wird erkannt
- Hinweis: `tika-server-standard-X.X.jar` benötigt (nicht `tika-app`)

---

### Modell-Konfiguration

**Aufgabe:** Einstellen welches Ollama-Modell für die Analyse verwendet wird.

**Umgesetzt:**
- `DEFAULT_MODEL`-Konstante in `main.py` (Zeile ~37), gut sichtbar und dokumentiert
- Kommentar mit Empfehlungen: `llama3.2`, `mistral`, `gemma3`, `phi4`

---

### Timeout erhöht

**Problem:** Grosse Modelle oder lange Kursinhalte führten zu Timeouts.

**Ursache:** `ollama_handler.py` hatte ein hartes Limit von 120 Sekunden.

**Fix:** Timeout von 120 s → 600 s (10 Minuten) in `ollama_handler.py`.

---

### Ergebnis-Logging

**Aufgabe:** Erstellte Kompetenzen und Aufgaben im Log sichtbar machen.

**Umgesetzt:**
- Nach jeder erfolgreichen Analyse gibt `main.py` eine strukturierte Übersicht aus:
  - Kursname
  - Alle Kompetenzbereiche mit Skills
  - Alle Aufgaben mit Frage, Antwort, Schwierigkeit

---

## 2026-06-22

### Streaming & Qwen3-Hänger

**Problem:** Analyse kam nie zum Ende – Modell antwortete nicht, obwohl Hardware-Auslastung normal war.

**Ursache:**
- `qwen3-vl:2b` ist ein Vision-Language-Modell, nicht für reines Text-/JSON-Generieren optimiert
- Qwen3 hat standardmässig einen **Thinking-Modus** aktiv: generiert intern tausende Reasoning-Tokens bevor es antwortet
- Mit `stream: False` war kein Fortschritt sichtbar – sah wie ein Hänger aus

**Fix:**
- Streaming aktiviert (`stream: true`) → Tokens erscheinen live im Terminal
- `think: false` im API-Request → Qwen3-Thinking-Modus deaktiviert
- `/no_think` als erste Zeile im User-Prompt → funktioniert auch mit älteren Ollama-Versionen
- Diagnose-Log: `[Modell → POST /api/chat]` und `[verbunden]` zeigen wo genau es hängt
- Empfehlung: `llama3.2:1b` oder `qwen2.5:1.5b` statt VL-Modellen für JSON-Aufgaben

---

### Bug: DEFAULT_MODEL wurde ignoriert

**Problem:** Auch wenn `DEFAULT_MODEL = "llama3.2:1b"` gesetzt war, wurde trotzdem `qwen3-vl` verwendet.

**Ursache:** Die Modellauswahl-Logik nahm immer das **erste Modell aus `ollama list`** – `DEFAULT_MODEL` wurde nur als Fallback genutzt wenn gar keine Modelle vorhanden waren.

**Fix:** Modellauswahl verwendet jetzt direkt `DEFAULT_MODEL`, kein automatisches Greifen nach dem ersten verfügbaren Modell.

---

### Projektdokumentation

- `LOGBUCH.md` erstellt: chronologische Aufzeichnung aller Entwicklungsschritte
- `REFLEXION.md` erstellt: Gruppenreflexion mit Antworten auf die Leitfragen

---

## Offene Punkte

- [ ] Modell-Auswahl per Dropdown im Frontend (statt nur in `main.py`)
- [ ] Tika mit OCR testen (Java + `tika-server-standard.jar` im Projektverzeichnis)
- [ ] Echte Moodle-ZIP-Datei vollständig testen mit funktionierendem Modell
- [ ] Aufgaben-Antwort-Überprüfung verbessern (aktuell: exakter String-Vergleich)
