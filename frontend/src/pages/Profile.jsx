import { useState } from "react";
import { ShieldCheck, UserRound, KeyRound } from "lucide-react";
import { apiRequest } from "../api.js";

export default function Profile({ user, role }) {
  const [current,setCurrent]=useState(""),[password,setPassword]=useState(""),[confirm,setConfirm]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
  async function change(e){
    e.preventDefault();setError("");
    if(password!==confirm)return setError("New passwords do not match.");
    setBusy(true);
    try{const result=await apiRequest("/api/profile/password","POST",{currentPassword:current,newPassword:password});setCurrent("");setPassword("");setConfirm("");alert(result.message);window.dispatchEvent(new Event("session-expired"));}
    catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return <>
    <header className="workspace-header"><div><h1>My profile</h1><p>Manage your authenticated account.</p></div></header>
    <section className="panel route-panel profile-panel">
      <div className="profile-avatar"><UserRound size={29}/></div>
      <h2>{user}</h2><div className="profile-role"><ShieldCheck size={18}/> {role==="admin"?"Administrator":"Staff"}</div>
      <div className="profile-info"><strong>Access permissions</strong><p>{role==="admin"?"Manage inventory, masters, users, returns, payments, business settings and audit history.":"Manage stock, record orders, view invoices, reports and alerts. Administrative changes and reversals are restricted."}</p></div>
    </section>
    <section className="panel route-panel profile-panel">
      <div className="panel-heading"><div><h2>Change password</h2><p>Changing your password signs out all active sessions.</p></div><KeyRound size={23}/></div>
      {error&&<div className="route-error" role="alert">{error}</div>}
      <form className="password-form" onSubmit={change}>
        <div className="field"><label htmlFor="current-password">Current password</label><input id="current-password" type="password" autoComplete="current-password" required value={current} onChange={e=>setCurrent(e.target.value)} disabled={busy}/></div>
        <div className="field"><label htmlFor="new-password">New password</label><input id="new-password" type="password" autoComplete="new-password" minLength={12} required value={password} onChange={e=>setPassword(e.target.value)} disabled={busy}/></div>
        <div className="field"><label htmlFor="confirm-password">Confirm new password</label><input id="confirm-password" autoComplete="new-password" type="password" minLength={12} required value={confirm} onChange={e=>setConfirm(e.target.value)} disabled={busy}/></div>
        <small>At least 12 characters, at most 72 UTF-8 bytes.</small><button className="button button-primary" disabled={busy}>{busy?"Saving…":"Change password"}</button>
      </form>
    </section>
  </>;
}
