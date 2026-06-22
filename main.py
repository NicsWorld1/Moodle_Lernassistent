"""
Moodle Lernassistent – Backend API

Endpoints:
  GET  /health     – Systemstatus (Ollama, Tika)
  GET  /models     – Verfügbare Ollama-Modelle
  POST /chat       – Multi-turn Chat (Rückwärtskompatibilität)
  POST /analyze    – Moodle-Kurs-ZIP analysieren (multipart/form-data, field: "file")
"""

import json
import logging
import os
import re
import sys
import tempfile
import traceback
import zipfile
from pathlib import Path
from typing import Optional
from xml.etree import ElementTree as ET

from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

import ollama_handler as ollama

logging.basicConfig(level=logging.INFO, format="%(levelname)s  %(message)s")
log = logging.getLogger(__name__)

# ─── Konfiguration ────────────────────────────────────────────────────────────

# Ollama-Modell für die Kursanalyse.
# Verfügbare Modelle anzeigen: ollama list
# Empfehlung: llama3.2, mistral, gemma3, phi4 …
DEFAULT_MODEL = "gpt-oss:latest"

# ─── Tika (optional – benötigt Java) ─────────────────────────────────────────

# Lokales JAR im Projektverzeichnis automatisch erkennen.
# Einfach tika-server-standard-X.X.jar (oder tika-app-X.X.jar) ins Projektverzeichnis legen.
_project_dir = Path(__file__).parent
_local_jars = sorted(_project_dir.glob("tika*.jar"))
if _local_jars:
    jar_uri = _local_jars[0].as_uri()          # file:///C:/Mathe_Projekt/tika-server-...jar
    os.environ.setdefault("TIKA_SERVER_JAR", jar_uri)
    log.info(f"Lokales Tika-JAR wird verwendet: {_local_jars[0].name}")

try:
    from tika import parser as tika_parser
    # Tika-JAR beim Import starten, damit der erste /analyze-Aufruf nicht hängt
    tika_parser.from_buffer(b"warmup", xmlContent=False)
    TIKA_AVAILABLE = True
    log.info("Apache Tika bereit")
except Exception as _tika_err:
    TIKA_AVAILABLE = False
    log.warning(f"Tika nicht verfügbar ({_tika_err}). Fallback: eingebauter XML-Parser.")

# ─── FastAPI-App ──────────────────────────────────────────────────────────────

app = FastAPI(title="Moodle Lernassistent API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ─── Text-Extraktion ──────────────────────────────────────────────────────────

def _tika_extract(path: str) -> str:
    if not TIKA_AVAILABLE:
        return ""
    try:
        result = tika_parser.from_file(path)
        return (result.get("content") or "").strip()
    except Exception as e:
        log.debug(f"Tika Fehler bei {path}: {e}")
        return ""


def _xml_to_text(path: str) -> str:
    """Extrahiert lesbaren Text aus einer Moodle-XML-Datei."""
    try:
        tree = ET.parse(path)
        parts = []
        for elem in tree.iter():
            t = (elem.text or "").strip()
            if t and len(t) > 2:
                # HTML-Tags entfernen
                clean = re.sub(r"<[^>]+>", " ", t).strip()
                if clean:
                    parts.append(clean)
        return " ".join(parts)
    except ET.ParseError:
        pass
    try:
        raw = Path(path).read_text(encoding="utf-8", errors="ignore")
        return re.sub(r"<[^>]+>", " ", raw)
    except Exception:
        return ""


def extract_text(path: str) -> str:
    """Bester verfügbarer Extraktor je nach Dateityp."""
    ext = Path(path).suffix.lower()
    if ext in (".pdf", ".docx", ".doc", ".pptx", ".ppt", ".odt", ".rtf"):
        text = _tika_extract(path)
        return text if text else ""
    if ext in (".xml", ".html", ".htm"):
        return _xml_to_text(path)
    if ext in (".txt", ".md", ".csv"):
        return Path(path).read_text(encoding="utf-8", errors="ignore")
    # Letzter Ausweg: Tika
    return _tika_extract(path)


# ─── Moodle-ZIP-Parser ────────────────────────────────────────────────────────

def _parse_questions_xml(path: str) -> list[str]:
    """Liest Moodle questions.xml und gibt lesbare Aufgabentexte zurück."""
    results = []
    try:
        tree = ET.parse(path)
        for q in tree.iter("question"):
            parts = []
            name_el = q.find(".//name/text")
            if name_el is not None and name_el.text:
                parts.append(f"[{name_el.text.strip()}]")
            for tag in ("questiontext", "answer", "feedback"):
                el = q.find(f".//{tag}/text")
                if el is not None and el.text:
                    clean = re.sub(r"<[^>]+>", " ", el.text).strip()
                    if clean:
                        parts.append(clean)
            if parts:
                results.append(" ".join(parts)[:600])
    except Exception as e:
        log.debug(f"questions.xml Parse-Fehler: {e}")
    return results


def extract_from_zip(zip_path: str) -> dict:
    """
    Entpackt ein Moodle-Backup und extrahiert relevanten Text.
    Gibt ein dict zurück: { course_info, questions, file_texts }
    """
    data: dict = {"course_info": "", "questions": [], "file_texts": []}

    if not zipfile.is_zipfile(zip_path):
        # Direkte Datei (XML, PDF …)
        data["course_info"] = extract_text(zip_path)[:6000]
        return data

    with tempfile.TemporaryDirectory() as tmp:
        with zipfile.ZipFile(zip_path, "r") as zf:
            zf.extractall(tmp)
        root = Path(tmp)

        # 1. Moodle-Kursinfo
        for f in list(root.rglob("course.xml"))[:1]:
            data["course_info"] += _xml_to_text(str(f))[:1500]
        for f in list(root.glob("moodle_backup.xml"))[:1]:
            data["course_info"] += _xml_to_text(str(f))[:500]

        # 2. Aufgaben aus allen questions.xml
        for f in root.rglob("questions.xml"):
            data["questions"].extend(_parse_questions_xml(str(f)))
        # Limit
        data["questions"] = data["questions"][:30]

        # 3. Aktivitäts-XMLs (Beschreibungen, Ressourcen)
        seen_names = {"questions.xml", "course.xml", "moodle_backup.xml",
                      "grade_history.xml", "inforef.xml", "roles.xml",
                      "scales.xml", "outcomes.xml", "users.xml", "groups.xml",
                      "gradebook.xml", "competencies.xml", "badges.xml"}
        xml_texts: list[dict] = []
        for f in root.rglob("*.xml"):
            if f.name in seen_names:
                continue
            text = _xml_to_text(str(f))
            if len(text) > 80:
                xml_texts.append({"name": f.name, "text": text[:600]})
            if len(xml_texts) >= 10:
                break
        data["file_texts"].extend(xml_texts)

        # 4. Hochgeladene Dateien mit Tika (PDF, Word …)
        resource_exts = {".pdf", ".docx", ".doc", ".pptx", ".ppt", ".txt", ".odt"}
        found = 0
        for f in root.rglob("*"):
            if not f.is_file() or f.suffix.lower() not in resource_exts:
                continue
            text = extract_text(str(f))
            if len(text.strip()) > 100:
                data["file_texts"].append({"name": f.name, "text": text[:1200]})
                found += 1
            if found >= 6:
                break

        # 5. files.xml nach Dateinamen scannen (für Kontext ohne Tika)
        for files_xml in list(root.glob("files.xml"))[:1]:
            try:
                tree = ET.parse(str(files_xml))
                for fnode in tree.iter("file"):
                    fname = (fnode.findtext("filename") or "").strip()
                    mime = (fnode.findtext("mimetype") or "").strip()
                    if fname and fname != ".":
                        data["file_texts"].append(
                            {"name": f"[Datei] {fname}", "text": f"Mime: {mime}"}
                        )
                data["file_texts"] = data["file_texts"][:20]
                break
            except Exception:
                pass

    return data


# ─── LLM-Analyse ─────────────────────────────────────────────────────────────

_SYSTEM_PROMPT = """Du bist ein Experte für Berufsbildung und Curriculumentwicklung (Schweiz/DACH).
Analysiere Moodle-Kursinhalte und identifiziere Handlungskompetenzen.
Antworte AUSSCHLIESSLICH mit einem validen JSON-Objekt, ohne Text davor oder danach."""

_USER_PROMPT = """\
/no_think
=== MOODLE-KURSINHALT ===
{content}
=== ENDE ===

Analysiere den obigen Kursinhalt und erstelle folgendes JSON-Objekt:

{{
  "kursname": "Erkannter Kursname oder Themenbereich",
  "kompetenzbereiche": [
    {{
      "id": "eindeutige_id_snake_case",
      "name": "Kompetenzbereich Name",
      "farbe": "#6366f1",
      "skills": [
        {{"id": "skill_id_snake_case", "name": "Skill-Bezeichnung (kurz)"}}
      ]
    }}
  ],
  "aufgaben": [
    {{
      "kompetenz_id": "id_eines_kompetenzbereichs",
      "skill_id": "id_eines_skills",
      "frage": "Vollständige Aufgabenstellung als Satz",
      "antwort": "Korrekte Antwort (Zahl oder kurzer Begriff)",
      "einheit": "Einheit falls nötig (%, €, cm², …) sonst leerer String",
      "schwierigkeit": 1,
      "hinweis": "Lösungshinweis ohne die Antwort zu nennen"
    }}
  ]
}}

Regeln:
- Mindestens 3 Kompetenzbereiche, mindestens 12 Aufgaben
- Aufgaben gleichmässig auf Kompetenzbereiche verteilen
- Schwierigkeit: 1 = Einfach, 2 = Mittel, 3 = Schwer
- Verschiedene Farben: #6366f1, #8b5cf6, #0ea5e9, #10b981, #f59e0b, #ef4444
- IDs: nur Kleinbuchstaben, Ziffern und Unterstriche
- Basiere Aufgaben auf dem tatsächlichen Kursinhalt
"""


def _extract_json(text: str) -> Optional[dict]:
    """Extrahiert JSON aus einer LLM-Antwort die evtl. Erklärungstext enthält."""
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        pass
    start = text.find("{")
    end = text.rfind("}")
    if start != -1 and end > start:
        try:
            return json.loads(text[start : end + 1])
        except json.JSONDecodeError:
            pass
    return None


def analyze_with_llm(content: str, model: str) -> dict:
    messages = [
        {"role": "system", "content": _SYSTEM_PROMPT},
        {"role": "user", "content": _USER_PROMPT.format(content=content[:5500])},
    ]
    log.info(f"Sende {len(content)} Zeichen an Modell '{model}' …")
    response = ollama.chat(model, messages)
    log.info(f"LLM antwortete mit {len(response)} Zeichen")

    result = _extract_json(response)
    if result is None:
        raise ValueError(
            f"LLM hat kein valides JSON zurückgegeben.\n"
            f"Antwort-Anfang: {response[:400]}"
        )
    return result


# ─── Endpoints ────────────────────────────────────────────────────────────────

@app.get("/health")
def health():
    try:
        models = ollama.list_models()
        ollama_ok = True
    except Exception:
        models = []
        ollama_ok = False
    return {
        "status": "ok",
        "ollama": ollama_ok,
        "ollama_models": len(models),
        "tika": TIKA_AVAILABLE,
        "python": sys.version.split()[0],
    }


@app.get("/models")
def models():
    try:
        return {"models": ollama.list_models()}
    except Exception as e:
        return {"models": [], "error": str(e)}


@app.post("/chat")
async def chat(body: dict):
    """Rückwärtskompatibilität mit dem alten Chat-Frontend."""
    model = body.get("model", "llama3.2")
    messages = body.get("messages")
    if not messages:
        raise HTTPException(400, "messages required")
    try:
        reply = ollama.chat(model, messages)
        return {"model": model, "response": reply}
    except Exception as e:
        raise HTTPException(503, str(e))


@app.post("/analyze")
async def analyze(
    file: UploadFile = File(...),
    model: Optional[str] = Form(None),
):
    """
    Nimmt ein Moodle-Kurs-ZIP entgegen, extrahiert mit Tika den Inhalt,
    analysiert Handlungskompetenzen mit Ollama und gibt strukturiertes JSON zurück.
    """
    suffix = Path(file.filename or "upload").suffix.lower()
    if suffix not in (".zip", ".mbz", ".xml", ".pdf", ".txt"):
        suffix = ".zip"

    raw = await file.read()
    log.info(f"Datei empfangen: {file.filename!r} ({len(raw):,} Bytes)")

    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as tmp:
        tmp.write(raw)
        tmp_path = tmp.name

    try:
        # 1. Inhalt extrahieren
        course_data = extract_from_zip(tmp_path)

        # 2. Kontext für LLM zusammenbauen
        parts: list[str] = []
        if course_data["course_info"]:
            parts.append(f"KURSINFORMATIONEN:\n{course_data['course_info'][:1000]}")
        if course_data["questions"]:
            q_block = "\n".join(f"• {q}" for q in course_data["questions"][:25])
            parts.append(f"AUFGABEN IM KURS ({len(course_data['questions'])} gefunden):\n{q_block}")
        for ft in course_data["file_texts"][:8]:
            parts.append(f"DATEI ({ft['name']}):\n{ft['text'][:400]}")

        if not parts:
            parts.append(
                "Kein spezifischer Kursinhalt erkannt. "
                "Erstelle allgemeine Mathematikaufgaben für eine Berufsschule."
            )

        context = "\n\n".join(parts)

        # 3. Modell wählen – DEFAULT_MODEL aus der Konfiguration oben verwenden
        if not model:
            model = DEFAULT_MODEL

        # 4. LLM-Analyse
        result = analyze_with_llm(context, model)

        # 5. Minimale Validierung
        if "kompetenzbereiche" not in result or "aufgaben" not in result:
            raise ValueError("LLM-Antwort enthält keine 'kompetenzbereiche' oder 'aufgaben'")

        bereiche = result.get("kompetenzbereiche", [])
        aufgaben = result.get("aufgaben", [])

        log.info(
            f"Analyse fertig: {len(bereiche)} Bereiche, {len(aufgaben)} Aufgaben"
        )

        # ── Ergebnis-Log ────────────────────────────────────────────────────
        log.info("=" * 60)
        log.info(f"  Kurs: {result.get('kursname', '–')}")
        log.info("=" * 60)

        for b in bereiche:
            skills = ", ".join(s.get("name", "?") for s in b.get("skills", []))
            log.info(f"  [{b.get('id', '?')}] {b.get('name', '?')}")
            log.info(f"       Skills: {skills}")

        log.info("-" * 60)

        for i, a in enumerate(aufgaben, 1):
            diff = {1: "Einfach", 2: "Mittel", 3: "Schwer"}.get(a.get("schwierigkeit"), "?")
            log.info(
                f"  {i:>2}. [{a.get('kompetenz_id', '?')} / {a.get('skill_id', '?')}]"
                f" ({diff})"
            )
            log.info(f"       F: {a.get('frage', '?')}")
            einheit = f" {a['einheit']}" if a.get("einheit") else ""
            log.info(f"       A: {a.get('antwort', '?')}{einheit}")

        log.info("=" * 60)
        # ────────────────────────────────────────────────────────────────────

        return result

    except Exception as e:
        log.error(traceback.format_exc())
        raise HTTPException(status_code=500, detail=str(e))

    finally:
        os.unlink(tmp_path)


# ─── Start ────────────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn

    print("\n" + "=" * 60)
    print("  Moodle Lernassistent – Backend")
    print("=" * 60)
    print(f"  Tika (OCR/PDF):  {'✓ verfügbar' if TIKA_AVAILABLE else '✗ nicht verfügbar (pip install tika  +  Java)'}")
    try:
        ms = ollama.list_models()
        print(f"  Ollama:          ✓ {len(ms)} Modell(e): {', '.join(ms[:3])}")
        vl_models = [m for m in ms if "vl" in m.lower()]
        if vl_models:
            print(f"  ⚠  Vision-Modelle erkannt: {', '.join(vl_models)}")
            print(f"     Diese können für JSON-Generierung hängen.")
            print(f"     Empfehlung: ollama pull llama3.2:1b  oder  ollama pull qwen2.5:1.5b")
    except Exception:
        print("  Ollama:          ✗ nicht erreichbar – starte mit: ollama serve")
    print(f"  Aktives Modell:  {DEFAULT_MODEL}")
    print(f"  API läuft auf:   http://localhost:8080")
    print("=" * 60 + "\n")

    uvicorn.run(app, host="0.0.0.0", port=8080, reload=False)
