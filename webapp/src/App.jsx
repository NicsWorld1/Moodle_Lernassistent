import { useState, useRef, useCallback } from 'react'
import './App.css'

const API = 'http://localhost:8080'

// ─── Demo-Daten (Fallback wenn Backend nicht erreichbar) ─────────────────────

const DEMO_AREAS = [
  {
    id: 'arithmetik', name: 'Arithmetik', color: '#6366f1',
    skills: [
      { id: 'bruch', name: 'Bruchrechnung' },
      { id: 'prozent', name: 'Prozentrechnung' },
      { id: 'potenz', name: 'Potenzen & Wurzeln' },
    ],
  },
  {
    id: 'algebra', name: 'Algebra', color: '#8b5cf6',
    skills: [
      { id: 'gleichung', name: 'Gleichungen lösen' },
      { id: 'terme', name: 'Terme vereinfachen' },
      { id: 'systeme', name: 'Gleichungssysteme' },
    ],
  },
  {
    id: 'geometrie', name: 'Geometrie', color: '#0ea5e9',
    skills: [
      { id: 'flaeche', name: 'Flächenberechnung' },
      { id: 'volumen', name: 'Volumen & Oberfläche' },
      { id: 'trigo', name: 'Trigonometrie' },
    ],
  },
  {
    id: 'funktionen', name: 'Funktionen', color: '#10b981',
    skills: [
      { id: 'linear', name: 'Lineare Funktionen' },
      { id: 'quadrat', name: 'Quadratische Funktionen' },
      { id: 'expo', name: 'Exponentialfunktionen' },
    ],
  },
  {
    id: 'stochastik', name: 'Statistik & Zufall', color: '#f59e0b',
    skills: [
      { id: 'wkeit', name: 'Wahrscheinlichkeit' },
      { id: 'kombi', name: 'Kombinatorik' },
      { id: 'stat', name: 'Statistische Kennwerte' },
    ],
  },
]

const DEMO_EXERCISES = [
  { id: 1, areaId: 'arithmetik', skillId: 'prozent', difficulty: 1,
    question: 'Ein Artikel kostet 80 €. Nach einem Rabatt von 15 % kostet er:',
    answer: '68', unit: '€', hint: 'Berechne 15 % von 80 und ziehe diesen Betrag ab.' },
  { id: 2, areaId: 'arithmetik', skillId: 'prozent', difficulty: 2,
    question: 'Ein Preis steigt von 120 € auf 138 €. Um wie viel Prozent stieg er?',
    answer: '15', unit: '%', hint: 'Steigerung ÷ Ausgangswert × 100' },
  { id: 3, areaId: 'arithmetik', skillId: 'bruch', difficulty: 1,
    question: 'Berechne: ¾ + ½ =',
    answer: '1.25', unit: '', hint: 'Bringe beide Brüche auf den gleichen Nenner (4).' },
  { id: 4, areaId: 'arithmetik', skillId: 'bruch', difficulty: 2,
    question: 'Berechne: 2⅓ × ¾ =',
    answer: '1.75', unit: '', hint: 'Wandle 2⅓ in einen unechten Bruch um: 7/3' },
  { id: 5, areaId: 'arithmetik', skillId: 'potenz', difficulty: 1,
    question: '2⁸ =', answer: '256', unit: '',
    hint: 'Multipliziere 2 acht Mal mit sich selbst.' },
  { id: 6, areaId: 'algebra', skillId: 'gleichung', difficulty: 1,
    question: 'Löse: 3x + 7 = 22 → x =',
    answer: '5', unit: '', hint: 'Subtrahiere 7 auf beiden Seiten, dann teile durch 3.' },
  { id: 7, areaId: 'algebra', skillId: 'gleichung', difficulty: 2,
    question: 'Löse: 2x² = 50 → x =',
    answer: '5', unit: '(positive Lösung)', hint: 'Teile durch 2, dann ziehe die Wurzel.' },
  { id: 8, areaId: 'algebra', skillId: 'terme', difficulty: 1,
    question: 'Vereinfache: 4a + 3b − 2a + b =',
    answer: '2a+4b', unit: '', hint: 'Fasse gleichartige Terme zusammen.' },
  { id: 9, areaId: 'algebra', skillId: 'systeme', difficulty: 3,
    question: 'Löse: 2x + y = 7  und  x − y = 2 → x =',
    answer: '3', unit: '', hint: 'Addiere beide Gleichungen: 3x = 9' },
  { id: 10, areaId: 'geometrie', skillId: 'flaeche', difficulty: 1,
    question: 'Flächeninhalt eines Rechtecks: Länge = 8 cm, Breite = 5 cm → A =',
    answer: '40', unit: 'cm²', hint: 'A = Länge × Breite' },
  { id: 11, areaId: 'geometrie', skillId: 'flaeche', difficulty: 2,
    question: 'Flächeninhalt eines Kreises mit Radius 7 cm (π ≈ 3,14) → A =',
    answer: '153.86', unit: 'cm²', hint: 'A = π × r²' },
  { id: 12, areaId: 'geometrie', skillId: 'volumen', difficulty: 1,
    question: 'Volumen eines Quaders: 6 cm × 4 cm × 3 cm =',
    answer: '72', unit: 'cm³', hint: 'V = Länge × Breite × Höhe' },
  { id: 13, areaId: 'geometrie', skillId: 'trigo', difficulty: 2,
    question: 'Im rechtwinkligen Dreieck: Gegenkathete = 3, Hypotenuse = 5. sin(α) =',
    answer: '0.6', unit: '', hint: 'sin(α) = Gegenkathete ÷ Hypotenuse' },
  { id: 14, areaId: 'funktionen', skillId: 'linear', difficulty: 1,
    question: 'f(x) = 2x + 3. Was ist f(4)?',
    answer: '11', unit: '', hint: 'Setze x = 4 ein: 2 × 4 + 3' },
  { id: 15, areaId: 'funktionen', skillId: 'quadrat', difficulty: 2,
    question: 'Nullstellen von f(x) = x² − 9: x =',
    answer: '±3', unit: '', hint: 'Setze f(x) = 0: x² = 9' },
  { id: 16, areaId: 'stochastik', skillId: 'wkeit', difficulty: 1,
    question: 'Beim Würfeln: Wahrscheinlichkeit für eine gerade Zahl?',
    answer: '0.5', unit: '(oder 50%)', hint: '3 gerade Zahlen (2,4,6) von 6 möglichen' },
  { id: 17, areaId: 'stochastik', skillId: 'kombi', difficulty: 2,
    question: 'Auf wie viele Arten können 4 Personen nebeneinander stehen? (4!)',
    answer: '24', unit: '', hint: '4! = 4 × 3 × 2 × 1' },
  { id: 18, areaId: 'stochastik', skillId: 'stat', difficulty: 1,
    question: 'Mittelwert der Zahlen 4, 7, 9, 12, 8 =',
    answer: '8', unit: '', hint: 'Alle addieren und durch die Anzahl teilen.' },
]

const ANALYZE_STEPS = [
  'Lese Datei…',
  'Extrahiere Inhalte mit Tika…',
  'Erkenne Aufgabentypen…',
  'Identifiziere Handlungskompetenzen…',
  'Generiere Übungsaufgaben…',
  'Fertig!',
]

// ─── Hilfsfunktionen ─────────────────────────────────────────────────────────

function normalize(s) {
  return String(s).toLowerCase().replace(/\s+/g, '').replace(',', '.').replace('−', '-')
}

function shuffle(arr) {
  return [...arr].sort(() => Math.random() - 0.5)
}

function transformApiResult(data) {
  const areas = (data.kompetenzbereiche || []).map(kb => ({
    id: String(kb.id),
    name: String(kb.name),
    color: kb.farbe || '#6366f1',
    skills: (kb.skills || []).map(s => ({
      id: String(s.id),
      name: String(s.name),
    })),
  }))

  const areaIds = new Set(areas.map(a => a.id))
  const exercises = (data.aufgaben || [])
    .filter(a => areaIds.has(String(a.kompetenz_id)))
    .map((a, i) => ({
      id: i,
      areaId: String(a.kompetenz_id),
      skillId: String(a.skill_id),
      difficulty: Math.max(1, Math.min(3, Number(a.schwierigkeit) || 1)),
      question: String(a.frage || ''),
      answer: String(a.antwort ?? ''),
      unit: String(a.einheit || ''),
      hint: String(a.hinweis || ''),
    }))
    .filter(e => e.question && e.answer)

  return { areas, exercises, kursname: data.kursname || '' }
}

// ─── Skill-Matrix ─────────────────────────────────────────────────────────────

function SkillMatrix({ areas, scores, activeAreas, flashSkill }) {
  const totalSkills = activeAreas.reduce(
    (n, id) => n + (areas.find(a => a.id === id)?.skills.length ?? 0), 0
  )
  const masteredCount = Object.values(scores).filter(v => v >= 80).length

  return (
    <aside className="sidebar">
      <div className="sidebar-header">
        <h2 className="sidebar-title">Skill-Matrix</h2>
        {totalSkills > 0 && (
          <span className="mastered-chip">{masteredCount}/{totalSkills} gemeistert</span>
        )}
      </div>

      {areas.map(area => {
        const active = activeAreas.includes(area.id)
        return (
          <div key={area.id} className={`area-block ${active ? 'active' : 'locked'}`}>
            <div className="area-name" style={{ color: active ? area.color : '#94a3b8' }}>
              <span className="area-dot" style={{ background: active ? area.color : '#cbd5e1' }} />
              {area.name}
            </div>
            {active ? (
              area.skills.map(skill => {
                const score = scores[skill.id] ?? 0
                const mastered = score >= 80
                return (
                  <div key={skill.id} className={`skill-row ${flashSkill === skill.id ? 'flash' : ''}`}>
                    <div className="skill-top">
                      <span className="skill-name">{skill.name}</span>
                      <span className="skill-pct" style={{ color: mastered ? '#22c55e' : '#64748b' }}>
                        {mastered ? '✓' : `${Math.round(score)}%`}
                      </span>
                    </div>
                    <div className="skill-bar-bg">
                      <div
                        className="skill-bar-fill"
                        style={{
                          width: `${score}%`,
                          background: mastered ? '#22c55e' : score >= 50 ? '#f59e0b' : area.color,
                          transition: 'width 0.6s ease, background 0.4s',
                        }}
                      />
                    </div>
                  </div>
                )
              })
            ) : (
              <div className="locked-msg">Noch nicht freigeschaltet</div>
            )}
          </div>
        )
      })}

      {areas.length === 0 && (
        <p className="matrix-empty">Lade eine Kursdatei hoch, um die Matrix zu füllen.</p>
      )}
    </aside>
  )
}

function DiffBadge({ level }) {
  const cfg = { 1: ['Einfach', '#22c55e'], 2: ['Mittel', '#f59e0b'], 3: ['Schwer', '#ef4444'] }
  const [label, color] = cfg[level] ?? ['?', '#888']
  return <span className="diff-badge" style={{ background: color }}>{label}</span>
}

// ─── App ──────────────────────────────────────────────────────────────────────

export default function App() {
  // Datei & Analyse
  const [view, setView] = useState('upload')
  const [fileName, setFileName] = useState('')
  const [analyzeStep, setAnalyzeStep] = useState(0)
  const [analyzeError, setAnalyzeError] = useState('')
  const [backendMode, setBackendMode] = useState(false) // true = echte KI-Analyse
  const [kursname, setKursname] = useState('')

  // Kurs-Daten (dynamisch aus API oder Demo)
  const [areas, setAreas] = useState([...DEMO_AREAS])
  const [activeAreas, setActiveAreas] = useState([])
  const [exercises, setExercises] = useState([])

  // Übungs-Session
  const [exIdx, setExIdx] = useState(0)
  const [scores, setScores] = useState({})
  const [flashSkill, setFlashSkill] = useState(null)
  const [userAnswer, setUserAnswer] = useState('')
  const [feedback, setFeedback] = useState(null)
  const [showHint, setShowHint] = useState(false)
  const [streak, setStreak] = useState(0)
  const [stats, setStats] = useState({ correct: 0, total: 0 })
  const [dragOver, setDragOver] = useState(false)

  const fileRef = useRef()
  const answerRef = useRef()

  // ─── Datei verarbeiten (echter Backend-Aufruf) ─────────────────────────────

  const processFile = useCallback(async (file) => {
    setFileName(file.name)
    setAnalyzeError('')
    setView('analyzing')
    setAnalyzeStep(0)

    // Pseudo-progressiver Animations-Timer (hält bei vorletztem Schritt)
    let stepCount = 0
    const iv = setInterval(() => {
      stepCount += 1
      setAnalyzeStep(s => Math.min(s + 1, ANALYZE_STEPS.length - 2))
    }, 900)

    try {
      const formData = new FormData()
      formData.append('file', file)

      const res = await fetch(`${API}/analyze`, { method: 'POST', body: formData })

      clearInterval(iv)

      if (!res.ok) {
        const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }))
        throw new Error(err.detail || `Server-Fehler ${res.status}`)
      }

      const data = await res.json()
      setAnalyzeStep(ANALYZE_STEPS.length - 1)

      const { areas: newAreas, exercises: newExercises, kursname: newName } = transformApiResult(data)

      if (newAreas.length === 0 || newExercises.length === 0) {
        throw new Error('KI konnte keine Kompetenzen oder Aufgaben identifizieren.')
      }

      setTimeout(() => {
        setAreas(newAreas)
        setExercises(shuffle(newExercises))
        setActiveAreas(newAreas.map(a => a.id))
        setKursname(newName)
        setExIdx(0)
        setBackendMode(true)
        setView('overview')
      }, 500)

    } catch (err) {
      clearInterval(iv)
      console.error('Analyse-Fehler:', err)
      setAnalyzeError(err.message)
      // Fallback zu Demo-Daten
      setAnalyzeStep(ANALYZE_STEPS.length - 1)
      setTimeout(() => {
        setAreas(DEMO_AREAS)
        setExercises(shuffle(DEMO_EXERCISES))
        setActiveAreas(DEMO_AREAS.map(a => a.id))
        setKursname('')
        setExIdx(0)
        setBackendMode(false)
        setView('overview')
      }, 600)
    }
  }, [])

  // ─── Demo (ohne Backend) ───────────────────────────────────────────────────

  const triggerDemo = useCallback(() => {
    setFileName('Demo-Kurs')
    setAnalyzeError('')
    setView('analyzing')
    setAnalyzeStep(0)

    let step = 0
    const iv = setInterval(() => {
      step += 1
      setAnalyzeStep(step)
      if (step >= ANALYZE_STEPS.length - 1) {
        clearInterval(iv)
        setTimeout(() => {
          setAreas(DEMO_AREAS)
          setExercises(shuffle(DEMO_EXERCISES))
          setActiveAreas(DEMO_AREAS.map(a => a.id))
          setKursname('Mathematik – Demo')
          setExIdx(0)
          setBackendMode(false)
          setView('overview')
        }, 500)
      }
    }, 650)
  }, [])

  // ─── Übungslogik ──────────────────────────────────────────────────────────

  const startExercises = () => {
    setView('exercise')
    setFeedback(null)
    setUserAnswer('')
    setShowHint(false)
    setTimeout(() => answerRef.current?.focus(), 80)
  }

  const checkAnswer = () => {
    if (!userAnswer.trim() || feedback) return
    const ex = exercises[exIdx]
    const correct = normalize(userAnswer) === normalize(ex.answer)

    setFeedback(correct ? 'correct' : 'wrong')
    setStats(p => ({ correct: p.correct + (correct ? 1 : 0), total: p.total + 1 }))
    setStreak(s => (correct ? s + 1 : 0))

    setScores(prev => {
      const cur = prev[ex.skillId] ?? 0
      return { ...prev, [ex.skillId]: Math.max(0, Math.min(100, cur + (correct ? 20 : -8))) }
    })
    setFlashSkill(ex.skillId)
    setTimeout(() => setFlashSkill(null), 1000)
  }

  const nextExercise = () => {
    if (exIdx + 1 >= exercises.length) {
      setView('done')
    } else {
      setExIdx(i => i + 1)
      setUserAnswer('')
      setFeedback(null)
      setShowHint(false)
      setTimeout(() => answerRef.current?.focus(), 80)
    }
  }

  const restartSession = () => {
    setView('exercise')
    setExIdx(0)
    setUserAnswer('')
    setFeedback(null)
    setShowHint(false)
    setStats({ correct: 0, total: 0 })
    setStreak(0)
    setExercises(ex => shuffle(ex))
  }

  const resetAll = () => {
    setView('upload')
    setScores({})
    setActiveAreas([])
    setExercises([])
    setAreas([...DEMO_AREAS])
    setStats({ correct: 0, total: 0 })
    setStreak(0)
    setFileName('')
    setKursname('')
    setBackendMode(false)
    setAnalyzeError('')
  }

  const currentEx = exercises[exIdx]
  const currentArea = currentEx ? areas.find(a => a.id === currentEx.areaId) : null
  const currentSkill = currentEx ? currentArea?.skills.find(s => s.id === currentEx.skillId) : null

  // ─── Render ───────────────────────────────────────────────────────────────

  return (
    <div className="app-layout">
      <SkillMatrix areas={areas} scores={scores} activeAreas={activeAreas} flashSkill={flashSkill} />

      <main className="main-content">

        {/* ── Upload ─────────────────────────────────────────────── */}
        {view === 'upload' && (
          <div className="view-center">
            <div className="brand">
              <div className="brand-icon">📚</div>
              <h1 className="brand-title">Moodle Lernassistent</h1>
              <p className="brand-sub">
                Lade ein Moodle-Kurs-ZIP hoch. Apache Tika extrahiert alle Inhalte
                (inkl. PDF & Word), die KI erkennt die Handlungskompetenzen und erstellt
                passende Übungsaufgaben. Deine Skill-Matrix wächst mit!
              </p>
            </div>

            <div
              className={`drop-zone ${dragOver ? 'drag-over' : ''}`}
              onDragOver={e => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={e => { e.preventDefault(); setDragOver(false); if (e.dataTransfer.files[0]) processFile(e.dataTransfer.files[0]) }}
              onClick={() => fileRef.current.click()}
            >
              <div className="drop-arrow">↑</div>
              <p className="drop-text">Moodle-Kurs-ZIP hierher ziehen oder klicken</p>
              <p className="drop-hint">
                Unterstützt: <strong>.mbz</strong> / <strong>.zip</strong> (Moodle-Export)
                · PDF · Word · XML
              </p>
              <p className="drop-hint tika-note">
                Tika extrahiert automatisch Text aus PDF, Word, PowerPoint & Bilder (OCR)
              </p>
              <input
                ref={fileRef}
                type="file"
                accept=".zip,.mbz,.xml,.pdf,.txt,.docx"
                style={{ display: 'none' }}
                onChange={e => { if (e.target.files[0]) processFile(e.target.files[0]) }}
              />
            </div>

            <div className="upload-or">oder</div>
            <button className="demo-btn" onClick={triggerDemo}>
              Demo starten (ohne Datei / ohne Backend)
            </button>

            <div className="stack-info">
              <span className="stack-badge">Apache Tika</span>
              <span className="stack-sep">+</span>
              <span className="stack-badge">Ollama</span>
              <span className="stack-sep">+</span>
              <span className="stack-badge">React</span>
            </div>
          </div>
        )}

        {/* ── Analysiere ─────────────────────────────────────────── */}
        {view === 'analyzing' && (
          <div className="view-center">
            <div className="analyzing-card">
              <div className="spinner" />
              <h2 className="analyzing-title">Analysiere Kursdatei</h2>
              <p className="analyzing-file">{fileName}</p>
              <div className="steps-list">
                {ANALYZE_STEPS.map((label, i) => {
                  const state = i < analyzeStep ? 'done' : i === analyzeStep ? 'active' : 'pending'
                  return (
                    <div key={i} className={`step-item ${state}`}>
                      <span className="step-dot">{i < analyzeStep ? '✓' : i === analyzeStep ? '●' : '○'}</span>
                      {label}
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}

        {/* ── Übersicht ──────────────────────────────────────────── */}
        {view === 'overview' && (
          <div className="view-center">
            <div className="overview-card">
              <div className="overview-check">✓</div>
              <h2 className="overview-title">
                {kursname ? kursname : 'Analyse abgeschlossen'}
              </h2>
              <p className="overview-sub">
                {backendMode
                  ? 'Handlungskompetenzen wurden von der KI erkannt:'
                  : 'Demo-Modus – Handlungskompetenzen:'}
              </p>

              {analyzeError && (
                <div className="fallback-banner">
                  ⚠ Backend nicht erreichbar – Demo-Daten werden verwendet.
                  <span className="fallback-detail">{analyzeError}</span>
                </div>
              )}

              {backendMode && (
                <div className="backend-banner">
                  ✓ KI-Analyse mit Apache Tika + Ollama
                </div>
              )}

              <div className="chip-grid">
                {activeAreas.map(aId => {
                  const area = areas.find(a => a.id === aId)
                  if (!area) return null
                  const count = exercises.filter(e => e.areaId === aId).length
                  return (
                    <div key={aId} className="competency-chip" style={{ borderColor: area.color }}>
                      <span style={{ color: area.color, fontWeight: 600 }}>{area.name}</span>
                      <span className="chip-count">{count} Aufgaben</span>
                    </div>
                  )
                })}
              </div>

              <div className="overview-stats">
                <div className="stat-box">
                  <div className="stat-num">{exercises.length}</div>
                  <div className="stat-label">Aufgaben</div>
                </div>
                <div className="stat-box">
                  <div className="stat-num">{activeAreas.length}</div>
                  <div className="stat-label">Bereiche</div>
                </div>
                <div className="stat-box">
                  <div className="stat-num">
                    {activeAreas.reduce((n, id) => n + (areas.find(a => a.id === id)?.skills.length ?? 0), 0)}
                  </div>
                  <div className="stat-label">Lernziele</div>
                </div>
              </div>

              <button className="primary-btn" onClick={startExercises}>
                Jetzt üben →
              </button>
            </div>
          </div>
        )}

        {/* ── Übung ──────────────────────────────────────────────── */}
        {view === 'exercise' && currentEx && (
          <div className="exercise-view">
            <div className="ex-progress-bar">
              <div className="ex-progress-fill" style={{ width: `${(exIdx / exercises.length) * 100}%` }} />
            </div>
            <div className="ex-progress-label">
              Aufgabe {exIdx + 1} von {exercises.length}
              <span className="ex-score-inline">{stats.correct}/{stats.total} richtig</span>
            </div>

            {streak >= 3 && (
              <div className="streak-banner">🔥 {streak}er-Streak! Weiter so!</div>
            )}

            <div className="exercise-card">
              <div className="ex-meta">
                {currentArea && (
                  <span className="area-tag" style={{ background: currentArea.color + '22', color: currentArea.color }}>
                    {currentArea.name}
                  </span>
                )}
                {currentSkill && <span className="skill-tag">{currentSkill.name}</span>}
                <DiffBadge level={currentEx.difficulty} />
              </div>

              <p className="ex-question">{currentEx.question}</p>

              <div className="answer-wrap">
                <input
                  ref={answerRef}
                  className={`answer-input ${feedback ? `answer-${feedback}` : ''}`}
                  type="text"
                  value={userAnswer}
                  onChange={e => setUserAnswer(e.target.value)}
                  onKeyDown={e => {
                    if (e.key === 'Enter') { e.preventDefault(); feedback ? nextExercise() : checkAnswer() }
                  }}
                  placeholder="Deine Antwort…"
                  disabled={!!feedback}
                  autoFocus
                />
                {currentEx.unit && <span className="unit-label">{currentEx.unit}</span>}
              </div>

              {!feedback && (
                <div className="ex-actions">
                  <button className="hint-btn" onClick={() => setShowHint(h => !h)}>
                    {showHint ? 'Hinweis ausblenden' : '💡 Hinweis'}
                  </button>
                  <button className="check-btn" onClick={checkAnswer} disabled={!userAnswer.trim()}>
                    Prüfen
                  </button>
                </div>
              )}

              {showHint && !feedback && (
                <div className="hint-box">💡 {currentEx.hint}</div>
              )}

              {feedback === 'correct' && (
                <div className="feedback-box feedback-correct">
                  <span className="feedback-icon">✓</span>
                  <div>
                    <strong>Richtig!</strong> Gut gemacht!
                    <button className="next-btn" onClick={nextExercise}>
                      {exIdx + 1 < exercises.length ? 'Nächste Aufgabe →' : 'Abschließen →'}
                    </button>
                  </div>
                </div>
              )}

              {feedback === 'wrong' && (
                <div className="feedback-box feedback-wrong">
                  <span className="feedback-icon">✗</span>
                  <div>
                    <strong>Leider falsch.</strong> Richtige Antwort:{' '}
                    <strong>{currentEx.answer}{currentEx.unit ? ` ${currentEx.unit}` : ''}</strong>
                    <button className="next-btn" onClick={nextExercise}>
                      {exIdx + 1 < exercises.length ? 'Weiter →' : 'Abschließen →'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ── Fertig ─────────────────────────────────────────────── */}
        {view === 'done' && (
          <div className="view-center">
            <div className="done-card">
              <div className="done-emoji">🎉</div>
              <h2 className="done-title">Lerneinheit abgeschlossen!</h2>
              <div className="done-stats">
                <div className="done-stat">
                  <div className="done-stat-num">{stats.correct}/{stats.total}</div>
                  <div className="done-stat-label">Richtige Antworten</div>
                </div>
                <div className="done-stat">
                  <div className="done-stat-num" style={{
                    color: stats.total > 0 && stats.correct / stats.total >= 0.7 ? '#22c55e' : '#f59e0b'
                  }}>
                    {stats.total > 0 ? Math.round((stats.correct / stats.total) * 100) : 0}%
                  </div>
                  <div className="done-stat-label">Trefferquote</div>
                </div>
              </div>
              <p className="done-sub">Schau in die Skill-Matrix — deine Balken haben sich aktualisiert!</p>
              <div className="done-actions">
                <button className="primary-btn" onClick={restartSession}>Nochmal üben</button>
                <button className="secondary-btn" onClick={resetAll}>Neue Datei laden</button>
              </div>
            </div>
          </div>
        )}

      </main>
    </div>
  )
}
