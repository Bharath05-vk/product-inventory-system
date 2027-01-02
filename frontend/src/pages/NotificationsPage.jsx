import { useState } from "react";
import { Link } from "react-router-dom";
import { Bell, AlertTriangle, PackageX, Wallet, CheckCheck, RefreshCw } from "lucide-react";
import { apiRequest, currency } from "../api.js";
import { orderNumber } from "./OrderPages.jsx";

export default function NotificationsPage({ data, error, reload }) {
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState("");
  const [unreadOnly,setUnreadOnly]=useState(false);
  const alerts=(data?.alerts||[]).filter(a=>!unreadOnly||!a.read);
  async function mark(key) {
    setBusy(true);setMessage("");
    try{await apiRequest("/api/notifications/read","POST",{key});await reload();}
    catch(err){setMessage(err.message);}
    finally{setBusy(false);}
  }
  return <>
    <header className="workspace-header"><div><h1>Notifications</h1><p>Live stock warnings and outstanding payment reminders.</p></div><div className="stage-actions"><button className="button button-outline" onClick={reload}><RefreshCw size={16}/> Refresh</button><button className="button button-primary" onClick={()=>mark("all")} disabled={busy||!data?.unread}><CheckCheck size={18}/> Mark all read</button></div></header>
    {(error||message)&&<div className="route-error" role="alert">{message||error}</div>}
    <section className="panel route-panel">
      <div className="panel-heading"><div><h2>{data?.unread??0} unread</h2><p>{data?.alerts?.length??0} active alerts</p></div><label className="refund-check"><input type="checkbox" checked={unreadOnly} onChange={e=>setUnreadOnly(e.target.checked)}/> Unread only</label></div>
      {!alerts.length?<div className="route-empty"><Bell size={24}/><p>{data?"No matching alerts":"Loading notifications…"}</p></div>:<div className="notification-list">{alerts.map(a=>{
        const Icon=a.type==="payment"?Wallet:a.type==="out"?PackageX:AlertTriangle;
        const label=a.type==="payment"?"Outstanding payment":a.type==="out"?"Out of stock":"Low stock";
        return <article className={"notification-row "+(!a.read?"unread":"")} key={a.key}><div className={"notification-icon "+a.type}><Icon size={21}/></div><div className="notification-copy"><small>{label}{!a.read?" · New":""}</small><strong>{a.title}</strong><p>{a.type==="payment"?orderNumber({id:a.orderId,order_type:a.orderType})+" · "+currency(a.outstanding)+(a.orderType==="sale"?" receivable":" payable"):a.quantity+" units available"}</p></div><div className="stage-actions"><Link className="button button-outline" to={a.type==="payment"?"/invoice/"+a.orderId:"/products"}>View</Link>{!a.read&&<button className="button button-outline" disabled={busy} onClick={()=>mark(a.key)}>Mark read</button>}</div></article>;
      })}</div>}
    </section>
  </>;
}
