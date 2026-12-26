import { FormEvent, useEffect, useState } from "react";
import { api, isLoggedIn, setToken } from "./api";
import Overview from "./pages/Overview";
import Budgets from "./pages/Budgets";
import Goals from "./pages/Goals";
import Recurring from "./pages/Recurring";
import Import from "./pages/Import";
import EvenUp from "./pages/EvenUp";
import EvenUpGroup from "./pages/EvenUpGroup";

function Auth({ onDone }: { onDone: () => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  async function submit(e: FormEvent) {
    e.preventDefault();
    try {
      const { token } = await (mode === "login" ? api.login : api.register)(email, password);
      setToken(token);
      onDone();
    } catch (err) {
      setError((err as Error).message);
    }
  }

  return (
    <form className="card" onSubmit={submit}>
      <h1>{mode === "login" ? "Prijava" : "Registracija"}</h1>
      <input type="email" placeholder="E-mail" value={email} onChange={(e) => setEmail(e.target.value)} required />
      <input type="password" placeholder="Lozinka (min. 8 karaktera)" value={password} onChange={(e) => setPassword(e.target.value)} required />
      {error && <p className="error">{error}</p>}
      <button type="submit">{mode === "login" ? "Prijavi se" : "Napravi nalog"}</button>
      <button type="button" className="link" onClick={() => setMode(mode === "login" ? "register" : "login")}>
        {mode === "login" ? "Nemaš nalog? Registruj se" : "Već imaš nalog? Prijavi se"}
      </button>
    </form>
  );
}

const TABS = [
  { id: "pregled", label: "Pregled", monthly: true },
  { id: "budzeti", label: "Budžeti", monthly: true },
  { id: "ciljevi", label: "Ciljevi", monthly: false },
  { id: "ponavljajuce", label: "Ponavljajuće", monthly: false },
  { id: "uvoz", label: "Uvoz", monthly: false },
  { id: "ai", label: "AI asistent", monthly: true },
  { id: "evenup", label: "EvenUp", monthly: false },
] as const;
type TabId = (typeof TABS)[number]["id"];

function Shell({ onLogout }: { onLogout: () => void }) {
  const [tab, setTab] = useState<TabId>("pregled");
  const [month, setMonth] = useState(new Date().toISOString().slice(0, 7));
  const [ready, setReady] = useState(false);

  // Dodaj ponavljajuće stavke za tekući mesec pre prvog prikaza
  useEffect(() => {
    api.runRecurring().catch(() => undefined).finally(() => setReady(true));
  }, []);

  const current = TABS.find((t) => t.id === tab)!;

  return (
    <div className="container">
      <header>
        <h1>Troškovi</h1>
        <div className="header-actions">
          {current.monthly && (
            <input type="month" value={month} onChange={(e) => e.target.value && setMonth(e.target.value)} />
          )}
          <button className="link" onClick={onLogout}>Odjavi se</button>
        </div>
      </header>

      <nav className="tabs">
        {TABS.map((t) => (
          <button key={t.id} className={t.id === tab ? "active" : ""} onClick={() => setTab(t.id)}>
            {t.label}
          </button>
        ))}
      </nav>

      {ready && (
        <>
          {tab === "pregled" && <Overview month={month} setMonth={setMonth} />}
          {tab === "budzeti" && <Budgets month={month} />}
          {tab === "ciljevi" && <Goals />}
          {tab === "ponavljajuce" && <Recurring />}
          {tab === "uvoz" && <Import />}
          {tab === "evenup" && <EvenUp />}
        </>
      )}
    </div>
  );
}

export default function App() {
  const [loggedIn, setLoggedIn] = useState(isLoggedIn());
  const evenupToken = location.pathname.match(/^\/evenup\/([A-Za-z0-9_-]{10,})\/?$/)?.[1];
  if (evenupToken) return <EvenUpGroup token={evenupToken} />;
  return loggedIn ? (
    <Shell onLogout={() => { setToken(null); setLoggedIn(false); }} />
  ) : (
    <Auth onDone={() => setLoggedIn(true)} />
  );
}
