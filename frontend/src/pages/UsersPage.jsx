import Pagination, { usePagination } from "../components/Pagination.jsx";
import { useState } from "react";
import { Plus, Trash2, KeyRound, RefreshCw } from "lucide-react";
import { apiRequest } from "../api.js";
import { useRecords } from "./OrderPages.jsx";

export default function UsersPage({ notify }) {
  const {records, loading, error, reload} = useRecords("/api/users");
  const [username,setUsername] = useState("");
  const [password,setPassword] = useState("");
  const [role,setRole] = useState("staff");
  const [busy,setBusy] = useState(false);
  const [message,setMessage] = useState("");
  const [resetTarget,setResetTarget] = useState(null);
  const [newPassword,setNewPassword] = useState("");
  const [search,setSearch] = useState("");
  const [roles,setRoles] = useState({});
  const filtered = records.filter(u => (u.username+" "+u.role).toLowerCase().includes(search.trim().toLowerCase()));

  const pagination = usePagination(filtered, search);
  async function action(handler) {
    setBusy(true); setMessage("");
    try { const result = await handler(); notify(result.message); await reload(); return true; }
    catch (err) { setMessage(err.message); return false; }
    finally { setBusy(false); }
  }

  async function create(event) {
    event.preventDefault();
    if (await action(()=>apiRequest("/api/users","POST",{username:username.trim(),password,role}))) {
      setUsername("");setPassword("");setRole("staff");
    }
  }

  async function changeRole(user) {
    const next=roles[user.id] || user.role;
    if (next===user.role || !window.confirm("Change "+user.username+" to "+next+"? Their session will expire.")) return;
    if (await action(()=>apiRequest("/api/users/"+user.id,"PUT",{role:next}))) setRoles(old=>({...old,[user.id]:undefined}));
  }

  async function reset(event) {
    event.preventDefault();
    if (await action(()=>apiRequest("/api/users/"+resetTarget.id+"/password","POST",{password:newPassword}))) {
      setResetTarget(null);setNewPassword("");
    }
  }

  async function remove(user) {
    if (!window.confirm("Delete account "+user.username+"? Their transaction history will remain."))return;
    if (await action(()=>apiRequest("/api/users/"+user.id,"DELETE")) && resetTarget?.id===user.id) {setResetTarget(null);setNewPassword("");}
  }

  return <>
    <header className="workspace-header"><div><h1>Manage users</h1><p>Create accounts and manage Admin and Staff access.</p></div></header>
    {(message||error)&&<div className="route-error" role="alert">{message||error}</div>}
    <section className="panel route-panel">
      <div className="panel-heading"><div><h2>Create user</h2><p>Passwords are securely hashed and never displayed in the user list.</p></div></div>
      <form className="users-form" onSubmit={create}>
        <div className="field"><label htmlFor="new-username">Username</label><input id="new-username" value={username} onChange={e=>setUsername(e.target.value)} minLength={3} maxLength={50} autoComplete="off" required disabled={busy}/></div>
        <div className="field"><label htmlFor="new-password">Password (min. 12 characters)</label><input id="new-password" type="password" minLength={12} maxLength={72} autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)} required disabled={busy}/></div>
        <div className="field"><label htmlFor="new-role">Role</label><select id="new-role" value={role} onChange={e=>setRole(e.target.value)} disabled={busy}><option value="staff">Staff</option><option value="admin">Admin</option></select></div>
        <button className="button button-primary" disabled={busy||loading||!!error}><Plus size={17}/> Create account</button>
      </form>
    </section>
    {resetTarget && <section className="panel route-panel">
      <div className="panel-heading"><div><h2>Reset password — {resetTarget.username}</h2><p>Existing sessions for this account will be revoked.</p></div><button className="button button-outline" disabled={busy} onClick={()=>{setResetTarget(null);setNewPassword("");}}>Cancel</button></div>
      <form className="module-inline-form" onSubmit={reset}><div className="field"><label htmlFor="reset-password">New password</label><input id="reset-password" type="password" minLength={12} maxLength={72} value={newPassword} onChange={e=>setNewPassword(e.target.value)} autoComplete="new-password" required disabled={busy}/></div><button className="button button-primary" disabled={busy}>Reset password</button></form>
    </section>}
    <section className="panel table-panel">
      <div className="panel-heading table-title"><div><h2>User accounts</h2><p>{records.length} accounts</p></div><button className="button button-outline" onClick={reload} disabled={loading||busy}><RefreshCw size={16}/> Refresh</button></div>
      <div className="table-toolbar"><input aria-label="Search users" type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search username or role…"/></div>
      <div className="table-scroll"><table className="users-table"><thead><tr><th>ID</th><th>Username</th><th>Current role</th><th>Change role</th><th>Actions</th></tr></thead><tbody>
        {!loading&&!error&&pagination.rows.map(user=><tr key={user.id}><td>#{user.id}</td><td><strong>{user.username}</strong>{user.isCurrent&&<span className="self-label"> (you)</span>}</td><td><span className={"status-badge "+(user.role==="admin"?"status-in":"category-unused")}>{user.role==="admin"?"Admin":"Staff"}</span></td>
          <td>{user.isCurrent?"—":<div className="role-editor"><select aria-label={"Role for "+user.username} disabled={busy} value={roles[user.id]||user.role} onChange={e=>setRoles(old=>({...old,[user.id]:e.target.value}))}><option value="staff">Staff</option><option value="admin">Admin</option></select><button className="button button-outline" disabled={busy||!roles[user.id]||roles[user.id]===user.role} onClick={()=>changeRole(user)}>Save</button></div>}</td>
          <td>{user.isCurrent?<small>Current account</small>:<div className="row-actions"><button className="icon-button edit-action" aria-label={"Reset password for "+user.username} title="Reset password" disabled={busy} onClick={()=>{setResetTarget(user);setNewPassword("");window.scrollTo({top:0,behavior:"smooth"});}}><KeyRound size={17}/></button><button className="icon-button delete-action" aria-label={"Delete user "+user.username} title="Delete user" disabled={busy} onClick={()=>remove(user)}><Trash2 size={17}/></button></div>}</td>
        </tr>)}
        {(loading||error||!filtered.length)&&<tr><td colSpan="5" className="route-empty">{loading?"Loading users…":error?"Users unavailable":"No matching users"}</td></tr>}
      </tbody></table></div>{!loading&&!error&&<Pagination controls={pagination}/>}
      <p className="category-note">To avoid losing administrator access, you cannot change, reset or delete your own account here.</p>
    </section>
  </>;
}
