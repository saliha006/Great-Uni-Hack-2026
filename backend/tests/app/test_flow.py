from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from threading import Barrier

import pytest
from app import db, flow
from app.llm import LLMService
from app.main import create_app
from fastapi.testclient import TestClient
from sqlalchemy.pool import StaticPool
from sqlmodel import Session, create_engine, select


@pytest.fixture
def client(monkeypatch, tmp_path):
    engine = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    monkeypatch.setattr(db, "engine", engine)
    monkeypatch.setattr(flow, "llm", LLMService(mode="fixtures", cache_dir=tmp_path))
    monkeypatch.delenv("ELEVENLABS_API_KEY", raising=False)
    flow.reset()
    with TestClient(create_app("real")) as c:
        yield c
    flow.reset()


def _subject_with_demo_material(client) -> int:
    sid = client.post("/api/subjects", json={"name": "Data Structures", "kind": "PERFORMANCE"}).json()["id"]
    r = client.post(f"/api/subjects/{sid}/material", json={"title": "Hash tables", "text": flow.DEMO_MATERIAL})
    assert r.status_code == 200 and r.json()["chunk_count"] == 3
    return sid


def _run_session(client, subject_id: int, method: str | None = None) -> dict:
    sess = client.post("/api/sessions", json={"subject_id": subject_id, **({"method": method} if method else {})}).json()
    while (item := client.get(f"/api/sessions/{sess['id']}/next-item").json()).get("done") is not True:
        answer = item["options"][0] if item["kind"] == "MCQ" else "hash the key modulo the bucket count"
        r = client.post(f"/api/sessions/{sess['id']}/answer",
                        json={"item_id": item["id"], "answer": answer, "latency_ms": 9000, "self_grade": 1})
        assert r.status_code == 200
    probe_items = client.post(f"/api/sessions/{sess['id']}/finish").json()["probe_items"]
    assert len(probe_items) == 5
    answers = [{"item_id": p["id"], "answer": (p["options"] or ["x"])[0], "latency_ms": 5000} for p in probe_items]
    result = client.post(f"/api/sessions/{sess['id']}/probe", json={"answers": answers, "felt_rating": 4})
    assert result.status_code == 200
    return {"session": sess, "result": result.json(), "answers": answers}


def test_short_material_is_rejected(client):
    sid = client.post("/api/subjects", json={"name": "Maths", "kind": "KNOWLEDGE"}).json()["id"]
    r = client.post(f"/api/subjects/{sid}/material", json={"text": "too short"})
    assert r.status_code == 422


def test_unknown_subject_is_404(client):
    assert client.get("/api/subjects/999/state").status_code == 404


def test_feynman_brief_says_which_part_to_teach(client):
    sid = _subject_with_demo_material(client)
    session = client.post("/api/sessions", json={"subject_id": sid, "method": "FEYNMAN"}).json()
    brief = client.get(f"/api/sessions/{session['id']}/next-item").json()
    assert " ".join(flow.DEMO_MATERIAL.split()[:8]) in brief["prompt"]


def test_session_keeps_the_time_the_student_set(client):
    sid = _subject_with_demo_material(client)
    planned = client.get(f"/api/subjects/{sid}/state").json()["plan"]["session_minutes"]
    start = lambda **extra: client.post("/api/sessions", json={"subject_id": sid, **extra})
    assert start().json()["planned_minutes"] == planned
    assert start(planned_minutes=8).json()["planned_minutes"] == 8
    assert start(planned_minutes=2).status_code == start(planned_minutes=90).status_code == 422
    assert client.get(f"/api/subjects/{sid}/state").json()["plan"]["session_minutes"] == planned


def test_sampler_runs_each_method_then_turns_adaptive(client):
    sid = _subject_with_demo_material(client)
    methods = set()
    for _ in range(3):
        out = _run_session(client, sid)
        methods.add(out["session"]["method"])
        assert out["session"]["mode"] == "SAMPLER"
    state = client.get(f"/api/subjects/{sid}/state").json()
    assert methods == {"ACTIVE_RECALL", "PRACTICE_TEST", "FEYNMAN"}
    assert state["subject"]["phase"] == "ADAPTIVE"
    assert all(entry["done"] for entry in state["sampler"].values())
    assert state["plan"]["mode"] == "ADAPTIVE"


def test_probe_is_idempotent(client):
    sid = _subject_with_demo_material(client)
    out = _run_session(client, sid)
    again = client.post(f"/api/sessions/{out['session']['id']}/probe",
                        json={"answers": out["answers"], "felt_rating": 4}).json()
    assert again["probe_score"] == out["result"]["probe_score"]
    state = client.get(f"/api/subjects/{sid}/state").json()
    assert sum(m["n"] for m in state["method_stats"]) == 1


def test_mcq_accepts_option_text_or_letter():
    opts = ["O(1)", "O(log n)", "O(n)", "O(n log n)"]
    assert flow.mcq_correct("O(1)", "O(1)", opts)
    assert flow.mcq_correct("a", "O(1)", opts)
    assert not flow.mcq_correct("B", "O(1)", opts)


@pytest.mark.parametrize(("latency", "agent_turn", "expected_minutes"), [
    (None, True, 0.0),  # Older clients posted only transcript turns.
    (84_000, False, 1.4),  # Typed explanations are a single user turn.
    (126_000, True, 2.1),
    (3_600_000, True, 12.0),  # Three times the four-minute brief.
])
def test_feynman_transcript_scores_coverage_and_records_study_time(client, latency, agent_turn, expected_minutes):
    sid = _subject_with_demo_material(client)
    sess = client.post("/api/sessions", json={"subject_id": sid, "method": "FEYNMAN"}).json()
    chunk = flow.BANK["chunks"][sess["chunk_id"] - 1]  # chunk ids follow bank order in a fresh DB
    turns = [{"role": "user", "ts": "2026-11-07T15:00:00Z", "text": chunk["key_points"][0]}]
    if agent_turn:
        turns.append({"role": "agent", "ts": "2026-11-07T15:00:05Z", "text": "Why can't it be avoided?"})
    payload = {"turns": turns}
    if latency is not None:
        payload["latency_ms"] = latency
    session_path = f"/api/sessions/{sess['id']}"
    for invalid_latency in (-1, 3_600_001):
        assert client.post(f"{session_path}/feynman-transcript",
                           json={**payload, "latency_ms": invalid_latency}).status_code == 422
    r = client.post(f"{session_path}/feynman-transcript", json=payload)
    assert r.status_code == 200
    result = r.json()
    assert 0 < result["score"] < 1
    assert result["gaps"] and "covered" in result["feedback"]

    probe_items = client.post(f"{session_path}/finish").json()["probe_items"]
    answers = [{"item_id": p["id"], "answer": (p["options"] or ["x"])[0], "latency_ms": 5000}
               for p in probe_items]
    r = client.post(f"{session_path}/probe", json={"answers": answers, "felt_rating": 4})
    assert r.status_code == 200
    result = r.json()
    assert result["active_minutes"] == expected_minutes
    assert result["efficiency"] == pytest.approx(
        result["probe_score"] / max(expected_minutes, 1), abs=0.001
    )


def test_attention_burst_triggers_an_intervention(client):
    sid = _subject_with_demo_material(client)
    sess = client.post("/api/sessions", json={"subject_id": sid, "method": "ACTIVE_RECALL"}).json()
    item_id = client.get(f"/api/sessions/{sess['id']}/next-item").json()["id"]
    steady = [45000] * 5
    erratic = [150000, 20000, 160000, 15000, 170000, 140000]
    events, reading = [], None
    for i, ms in enumerate(steady + erratic):
        events.append({"type": "ITEM_ANSWERED", "ts": f"2026-11-07T15:{i:02d}:00Z", "item_id": item_id, "latency_ms": ms})
        reading = client.post(f"/api/sessions/{sess['id']}/events", json={"events": events[-1:]}).json()
    assert reading["attention"]["state"] in ("DRIFTING", "LAPSED")


def test_attention_baseline_learns_across_two_completed_sessions(client):
    sid = _subject_with_demo_material(client)
    for count, ratio in enumerate((1, 2), start=1):
        study = client.post("/api/sessions", json={"subject_id": sid, "method": "ACTIVE_RECALL"}).json()
        path = f"/api/sessions/{study['id']}"
        item = client.get(f"{path}/next-item").json()
        events = [{"type": "ITEM_ANSWERED", "ts": f"2026-11-07T15:{i:02d}:00Z",
                   "item_id": item["id"], "latency_ms": item["expected_seconds"] * 1000 * ratio}
                  for i in range(flow.attention.MIN_WINDOW)]
        assert client.post(f"{path}/events", json={"events": events}).status_code == 200
        assert client.post(f"{path}/finish").status_code == 200
        assert client.post(f"{path}/probe", json={"answers": [], "felt_rating": 4}).status_code == 200
        with Session(db.engine) as session:
            stored = session.get(db.AttentionBaselineRow, flow.DEMO_USER)
            assert stored.n_sessions == count
            assert stored.baseline_ratio == pytest.approx(1 if count == 1 else 1.5)


def test_voice_without_keys_is_502_voice_unavailable(client):
    sid = _subject_with_demo_material(client)
    sess = client.post("/api/sessions", json={"subject_id": sid}).json()
    r = client.get("/api/voice/signed-url", params={"session_id": sess["id"]})
    assert r.status_code == 502 and r.json()["detail"] == "voice_unavailable"


def _story(client, persona):
    sid = client.post("/api/dev/seed", json={"persona": persona}).json()["subject_ids"][0]
    refs = sorted(client.get(f"/api/subjects/{sid}/reflections").json(), key=lambda r: r["ts"])
    return sid, refs


def test_recalibrations_come_every_7_to_9_days(client):
    from datetime import datetime
    from itertools import pairwise
    _, refs = _story(client, "steady")
    days = [datetime.fromisoformat(r["ts"]) for r in refs]
    assert len(refs) == 5 and all(7 <= (b - a).days <= 9 for a, b in pairwise(days))
    assert all(r["explanation"].startswith(flow.DEMO_LABEL) for r in refs)


def test_breakthrough_student_improves_after_each_recalibration(client):
    sid, refs = _story(client, "breakthrough")
    means = [r["evidence"]["mean_probe"] for r in refs]
    assert means == sorted(means) and means[-1] - means[0] > 0.3
    assert [r["diagnosis"] for r in refs][:-1] == ["PLATEAU"] * 4 and refs[-1]["diagnosis"] == "MASTERED"
    insights = client.get(f"/api/subjects/{sid}/insights").json()
    kinds = {e["kind"] for e in insights["timeline"]}
    assert {"SAMPLER_DONE", "RECALIBRATION", "TRIAL_START"} <= kinds


def test_steady_student_performs_about_the_same_each_time(client):
    _, refs = _story(client, "steady")
    means = [r["evidence"]["mean_probe"] for r in refs]
    assert max(means) - min(means) < 0.03


def test_bursts_student_alternates_fatigue_and_recovery(client):
    _, refs = _story(client, "bursts")
    assert [r["diagnosis"] for r in refs][:4] == ["FATIGUE", "ON_TRACK", "FATIGUE", "ON_TRACK"]
    assert refs[0]["decision"]["action"] == "SHORTEN_SESSIONS"


def test_advance_continues_the_same_student(client):
    sid, refs = _story(client, "breakthrough")
    out = client.post("/api/dev/advance-days", json={"days": 8}).json()
    assert len(out["reflections"]) == 1
    assert len(client.get(f"/api/subjects/{sid}/reflections").json()) == len(refs) + 1


def test_readme_ada_trial_is_adopted(client):
    assert client.post("/api/dev/reset").status_code == 200
    seed = client.post("/api/dev/seed").json()
    sid = seed["subject_ids"][0]
    state_url = f"/api/subjects/{sid}/state"
    assert seed["persona"] == "ada"
    assert client.get(state_url).json()["plan"]["method"] == "PRACTICE_TEST"
    refs = client.get(f"/api/subjects/{sid}/reflections").json()
    assert refs[0]["diagnosis"] == "FATIGUE"
    assert refs[0]["decision"]["action"] == "SHORTEN_SESSIONS"

    def advance():
        result = client.post("/api/dev/advance-days", json={"days": 7})
        assert result.status_code == 200
        return result.json()["reflections"][0]

    started = advance()
    assert started["diagnosis"] == "PLATEAU"
    assert started["decision"]["method"] == "FEYNMAN"
    assert started["evidence"]["trial_previous_method"] == "PRACTICE_TEST"
    assert client.get(state_url).json()["plan"]["mode"] == "TRIAL"

    completed = advance()
    assert completed["evidence"]["trial_outcome"] == "adopted"
    assert completed["evidence"]["trial_delta"] >= 0.05
    assert completed["evidence"]["trial_sessions"] == 7
    plan = client.get(state_url).json()["plan"]
    assert (plan["method"], plan["mode"], plan["trial_until"]) == ("FEYNMAN", "ADAPTIVE", None)
    timeline = client.get(f"/api/subjects/{sid}/insights").json()["timeline"]
    ends = [entry for entry in timeline if entry["kind"] == "TRIAL_END"]
    assert len(ends) == 1 and "Keeping Feynman" in ends[0]["label"]
    upcoming = client.post("/api/sessions", json={"subject_id": sid}).json()
    assert (upcoming["method"], upcoming["mode"]) == ("FEYNMAN", "ADAPTIVE")


@pytest.mark.parametrize(("scores", "expected", "method"), [
    ([0.65, 0.65], "adopted", "FEYNMAN"),
    ([0.64, 0.64], "reverted", "PRACTICE_TEST"),
    ([0.9], "insufficient_data", "PRACTICE_TEST"),
    ([], "insufficient_data", "PRACTICE_TEST"),
])
def test_live_trial_expiry_uses_only_this_trial_and_its_comparator(client, scores, expected, method):
    sid = _subject_with_demo_material(client)
    start = flow.clock.now()
    with Session(db.engine) as ses:
        subject = ses.get(db.SubjectRow, sid)
        subject.phase = "ADAPTIVE"
        plan = ses.get(db.PlanRow, sid)
        plan.method, plan.mode = "PRACTICE_TEST", "ADAPTIVE"
        chunk_id = ses.exec(select(db.ChunkRow.id).where(db.ChunkRow.subject_id == sid)).first()

        def add(session, day, method, mode, score):
            session.add(db.SessionRow(subject_id=sid, chunk_id=chunk_id, method=method, mode=mode,
                                  planned_minutes=20, started_at=start + timedelta(days=day), active_minutes=18,
                                  completion=0.9, probe_score=score))

        stats = ses.get(db.MethodStatRow, (sid, "FEYNMAN"))
        stats.alpha, stats.beta = 4, 1
        for day in range(-6, 0):
            add(ses, day, "PRACTICE_TEST", "ADAPTIVE", 0.6)
        add(ses, -7, "FEYNMAN", "TRIAL", 0.99)
        ses.commit()

    started = client.post("/api/agent/reflect", json={"subject_id": sid, "trigger": "MANUAL"}).json()
    assert started["decision"]["method"] == "FEYNMAN"

    with Session(db.engine) as ses:
        # A method override between trial scores must not change the baseline.
        add(ses, -0.5, "ACTIVE_RECALL", "ADAPTIVE", 0.95)
        add(ses, 7, "FEYNMAN", "TRIAL", 0.99)
        for day, score in enumerate(scores, 1):
            add(ses, day, "FEYNMAN", "TRIAL", score)
        ses.commit()

    flow.clock.advance(7)
    result = client.post("/api/sessions", json={"subject_id": sid}).json()
    assert (result["method"], result["mode"]) == (method, "ADAPTIVE")
    assert client.get(f"/api/subjects/{sid}/state").json()["plan"]["trial_until"] is None
    client.get(f"/api/subjects/{sid}/state")
    refs = client.get(f"/api/subjects/{sid}/reflections").json()
    ends = [ref for ref in refs if "trial_outcome" in ref["evidence"]]
    assert len(ends) == 1
    assert ends[0]["evidence"]["trial_outcome"] == expected
    assert ends[0]["evidence"]["trial_sessions"] == len(scores)


def test_building_subject_state_keeps_expired_trial_until_public_open(client, monkeypatch, tmp_path):
    # Use separate SQLite connections so the two public requests can contend on the same plan.
    engine = create_engine(f"sqlite:///{tmp_path / 'expiry.db'}", connect_args={"check_same_thread": False})
    db.init_db(engine)
    monkeypatch.setattr(db, "engine", engine)
    sid = _subject_with_demo_material(client)
    with Session(db.engine) as ses:
        stored_plan = ses.get(db.PlanRow, sid)
        stored_plan.mode = "TRIAL"
        stored_plan.trial_until = (flow.clock.now() - timedelta(days=1)).date().isoformat()
        ses.commit()

        subject = ses.get(db.SubjectRow, sid)
        rows = flow._completed(ses, sid)
        view = flow._build_subject_state(subject, rows, flow._history(rows),
                                        flow._plan(ses, sid), flow._stats(ses, sid))
        assert view.plan.mode == "TRIAL"
        ses.refresh(stored_plan)
        assert stored_plan.mode == "TRIAL"
        assert flow.reflections(ses, sid) == []

    state_url = f"/api/subjects/{sid}/state"
    evaluated = Barrier(2)
    trial_result = flow._trial_result

    def evaluate(*args, **kwargs):
        result = trial_result(*args, **kwargs)
        evaluated.wait(timeout=5)
        return result

    monkeypatch.setattr(flow, "_trial_result", evaluate)
    with ThreadPoolExecutor(max_workers=2) as executor:
        responses = list(executor.map(client.get, [state_url, state_url]))
    responses.append(client.get(state_url))
    for response in responses:
        assert response.status_code == 200
        assert response.json()["plan"]["mode"] == "ADAPTIVE"
        assert response.json()["plan"]["trial_until"] is None
    reflections = client.get(f"/api/subjects/{sid}/reflections").json()
    assert len(reflections) == 1
    assert reflections[0]["evidence"]["trial_outcome"] == "insufficient_data"


def test_unknown_persona_is_rejected(client):
    assert client.post("/api/dev/seed", json={"persona": "nobody"}).status_code == 422
    assert [p["key"] for p in client.get("/api/dev/personas").json()] == ["ada", "steady", "breakthrough", "bursts"]


def test_reset_clears_everything(client):
    client.post("/api/dev/seed")
    client.post("/api/dev/reset")
    assert client.get("/api/subjects").json() == []


PASSAGE = ("A hash table stores key-value pairs so that looking up a key takes constant time on average. "
           "Two different keys can land in the same bucket, which is called a collision. "
           "Separate chaining stores a small list in each bucket. "
           "Open addressing probes other slots in a fixed sequence until it finds a free one.")


def _q(prompt, quote, **extra):
    return {"prompt": prompt, "answer": "a", "quote": quote, **extra}


def test_bank_keeps_only_items_quoted_from_the_passage():
    raw = {
        "key_points": [{"point": "Lookup is constant time on average.", "quote": "looking up a key takes constant time on average"},
                       {"point": "Hash tables were invented in 1953.", "quote": "invented by Hans Luhn in 1953"}],
        "recall": [_q("What is a collision?", "Two different keys can land in the same bucket"),
                   _q("Who invented it?", "NOT_IN_PASSAGE")],
        "mcq": [_q("Good", "Separate chaining stores a small list in each bucket",
                   options=["a", "b", "c", "d"]),
                _q("Key missing", "Separate chaining stores a small list in each bucket",
                   options=["b", "c", "d", "e"]),
                _q("Duplicate options", "Separate chaining stores a small list in each bucket",
                   options=["a", "a", "c", "d"])],
        "short": [], "probe_mcq": [], "probe_short": [],
    }
    bank = flow.ground_bank(raw, PASSAGE)
    assert "Hash tables were invented in 1953." not in bank["key_points"]
    assert bank["recall"][0]["prompt"] == "What is a collision?"
    assert all(q["prompt"] != "Who invented it?" for q in bank["recall"])
    assert [q["prompt"] for q in bank["mcq"]] == ["Good"]
    assert bank["probe_short"] and all(flow.quoted_in(q["answer"], PASSAGE) for q in bank["probe_short"])
    assert len(bank["key_points"]) >= 3


def test_bank_falls_back_to_the_passage_when_the_llm_is_down(client):
    bank = flow.chunk_bank(PASSAGE + " Deletion uses tombstones so lookups keep probing past removed entries.")
    assert bank["key_points"] and bank["probe_short"]


@pytest.mark.parametrize("line_separated", [False, True])
def test_short_facts_support_practice_and_a_prepared_probe(client, monkeypatch, line_separated):
    notes = ("Atoms contain protons. Electrons surround nuclei. Neutrons lack charge. "
             "Protons repel protons. Atoms form molecules. Covalent bonds share electrons. "
             "Ionic bonds involve attraction. Metals conduct electricity. Water dissolves salts. "
             "Temperature affects reactions. Catalysts speed reactions. Acids donate protons. "
             "Bases accept protons. Indicators change colour. Crystals have ordered structures. "
             "Gases expand freely. Liquids flow readily. Solids retain shape.")
    if line_separated:
        notes = notes.rstrip(".").replace(". ", "\n")
    sid = client.post("/api/subjects", json={"name": "Chemistry", "kind": "KNOWLEDGE"}).json()["id"]
    assert client.post(f"/api/subjects/{sid}/material", json={"text": notes}).status_code == 200
    response = client.post("/api/sessions", json={"subject_id": sid, "method": "PRACTICE_TEST"})
    assert response.status_code == 200
    path = f"/api/sessions/{response.json()['id']}"
    item = client.get(f"{path}/next-item").json()
    assert item["kind"] == "SHORT_ANSWER"
    assert client.post(f"{path}/probe", json={"answers": [], "felt_rating": 4}).status_code == 409

    def unavailable(_):
        pytest.fail("finish should use the probe prepared at session creation")

    monkeypatch.setattr(flow, "chunk_bank", unavailable)
    probe = client.post(f"{path}/finish").json()["probe_items"]
    assert len({q["prompt"] for q in probe}) == 5
    assert item["prompt"] not in {q["prompt"] for q in probe}
    assert client.post(f"{path}/finish").json()["probe_items"] == probe
    complete = client.post(f"{path}/probe", json={"answers": [], "felt_rating": 4})
    assert complete.status_code == 200
    assert complete.json()["probe_score"] == 0


def test_insufficient_facts_reject_session_without_writing_rows(client):
    sid = client.post("/api/subjects", json={"name": "Chemistry", "kind": "KNOWLEDGE"}).json()["id"]
    assert client.post(f"/api/subjects/{sid}/material",
                       json={"text": "Atoms contain protons. " * 20}).status_code == 200
    response = client.post("/api/sessions", json={"subject_id": sid, "method": "PRACTICE_TEST"})
    assert response.status_code == 422
    assert "more distinct facts" in response.json()["detail"]
    with Session(db.engine) as session:
        assert session.exec(select(db.SessionRow)).all() == []
        assert session.exec(select(db.ItemRow)).all() == []


def test_pdf_material_is_read_with_ingest(client, monkeypatch):
    import base64
    monkeypatch.setattr(flow.ingest, "extract_text", lambda pdf: flow.DEMO_MATERIAL if pdf == b"%PDF-fake" else "")
    sid = client.post("/api/subjects", json={"name": "Data Structures", "kind": "PERFORMANCE"}).json()["id"]
    body = {"title": "notes.pdf", "pdf_base64": base64.b64encode(b"%PDF-fake").decode()}
    r = client.post(f"/api/subjects/{sid}/material", json=body)
    assert r.status_code == 200 and r.json()["chunk_count"] == 3


def test_unreadable_pdf_asks_to_paste(client):
    import base64
    import io

    from pypdf import PdfWriter
    buf = io.BytesIO()
    writer = PdfWriter()
    writer.add_blank_page(width=200, height=200)
    writer.write(buf)
    sid = client.post("/api/subjects", json={"name": "Maths", "kind": "KNOWLEDGE"}).json()["id"]
    for payload in (base64.b64encode(buf.getvalue()).decode(), "not base64!!"):
        r = client.post(f"/api/subjects/{sid}/material", json={"pdf_base64": payload})
        assert r.status_code == 422 and "paste" in r.json()["detail"]


def test_insights_carry_active_minutes(client):
    client.post("/api/dev/seed")
    rows = client.get("/api/subjects/1/insights").json()["attention_by_session"]
    assert rows and all(r["active_minutes"] > 0 for r in rows)
