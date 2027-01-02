import { useEffect, useState } from "react";
import { Mail, RefreshCw } from "lucide-react";
import { apiRequest } from "../api.js";
import Pagination, { usePagination } from "../components/Pagination.jsx";

const options = [
  ["stock_enabled","Stock alerts","Daily maximum per product and stock status"],
  ["orders_enabled","Order invoices and return updates","Send an attached PDF to the saved customer or supplier email"],
  ["reminders_enabled","Outstanding payment reminders","Send daily reminders for overdue balances"]
];

export default function EmailSettings() {
  const [prefs,setPrefs]=useState(null);
  const [history,setHistory]=useState([]);
  const [message,setMessage]=useState("");
  const [failed,setFailed]=useState(false);
  const [busy,setBusy]=useState(false);
  const pagination=usePagination(history);
  async function load() {
    try {
      const [p,h]=await Promise.all([apiRequest("/api/email/preferences"),apiRequest("/api/email/history")]);
      setPrefs(p);setHistory(h);
    } catch(error) {setFailed(true);setMessage(error.message);}
  }
  useEffect(()=>{load();},[]);
  async function act(url,method="POST",body) {
    setBusy(true);setFailed(false);setMessage("");
    try {
      const result=await apiRequest(url,method,body);
      setMessage(result.message || "Email preferences saved");
      await load();
    } catch(error){setFailed(true);setMessage(error.message);}
    finally{setBusy(false);}
  }
  return <section className="panel route-panel email-settings">
    <div className="panel-heading"><div><h2>Email automation</h2><p>Enable only for recipients who expect these messages.</p></div><Mail size={22}/></div>
    {message&&<div role="status" className={"module-message "+(failed?"module-error":"")}>{message}</div>}
    {prefs&&<>
      {options.map(([key,label,description])=><label className="email-option" key={key}>
        <input type="checkbox" checked={!!prefs[key]} disabled={busy} onChange={e=>setPrefs({...prefs,[key]:e.target.checked})}/>
        <span><strong>{label}</strong><small>{description}</small></span>
      </label>)}
      <button className="button button-primary" disabled={busy} onClick={()=>act("/api/email/preferences","PUT",Object.fromEntries(options.map(([key])=>[key,!!prefs[key]])))}>Save email preferences</button>
    </>}
    <div className="stage-actions email-actions"><button className="button button-outline" disabled={busy} onClick={()=>act("/api/email/test")}>Send test email</button>
      <button className="button button-outline" disabled={busy} onClick={load}><RefreshCw size={16}/> Refresh history</button></div>
    <h3 className="module-subheading">Email history</h3>
    <div className="table-scroll"><table className="detail-table"><thead><tr><th>Recipient</th><th>Subject</th><th>Status</th><th>Attachment</th><th>Action</th></tr></thead><tbody>
      {pagination.rows.map(h=><tr key={h.id}><td>{h.recipient}</td><td>{h.subject}</td><td>{h.status}{h.error&&<small className="return-items">{h.error}</small>}</td><td>{h.attachment_name||"—"}</td><td>{h.status==="failed"&&<button className="button button-outline" disabled={busy} onClick={()=>act("/api/email/retry/"+h.id)}>Retry</button>}</td></tr>)}
      {!history.length&&<tr><td colSpan={5} className="route-empty">No email history</td></tr>}
    </tbody></table></div>
    <Pagination controls={pagination}/>
    <p className="module-footnote">The latest 100 jobs are shown. Queued messages are normally processed within a minute while the backend and email worker are running.</p>
  </section>;
}
