import { useEffect, useMemo, useState } from "react";
import type { ClubData, Member } from "../lib/club";
import type { Session } from "../lib/session";
import * as O from "../lib/clubOps";
import { kvGet, kvSet } from "../lib/store";
import { qrSvg } from "../lib/join";
import { BIB_PREFIX } from "../ui/BibScanner";
import { buildParentSummary } from "../lib/parentView";
import HealthCheck from "../ui/HealthCheck";
import { backupIsStale, backupNow, fetchServerBackup, lastBackupAt } from "../lib/autoBackup";

const today = () => new Date().toISOString().slice(0, 10);
const thisMonth = () => today().slice(0, 7);
const fmtPace = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}/km`;

/** Fees, kit, volunteers, challenges, injuries, privacy and data tools for coaches. */
export default function ClubTools({ club, setClub, history, setHistory, isCoach, serverUrl = "", token = "" }: {
  club: ClubData; setClub: (c: ClubData) => void; history: Session[]; setHistory: (h: Session[]) => void; isCoach: boolean; serverUrl?: string; token?: string;
}) {
  const base = serverUrl.replace(/\/$/, "");
  const [parentFor, setParentFor] = useState(""), [parentLinks, setParentLinks] = useState<{ token: string; memberId: string }[]>([]);
  const api = async (path: string, init: RequestInit = {}) => {
    const r = await fetch(base + path, { ...init, headers: { "content-type": "application/json", authorization: `Bearer ${token}` } });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error ?? `Server said ${r.status}`); return j;
  };
  // The phone remembers parent links. If the free server restarted and forgot them, put them back with the same address.
  useEffect(() => {
    if (!base || !token) return;
    (async () => {
      const mine = (await kvGet<{ token: string; memberId: string }[]>("parentLinks")) ?? [];
      let onServer: { token: string; memberId: string }[] = [];
      try { onServer = await api("/parent-links"); } catch { return; }
      for (const l of mine.filter((m) => !onServer.some((s) => s.token === m.token))) {
        const m = club.members.find((x) => x.id === l.memberId); if (!m) continue;
        try { await api("/parent-links", { method: "POST", body: JSON.stringify({ memberId: m.id, token: l.token, summary: buildParentSummary(m, history, today()) }) }); onServer.push(l); } catch { /* try next time */ }
      }
      setParentLinks(onServer); kvSet("parentLinks", onServer);
      // Same for the backup: if the server has none, send one now.
      try { await api("/backup"); } catch (e) { if (/No backup/.test((e as Error).message)) backupNow(serverUrl, token, club, history, ops).catch(() => {}); }
    })();
  }, [base, token, club.members.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (parentLinks.length) kvSet("parentLinks", parentLinks); }, [parentLinks]);
  const makeParentLink = async (memberId: string) => {
    const m = club.members.find((x) => x.id === memberId); if (!m) return;
    try {
      const { token: t } = await api("/parent-links", { method: "POST", body: JSON.stringify({ memberId, summary: buildParentSummary(m, history, today()) }) });
      setParentLinks([...parentLinks.filter((l) => l.memberId !== memberId), { token: t, memberId }]);
      setMsg(`Parent link for ${m.name} is ready.`);
    } catch (e) { setMsg((e as Error).message === "Failed to fetch" ? "Cannot reach the club server." : (e as Error).message); }
  };
  const [ops, setOpsState] = useState<O.ClubOps>(O.emptyOps());
  const [msg, setMsg] = useState("");
  useEffect(() => { kvGet<O.ClubOps>("ops").then((v) => v && setOpsState({ ...O.emptyOps(), ...v })); }, []);
  const setOps = (o: O.ClubOps) => { setOpsState(o); kvSet("ops", o); };
  const run = (f: () => O.ClubOps, ok?: string) => { try { setOps(f()); setMsg(ok ?? ""); } catch (e) { setMsg((e as Error).message); } };
  const members = club.members.filter((m) => m.active);
  const name = (id: string) => club.members.find((m) => m.id === id)?.name ?? "Former member";

  const [period, setPeriod] = useState(thisMonth());
  const owing = useMemo(() => O.unpaid(ops, club.members, period), [ops, club.members, period]);
  const rotm = useMemo(() => O.runnerOfTheMonth(history, club.members, thisMonth()), [history, club.members]);
  const flags = useMemo(() => O.injuryFlags(ops, club.members, today()), [ops, club.members]);
  const challenge = ops.challenges.find((c) => c.month === thisMonth());
  const progress = useMemo(() => (challenge ? O.challengeProgress(challenge, history, club.members) : null), [challenge, history, club.members]);

  const [kit, setKit] = useState({ name: "", size: "", stock: 1 });
  const [loan, setLoan] = useState({ itemId: "", memberId: "" });
  const [shift, setShift] = useState({ date: today(), role: O.VOLUNTEER_ROLES[0], name: "" });
  const [ch, setCh] = useState({ title: "", targetKm: 100 });
  const [inj, setInj] = useState({ memberId: "", area: O.INJURY_AREAS[0], level: 1 as 0 | 1 | 2 | 3, note: "" });
  const [season, setSeason] = useState("");
  const [eraseId, setEraseId] = useState("");

  const download = (text: string, file: string) => {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "application/json" })); a.download = file; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  const printBibs = () => {
    const w = window.open("", "_blank"); if (!w) { setMsg("Allow pop-ups to print bib sheets."); return; }
    const cards = members.filter((m) => m.bib).map((m) => `<div class="bib"><div class="n">${m.bib}</div><div class="nm">${m.name.split(/\s+/)[0]}</div>${qrSvg(`${BIB_PREFIX}${m.bib}`)}</div>`).join("");
    w.document.write(`<!doctype html><title>IPAC bibs</title><style>body{font-family:sans-serif}.bib{display:inline-block;width:45%;margin:1%;border:2px solid #000;text-align:center;padding:8px;page-break-inside:avoid}.n{font-size:72px;font-weight:800}.nm{font-size:20px}svg{width:110px;height:110px}</style>${cards || "<p>No members have bib numbers yet.</p>"}<script>window.print()<\/script>`);
    w.document.close();
  };

  return (
    <>
      <HealthCheck club={club} serverUrl={serverUrl} token={token} />
      {msg && <p role="status" className="ipac-hint">{msg}</p>}

      <section className="ipac-card">
        <h2>This month</h2>
        <p>{rotm ? <>Runner of the Month: <strong>{rotm.member.name}</strong> ({rotm.sessions} sessions). Showing up counts most.</> : "No sessions yet this month."}</p>
        {challenge && progress ? (
          <>
            <p><strong>{challenge.title}</strong>: {progress.totalKm} of {progress.targetKm} km ({progress.percent}%)</p>
            <div style={{ background: "rgba(255,255,255,0.1)", borderRadius: 8, height: 14 }} aria-label={`${progress.percent}% done`}><div style={{ width: `${progress.percent}%`, background: "var(--neon-green, #39d353)", height: 14, borderRadius: 8 }} /></div>
            <ol>{progress.top.map((t) => <li key={t.memberId}>{t.name}: {t.km} km</li>)}</ol>
          </>
        ) : isCoach ? (
          <div className="ipac-form">
            <input aria-label="Challenge title" placeholder="Challenge, e.g. Run 500 km as a club" value={ch.title} onChange={(e) => setCh({ ...ch, title: e.target.value })} />
            <input aria-label="Target km" type="number" min={1} value={ch.targetKm} onChange={(e) => setCh({ ...ch, targetKm: +e.target.value })} />
            <button className="ipac-btn ipac-btn-primary" onClick={() => ch.title.trim() && setOps({ ...ops, challenges: [...ops.challenges, { id: crypto.randomUUID(), month: thisMonth(), title: ch.title.trim(), targetKm: ch.targetKm }] })}>Start this month's challenge</button>
          </div>
        ) : <p className="ipac-hint">No challenge this month yet.</p>}
      </section>

      <section className="ipac-card">
        <h2>How are your legs?</h2>
        <div className="ipac-form">
          <select aria-label="Runner" value={inj.memberId} onChange={(e) => setInj({ ...inj, memberId: e.target.value })}><option value="">Who is checking in?</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
          <select aria-label="Sore area" value={inj.area} onChange={(e) => setInj({ ...inj, area: e.target.value })}>{O.INJURY_AREAS.map((a) => <option key={a}>{a}</option>)}</select>
          {inj.area !== "Nothing sore" && <select aria-label="How bad" value={inj.level} onChange={(e) => setInj({ ...inj, level: +e.target.value as 1 | 2 | 3 })}><option value={1}>A little sore</option><option value={2}>Sore when running</option><option value={3}>Hurts, cannot run properly</option></select>}
          <button className="ipac-btn ipac-btn-primary" disabled={!inj.memberId} onClick={() => run(() => O.addInjuryCheck(ops, inj.memberId, today(), inj.area, inj.level, inj.note), "Thanks, the coach can see it.")}>Check in</button>
        </div>
        {isCoach && (flags.length ? <ul className="ipac-list">{flags.map((f) => <li key={f.member.id}><strong>{f.member.name}</strong>: {f.reason}</li>)}</ul> : <p className="ipac-hint">Nobody is flagged as sore.</p>)}
      </section>

      <section className="ipac-card">
        <h2>Season progress</h2>
        <select aria-label="Runner for season" value={season} onChange={(e) => setSeason(e.target.value)}><option value="">Pick a runner</option>{club.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
        {season && (() => { const rows = O.seasonPaceByMonth(history, season); return rows.length ? <table className="ipac-table"><thead><tr><th>Month</th><th>Average pace</th><th>Races</th></tr></thead><tbody>{rows.map((r) => <tr key={r.month}><td>{r.month}</td><td>{fmtPace(r.paceSec)}</td><td>{r.runs}</td></tr>)}</tbody></table> : <p className="ipac-hint">No race times yet.</p>; })()}
      </section>

      {isCoach && <>
        <section className="ipac-card">
          <h2>Club fees</h2>
          <div className="ipac-form">
            <input aria-label="Month" type="month" value={period} onChange={(e) => setPeriod(e.target.value)} />
            <input aria-label="Fee in rand" type="number" min={1} value={ops.feeAmountRand} onChange={(e) => setOps({ ...ops, feeAmountRand: +e.target.value || 0 })} />
          </div>
          <p className="ipac-hint">Records only. The app never takes payments.</p>
          {owing.length === 0 ? <p>Everyone has paid for {period}.</p> : (
            <ul className="ipac-list">{owing.map((m: Member) => (
              <li key={m.id}>{m.name}{" "}
                <button className="ipac-btn ipac-btn-outline" onClick={() => run(() => O.recordFee(ops, m.id, period), `${m.name} marked as paid.`)}>Paid R{ops.feeAmountRand}</button>{" "}
                <a className="ipac-btn ipac-btn-quiet" target="_blank" rel="noreferrer" href={O.whatsappLink(O.feeReminderText(m, period, ops.feeAmountRand), m.guardian?.phone || m.emergency?.phone)}>WhatsApp reminder</a>
              </li>))}</ul>
          )}
        </section>

        <section className="ipac-card">
          <h2>Kit</h2>
          <div className="ipac-form">
            <input aria-label="Item" placeholder="Item, e.g. Club vest" value={kit.name} onChange={(e) => setKit({ ...kit, name: e.target.value })} />
            <input aria-label="Size" placeholder="Size" value={kit.size} onChange={(e) => setKit({ ...kit, size: e.target.value })} />
            <input aria-label="How many" type="number" min={0} value={kit.stock} onChange={(e) => setKit({ ...kit, stock: +e.target.value })} />
            <button className="ipac-btn ipac-btn-primary" onClick={() => run(() => O.addKit(ops, kit.name, kit.size, kit.stock))}>Add</button>
          </div>
          <ul className="ipac-list">{ops.kit.map((k) => <li key={k.id}>{k.name} ({k.size}): {k.stock} in stock</li>)}</ul>
          {ops.kit.length > 0 && <div className="ipac-form">
            <select aria-label="Item to lend" value={loan.itemId} onChange={(e) => setLoan({ ...loan, itemId: e.target.value })}><option value="">Item</option>{ops.kit.map((k) => <option key={k.id} value={k.id}>{k.name} ({k.size})</option>)}</select>
            <select aria-label="Lend to" value={loan.memberId} onChange={(e) => setLoan({ ...loan, memberId: e.target.value })}><option value="">To whom</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
            <button className="ipac-btn ipac-btn-outline" disabled={!loan.itemId || !loan.memberId} onClick={() => run(() => O.lendKit(ops, loan.itemId, loan.memberId))}>Hand out</button>
          </div>}
          <ul className="ipac-list">{ops.loans.filter((l) => !l.returnedAt).map((l) => <li key={l.id}>{name(l.memberId)} has {ops.kit.find((k) => k.id === l.itemId)?.name} <button className="ipac-btn ipac-btn-quiet" onClick={() => setOps(O.returnKit(ops, l.id))}>Returned</button></li>)}</ul>
        </section>

        <section className="ipac-card">
          <h2>Volunteers</h2>
          <div className="ipac-form">
            <input aria-label="Date" type="date" value={shift.date} onChange={(e) => setShift({ ...shift, date: e.target.value })} />
            <select aria-label="Role" value={shift.role} onChange={(e) => setShift({ ...shift, role: e.target.value })}>{O.VOLUNTEER_ROLES.map((r) => <option key={r}>{r}</option>)}</select>
            <input aria-label="Volunteer name" placeholder="Name" value={shift.name} onChange={(e) => setShift({ ...shift, name: e.target.value })} />
            <button className="ipac-btn ipac-btn-primary" onClick={() => run(() => O.addShift(ops, shift.date, shift.role, shift.name))}>Add</button>
          </div>
          <ul className="ipac-list">{ops.shifts.filter((s) => s.date >= today()).sort((a, b) => a.date.localeCompare(b.date)).map((s) => <li key={s.id}>{s.date}: {s.role}, {s.name} <button className="ipac-btn ipac-btn-quiet" onClick={() => setOps({ ...ops, shifts: ops.shifts.filter((x) => x.id !== s.id) })}>Remove</button></li>)}</ul>
          {O.openRoles(ops, shift.date).length > 0 && <p className="ipac-hint">Still needed on {shift.date}: {O.openRoles(ops, shift.date).join(", ")}. <a target="_blank" rel="noreferrer" href={O.whatsappLink(`IPAC needs help on ${shift.date}: ${O.openRoles(ops, shift.date).join(", ")}. Reply if you can help!`)}>Ask on WhatsApp</a></p>}
        </section>

        <section className="ipac-card">
          <h2>Sponsors</h2>
          <p className="ipac-hint">Numbers to show sponsors what their support does.</p>
          <ul className="ipac-list">{club.sponsors.map((s) => {
            const st = O.challengeProgress({ id: "", month: thisMonth(), title: "", targetKm: 1 }, history, club.members);
            return <li key={s.name}><strong>{s.name}</strong>: {members.length} active athletes supported, {history.filter((h) => h.date.startsWith(thisMonth())).length} sessions and {st.totalKm} km run this month.</li>;
          })}</ul>
          {club.sponsors.length === 0 && <p className="ipac-hint">Add sponsors in the club admin section.</p>}
        </section>

        <section className="ipac-card">
          <h2>Parent view</h2>
          <p className="ipac-hint">A private, read-only page for a guardian: first name, attendance, recent runs and bests. No contact details. You can turn it off any time.</p>
          {!base || !token ? <p className="ipac-hint">Needs the club server address and coach token (above).</p> : <>
            <div className="ipac-form">
              <select aria-label="Athlete for parent link" value={parentFor} onChange={(e) => setParentFor(e.target.value)}><option value="">Pick an athlete</option>{members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
              <button className="ipac-btn ipac-btn-primary" disabled={!parentFor} onClick={() => makeParentLink(parentFor)}>Make or refresh link</button>
            </div>
            <ul className="ipac-list">{parentLinks.map((l) => {
              const m = club.members.find((x) => x.id === l.memberId), url = `${base}/parent/${l.token}`;
              return <li key={l.token}>{m?.name ?? "Former member"}: <a href={url} target="_blank" rel="noreferrer">open</a>{" "}
                {m && <a className="ipac-btn ipac-btn-quiet" target="_blank" rel="noreferrer" href={O.whatsappLink(`Hi, here is ${m.name.split(/\s+/)[0]}'s private page from Ivory Park Athletics Club: ${url}`, m.guardian?.phone)}>Send on WhatsApp</a>}{" "}
                {m && <button className="ipac-btn ipac-btn-quiet" onClick={() => makeParentLink(m.id)}>Update</button>}{" "}
                <button className="ipac-btn ipac-btn-quiet" onClick={() => api(`/parent-links/${l.token}`, { method: "DELETE" }).then(() => setParentLinks(parentLinks.filter((x) => x.token !== l.token))).catch((e) => setMsg(e.message))}>Turn off</button></li>;
            })}</ul>
          </>}
        </section>

        <section className="ipac-card">
          <h2>Race day</h2>
          <button className="ipac-btn ipac-btn-outline" onClick={printBibs}>Print bib sheets with QR codes</button>
        </section>

        <section className="ipac-card">
          <h2>Data and privacy</h2>
          <p className={backupIsStale() ? "ipac-err" : "ipac-hint"}>{lastBackupAt() ? `Last backup: ${new Date(lastBackupAt()).toLocaleString()}.` : "Never backed up."} {backupIsStale() && "Back up now: if this phone is lost, the club's data goes with it."} The app also backs up by itself a minute after changes when the server is set.</p>
          <div className="ipac-row2">
            <button className="ipac-btn ipac-btn-primary" onClick={async () => setMsg((await backupNow(serverUrl, token, club, history, ops)).message)}>Back up now</button>
            <button className="ipac-btn ipac-btn-quiet" disabled={!base || !token} onClick={async () => {
              try {
                const b = await fetchServerBackup(serverUrl, token);
                if (!window.confirm(`Replace this phone's club data with the server backup from ${new Date(b.at).toLocaleString()} (${b.club.members.length} members, ${b.history.length} sessions)?`)) return;
                setClub(b.club); setHistory(b.history); kvSet("history", b.history); setOps(b.ops); setMsg("Restored from the server backup.");
              } catch (e) { setMsg((e as Error).message === "Failed to fetch" ? "Cannot reach the club server." : (e as Error).message); }
            }}>Restore from server backup</button>
          </div>
          <button className="ipac-btn ipac-btn-outline" onClick={() => download(O.exportAll(club, history, ops), `ipac-export-${today()}.json`)}>Export everything (one file)</button>
          <h3 style={{ marginTop: 12 }}>Delete a person's data (POPIA request)</h3>
          <div className="ipac-form">
            <select aria-label="Person to delete" value={eraseId} onChange={(e) => setEraseId(e.target.value)}><option value="">Pick a person</option>{club.members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</select>
            <button className="ipac-btn ipac-btn-quiet" disabled={!eraseId} onClick={() => {
              const who = name(eraseId);
              if (!window.confirm(`Delete everything about ${who} from this phone? Their results stay in club totals as "Former member". This cannot be undone.`)) return;
              const out = O.eraseMember(club, history, ops, eraseId);
              setClub(out.club); setHistory(out.history); kvSet("history", out.history); setOps(out.ops); setEraseId("");
              setMsg(`${who} was deleted from this phone. If the club uses Supabase, also run ipac_erase_athlete there.`);
            }}>Delete permanently</button>
          </div>
        </section>
      </>}

      <section className="ipac-card">
        <h2>Privacy notice</h2>
        <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", fontSize: "0.85rem" }}>{O.PRIVACY_NOTICE}</pre>
      </section>
    </>
  );
}
