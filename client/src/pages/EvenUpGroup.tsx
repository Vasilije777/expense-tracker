import QRCode from "qrcode";
import { FormEvent, useEffect, useState } from "react";
import { copyText, Currency, evenup, groupUrl, GroupState, money, Member } from "../evenupApi";
import "../evenup.css";

const today = () => new Date().toISOString().slice(0, 10);

function IpsQr({ value }: { value: string }) {
  const [src, setSrc] = useState("");
  useEffect(() => { QRCode.toDataURL(value, { margin: 1, width: 440, errorCorrectionLevel: "M" }).then(setSrc).catch(() => setSrc("")); }, [value]);
  return src ? <div className="eu-qr"><img src={src} alt="IPS QR kod za uplatu" /></div> : null;
}

export default function EvenUpGroup({ token }: { token: string }) {
  const [state, setState] = useState<GroupState | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const loggedIn = !!localStorage.getItem("token");

  const load = () => evenup.state(token).then((s) => { setState(s); setError(""); }).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [token]);

  const run = async (fn: () => Promise<unknown>, okMsg?: string) => {
    setError(""); setNotice("");
    try { await fn(); if (okMsg) setNotice(okMsg); await load(); } catch (e) { setError((e as Error).message); }
  };

  if (!state) {
    return (
      <div className="container">
        <header><h1>EvenUp</h1></header>
        {error ? <div className="card alert">{error}</div> : <p className="muted">Učitavanje…</p>}
        <a href="/">← Nazad na Troškove</a>
      </div>
    );
  }

  const { group, members, expenses, settlements, balances } = state;
  const name = (id: number) => members.find((m) => m.id === id)?.name ?? "?";

  return (
    <div className="container">
      <header>
        <h1>EvenUp</h1>
        <div className="header-actions"><a href="/">Troškovi</a></div>
      </header>

      <div className="card">
        <h2>{group.name}</h2>
        <div className="muted small-text">{members.length} članova · valuta {group.currency}</div>
        <ShareLink token={group.shareToken} />
        <div className="muted small-text">Svako ko ima ovaj link može da gleda grupu i unosi račune. Čuvaj ga samo među članovima društva.</div>
      </div>

      {error && <div className="card alert">{error}</div>}
      {notice && <div className="card"><span className="eu-ok">{notice}</span></div>}

      <Balances state={state} token={token} name={name} run={run} />
      <AddExpense state={state} token={token} run={run} />

      <div className="card">
        <h2>Računi</h2>
        {expenses.length === 0 && <p className="muted">Još nema računa.</p>}
        {expenses.map((e) => (
          <div key={e.id} className="eu-expense">
            <div className="eu-grow">
              <strong>{e.title}</strong>
              <div className="muted small-text">{e.date} · platio/la: {name(e.paidById)} · podela na {e.splits.length}</div>
            </div>
            <span className="eu-amount">{money(e.amount, e.currency)}</span>
            <button className="link" onClick={() => { if (confirm(`Obrisati račun „${e.title}“?`)) run(() => evenup.deleteExpense(token, e.id)); }} aria-label="Obriši račun">✕</button>
          </div>
        ))}
        {settlements.length > 0 && (
          <>
            <h3>Evidentirane uplate</h3>
            {settlements.map((s) => (
              <div key={s.id} className="eu-expense">
                <div className="eu-grow">{name(s.fromId)} → {name(s.toId)}<div className="muted small-text">{s.createdAt.slice(0, 10)}</div></div>
                <span className="eu-amount">{money(s.amount, s.currency)}</span>
                <button className="link" onClick={() => run(() => evenup.deleteSettlement(token, s.id))} aria-label="Poništi uplatu">poništi</button>
              </div>
            ))}
          </>
        )}
      </div>

      <MembersCard state={state} token={token} run={run} />

      <div className="card">
        <h2>Moji lični Troškovi</h2>
        {!loggedIn && (
          <p className="muted">Da uvezeš svoj udeo u lične Troškove, <a href="/">prijavi se</a> pa se vrati na ovaj link.</p>
        )}
        {loggedIn && state.myMemberId === null && <ClaimMember members={members} token={token} run={run} />}
        {loggedIn && state.myMemberId !== null && (
          <>
            <p className="muted small-text">
              Grupni računi se ne mešaju sa tvojim ličnim bilansom dok ih ne uvezeš. Uvozi se samo tvoj udeo i samo računi u RSD; svaki udeo se uvozi najviše jednom.
            </p>
            <button onClick={() => run(async () => {
              const r = await evenup.importShare(token);
              setNotice(`Uvezeno: ${r.imported}${r.skippedOtherCurrency ? ` (preskočeno ${r.skippedOtherCurrency} u drugoj valuti)` : ""}.`);
            })}>Uvezi moj udeo u Troškove</button>
          </>
        )}
      </div>

      {group.isOwner && <DeleteGroup token={token} />}
    </div>
  );
}

function ShareLink({ token }: { token: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="eu-row">
      <input className="eu-grow" readOnly value={groupUrl(token)} onFocus={(e) => e.currentTarget.select()} />
      <button onClick={async () => { if (await copyText(groupUrl(token))) { setCopied(true); setTimeout(() => setCopied(false), 2000); } }}>
        {copied ? "Kopirano ✓" : "Kopiraj link"}
      </button>
    </div>
  );
}

type Run = (fn: () => Promise<unknown>, okMsg?: string) => Promise<void>;

function Balances({ state, token, name, run }: { state: GroupState; token: string; name: (id: number) => string; run: Run }) {
  const [qrFor, setQrFor] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const { balances, members } = state;
  const byId = new Map<number, Member>(members.map((m) => [m.id, m]));

  return (
    <div className="card">
      <h2>Ko kome duguje</h2>
      {balances.length === 0 && <p className="muted">Kad uneseš prvi račun, ovde se pojavljuje ko kome koliko duguje.</p>}
      {balances.map((cur) => (
        <div key={cur.currency} className="eu-stack">
          <div className="muted">{cur.currency}</div>
          <div className="eu-chips">
            {cur.balances.map((b) => (
              <span key={b.memberId} className={`eu-chip ${b.amount > 0 ? "pos" : b.amount < 0 ? "neg" : ""}`}>
                {name(b.memberId)}: {b.amount > 0 ? "+" : ""}{money(b.amount, cur.currency)}
              </span>
            ))}
          </div>
          {cur.transfers.length === 0 && <div className="eu-ok">Sve je poravnato ✓</div>}
          {cur.transfers.map((t) => {
            const k = `${cur.currency}-${t.fromId}-${t.toId}`;
            const to = byId.get(t.toId);
            return (
              <div key={k} className="eu-transfer">
                <div className="eu-transfer-main">
                  <strong>{name(t.fromId)}</strong> duguje <strong>{name(t.toId)}</strong>
                  <span className="eu-amount">{money(t.amount, cur.currency)}</span>
                </div>
                <div className="eu-row">
                  {to?.bankAccount && (
                    <button className="secondary" onClick={async () => { if (await copyText(to.bankAccount!)) { setCopied(k); setTimeout(() => setCopied(null), 2000); } }}>
                      {copied === k ? "Kopirano ✓" : "Kopiraj račun"}
                    </button>
                  )}
                  {t.ipsQr && <button className="secondary" onClick={() => setQrFor(qrFor === k ? null : k)}>{qrFor === k ? "Sakrij QR" : "IPS QR"}</button>}
                  <button onClick={() => { if (confirm(`Evidentirati da je ${name(t.fromId)} platio/la ${money(t.amount, cur.currency)} osobi ${name(t.toId)}?`)) run(() => evenup.settle(token, { fromId: t.fromId, toId: t.toId, amount: t.amount, currency: cur.currency })); }}>
                    Plaćeno ✓
                  </button>
                </div>
                {qrFor === k && t.ipsQr && <IpsQr value={t.ipsQr} />}
                {!to?.bankAccount && <div className="muted small-text">Dodaj broj računa osobi {name(t.toId)} (kartica Članovi) da se pojavi kopiranje računa{cur.currency === "RSD" ? " i IPS QR" : ""}.</div>}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}

function AddExpense({ state, token, run }: { state: GroupState; token: string; run: Run }) {
  const { members, group, myMemberId } = state;
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState<Currency>(group.currency);
  const [paidBy, setPaidBy] = useState<number>(myMemberId ?? members[0].id);
  const [date, setDate] = useState(today());
  const [mode, setMode] = useState<"equal" | "exact">("equal");
  const [picked, setPicked] = useState<Record<number, boolean>>(() => Object.fromEntries(members.map((m) => [m.id, true])));
  const [exact, setExact] = useState<Record<number, string>>({});
  const [formError, setFormError] = useState("");

  const total = Number(amount.replace(",", "."));
  const chosen = members.filter((m) => picked[m.id] !== false);
  const exactSum = chosen.reduce((s, m) => s + (Number((exact[m.id] ?? "").replace(",", ".")) || 0), 0);
  const left = Math.round((total - exactSum) * 100) / 100;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setFormError("");
    if (!(total > 0)) return setFormError("Unesi iznos");
    if (chosen.length === 0) return setFormError("Izaberi bar jednog učesnika");
    const body = { title: title.trim(), amount: total, currency, paidById: paidBy, date };
    if (mode === "equal") {
      await run(() => evenup.addExpense(token, { ...body, participantIds: chosen.map((m) => m.id) }));
    } else {
      if (left !== 0) return setFormError("Zbir udela mora biti jednak iznosu računa");
      const shares = chosen.map((m) => ({ memberId: m.id, amount: Number((exact[m.id] ?? "").replace(",", ".")) || 0 })).filter((s) => s.amount > 0);
      await run(() => evenup.addExpense(token, { ...body, shares }));
    }
    setTitle(""); setAmount(""); setExact({});
  }

  return (
    <form className="card" onSubmit={submit}>
      <h2>Dodaj račun</h2>
      <input placeholder="Šta je plaćeno (npr. Večera)" value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={100} />
      <div className="eu-row">
        <input className="eu-grow" inputMode="decimal" placeholder="Iznos" value={amount} onChange={(e) => setAmount(e.target.value)} required />
        <select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
          <option value="RSD">RSD</option>
          <option value="EUR">EUR</option>
        </select>
        <input type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
      </div>
      <label className="muted small-text">Ko je platio
        <select value={paidBy} onChange={(e) => setPaidBy(Number(e.target.value))} style={{ width: "100%" }}>
          {members.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
        </select>
      </label>

      <div className="muted small-text">Ko učestvuje</div>
      <div className="eu-participants">
        {members.map((m) => (
          <label key={m.id}>
            <input type="checkbox" checked={picked[m.id] !== false} onChange={(e) => setPicked({ ...picked, [m.id]: e.target.checked })} />
            {m.name}
          </label>
        ))}
      </div>

      <div className="eu-row">
        <button type="button" className={mode === "equal" ? "" : "secondary"} onClick={() => setMode("equal")}>Podeli jednako</button>
        <button type="button" className={mode === "exact" ? "" : "secondary"} onClick={() => setMode("exact")}>Tačni iznosi</button>
      </div>
      {mode === "exact" && (
        <div className="eu-stack">
          {chosen.map((m) => (
            <div key={m.id} className="eu-exact">
              <span>{m.name}</span>
              <input inputMode="decimal" placeholder="0,00" value={exact[m.id] ?? ""} onChange={(e) => setExact({ ...exact, [m.id]: e.target.value })} />
            </div>
          ))}
          <div className={`small-text ${left === 0 ? "eu-ok" : "eu-warn"}`}>{left === 0 ? "Zbir se poklapa ✓" : `Preostalo da se rasporedi: ${money(left, currency)}`}</div>
        </div>
      )}
      {formError && <p className="error">{formError}</p>}
      <button type="submit">Dodaj račun</button>
    </form>
  );
}

function MembersCard({ state, token, run }: { state: GroupState; token: string; run: Run }) {
  const [edits, setEdits] = useState<Record<number, string>>({});
  const [newName, setNewName] = useState("");
  return (
    <div className="card">
      <h2>Članovi</h2>
      <div className="muted small-text">Broj računa se prikazuje svima koji imaju link, pa ga upiši samo ako ti to odgovara. Za IPS QR treba račun u formatu 160-0000000000000-00.</div>
      {state.members.map((m) => {
        const value = edits[m.id] ?? m.bankAccount ?? "";
        const changed = value !== (m.bankAccount ?? "");
        return (
          <div key={m.id} className="eu-member-row">
            <strong>{m.name}</strong>
            <input placeholder="Broj računa (opciono)" value={value} onChange={(e) => setEdits({ ...edits, [m.id]: e.target.value })} maxLength={40} />
            <button className="secondary" disabled={!changed} onClick={() => run(async () => { await evenup.updateMember(token, m.id, { bankAccount: value.trim() || null }); setEdits((x) => { const n = { ...x }; delete n[m.id]; return n; }); })}>
              Sačuvaj
            </button>
          </div>
        );
      })}
      <form className="eu-row" onSubmit={(e) => { e.preventDefault(); run(async () => { await evenup.addMember(token, { name: newName.trim() }); setNewName(""); }); }}>
        <input className="eu-grow" placeholder="Novi član" value={newName} onChange={(e) => setNewName(e.target.value)} maxLength={60} required />
        <button type="submit" className="secondary">+ Dodaj člana</button>
      </form>
    </div>
  );
}

function ClaimMember({ members, token, run }: { members: Member[]; token: string; run: Run }) {
  const free = members.filter((m) => !m.claimed);
  const [id, setId] = useState<number>(free[0]?.id ?? 0);
  if (free.length === 0) return <p className="muted">Svi članovi su već povezani sa nalozima.</p>;
  return (
    <div className="eu-row">
      <span className="muted">Ko si ti u ovoj grupi?</span>
      <select value={id} onChange={(e) => setId(Number(e.target.value))}>
        {free.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
      </select>
      <button onClick={() => run(() => evenup.claim(token, id))}>To sam ja</button>
    </div>
  );
}

function DeleteGroup({ token }: { token: string }) {
  const [sure, setSure] = useState(false);
  return (
    <div className="card">
      {!sure ? (
        <button className="link" onClick={() => setSure(true)}>Obriši grupu</button>
      ) : (
        <div className="eu-row">
          <span>Obrisati celu grupu sa svim računima? Ovo se ne može vratiti.</span>
          <button onClick={async () => { await evenup.deleteGroup(token); location.href = "/"; }}>Da, obriši</button>
          <button className="link" onClick={() => setSure(false)}>Ne</button>
        </div>
      )}
    </div>
  );
}
