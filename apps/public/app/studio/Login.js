"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { switchTray } from "@/lib/studio/tray";

export default function Login() {
  const [password, setPassword] = useState("");
  const [said, setSaid] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const go = async (e) => {
    e.preventDefault();
    setBusy(true); setSaid("");
    try {
      const r = await fetch("/api/studio/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ password }) }).then((x) => x.json());
      if (r.ok) { switchTray(true); router.refresh(); return; }
      setSaid(r.error);
    } catch { setSaid("Can't reach the site. Check your connection."); }
    setBusy(false);
  };
  return (
    <form className="filters" style={{ maxWidth: 420 }} onSubmit={go}>
      <label>Password<input type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
      <button className="btn" disabled={busy || !password}>Open the Studio</button>
      {said && <p className="caveat" role="alert" style={{ gridColumn: "1 / -1" }}>{said}</p>}
    </form>
  );
}
