import { FormEvent, useEffect, useState } from "react";
import { copyText, Currency, evenup, groupUrl, GroupSummary } from "../evenupApi";
import "../evenup.css";

type MemberForm = { name: string; bankAccount: string };

export default function EvenUp() {
  const [groups, setGroups] = useState<GroupSummary[] | null>(null);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [currency, setCurrency] = useState<Currency>("RSD");
  const [members, setMembers] = useState<MemberForm[]>([{ name: "Ja", bankAccount: "" }, { name: "", bankAccount: "" }]);
  const [me, setMe] = useState(0);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => { evenup.groups().then(setGroups).catch((e) => setError(e.message)); }, []);

  const setMember = (i: number, patch: Partial<MemberForm>) => setMembers((ms) => ms.map((m, idx) => (idx === i ? { ...m, ...patch } : m)));

  async function create(e: FormEvent) {
    e.preventDefault();
    setError("");
    const filled = members.map((m, i) => ({ ...m, i })).filter((m) => m.name.trim());
    if (filled.length < 2) return setError("Unesi bar dva člana");
    try {
      const g = await evenup.createGroup({
        name: name.trim(),
        currency,
        members: filled.map((m) => ({ name: m.name.trim(), bankAccount: m.bankAccount.trim() || undefined })),
        myMemberIndex: Math.max(0, filled.findIndex((m) => m.i === me)),
      });
      location.href = `/evenup/${g.shareToken}`;
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <>
      <div className="card">
        <h2>EvenUp: podela troškova u društvu</h2>
        <p className="muted small-text">
          Napraviš grupu (vikend, stan, putovanje), uneseš ko je šta platio, a aplikacija izračuna ko kome koliko duguje. Ostali članovi
          ne moraju da imaju nalog: dovoljan im je link grupe.
        </p>
        {error && <p className="error">{error}</p>}
        {!creating && <button onClick={() => setCreating(true)}>+ Nova grupa</button>}
      </div>

      {creating && (
        <form className="card" onSubmit={create}>
          <h2>Nova grupa</h2>
          <div className="row">
            <input style={{ flex: 1 }} placeholder="Naziv (npr. Zlatibor vikend)" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} />
            <select value={currency} onChange={(e) => setCurrency(e.target.value as Currency)}>
              <option value="RSD">RSD</option>
              <option value="EUR">EUR</option>
            </select>
          </div>

          <div className="muted small-text">Članovi (štikliraj ko si ti). Broj računa je opciono i vide ga svi koji imaju link grupe.</div>
          {members.map((m, i) => (
            <div key={i} className="eu-row">
              <input type="radio" name="me" checked={me === i} onChange={() => setMe(i)} style={{ width: "auto" }} title="To sam ja" />
              <input className="eu-grow" placeholder={`Član ${i + 1}`} value={m.name} onChange={(e) => setMember(i, { name: e.target.value })} maxLength={60} />
              <input className="eu-grow" placeholder="Račun (opciono)" value={m.bankAccount} onChange={(e) => setMember(i, { bankAccount: e.target.value })} maxLength={40} />
              {members.length > 2 && <button type="button" className="link" onClick={() => { setMembers(members.filter((_, idx) => idx !== i)); if (me >= i && me > 0) setMe(me - 1); }}>✕</button>}
            </div>
          ))}
          {members.length < 20 && (
            <button type="button" className="secondary" onClick={() => setMembers([...members, { name: "", bankAccount: "" }])}>+ Dodaj člana</button>
          )}
          <div className="row">
            <button type="submit">Napravi grupu</button>
            <button type="button" className="link" onClick={() => setCreating(false)}>Otkaži</button>
          </div>
        </form>
      )}

      <div className="card">
        <h2>Moje grupe</h2>
        {groups === null && !error && <p className="muted">Učitavanje…</p>}
        {groups?.length === 0 && <p className="muted">Još nemaš grupa.</p>}
        <div className="eu-stack">
          {groups?.map((g) => (
            <div key={g.id} className="eu-row">
              <a className="eu-link eu-grow" href={`/evenup/${g.shareToken}`}>
                <span><strong>{g.name}</strong><br /><span className="muted small-text">{g.memberCount} članova · {g.expenseCount} računa · {g.currency}</span></span>
                <span>›</span>
              </a>
              <button className="secondary" onClick={async () => { if (await copyText(groupUrl(g.shareToken))) { setCopied(g.shareToken); setTimeout(() => setCopied(null), 2000); } }}>
                {copied === g.shareToken ? "Kopirano ✓" : "Kopiraj link"}
              </button>
            </div>
          ))}
        </div>
      </div>
    </>
  );
}
