import Pagination, { usePagination } from "../components/Pagination.jsx";
import { useState } from "react";
import { Link } from "react-router-dom";
import { useRecords, orderNumber, dateLabel, localDate, downloadTable } from "./OrderPages.jsx";
import { currency } from "../api.js";
import { Download, RefreshCw } from "lucide-react";
export default function ReturnsReport(){
  const {records,loading,error,reload}=useRecords("/api/returns");
  const [type,setType]=useState(""),[from,setFrom]=useState(""),[to,setTo]=useState("");
  const rows=records.filter(r=>(!type||r.order_type===type)&&(!from||localDate(r.created_at)>=from)&&(!to||localDate(r.created_at)<=to));
  const pagination = usePagination(rows, JSON.stringify([type,from,to]));
  return <>
    <header className="workspace-header"><div><h1>Returns and cancellations</h1><p>Reversal history, filtered by the actual return date.</p></div><button className="button button-primary" disabled={loading||!!error} onClick={()=>downloadTable("returns.csv",["Date","Order","Action","Party","Reason","Credit","Refund","User"],rows.map(r=>[dateLabel(r.created_at),orderNumber({id:r.order_id,order_type:r.order_type}),r.action_type,r.party_name,r.reason,Number(r.subtotal)+Number(r.tax_amount),Number(r.refund_amount),r.recorded_by]))}><Download size={17}/> Export CSV</button></header>
    <div className="module-stats">{[["Reversals",rows.length],["Credits",currency(rows.reduce((s,r)=>s+Number(r.subtotal)+Number(r.tax_amount),0))],["Refunds settled",currency(rows.reduce((s,r)=>s+Number(r.refund_amount),0))]].map(([k,v])=><section className="panel module-stat" key={k}><span>{k}</span><strong>{loading||error?"—":v}</strong></section>)}</div>
    {error&&<div className="route-error">{error}</div>}
    <section className="panel table-panel"><div className="panel-heading table-title"><div><h2>Reversal history</h2><p>{rows.length} records</p></div><button className="button button-outline" onClick={reload} disabled={loading}><RefreshCw size={16}/> Refresh</button></div>
      <div className="report-filter"><div className="field"><label htmlFor="returns-type">Order type</label><select id="returns-type" value={type} onChange={e=>setType(e.target.value)}><option value="">All</option><option value="sale">Sales</option><option value="purchase">Purchases</option></select></div><div className="field"><label htmlFor="returns-from">From date</label><input id="returns-from" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></div><div className="field"><label htmlFor="returns-to">To date</label><input id="returns-to" type="date" value={to} onChange={e=>setTo(e.target.value)}/></div></div>
      {from&&to&&from>to&&<div className="module-message module-error">From date cannot be later than To date.</div>}
      <div className="table-scroll"><table className="order-table"><thead><tr><th>Date</th><th>Order</th><th>Action</th><th>Party</th><th>Reason</th><th>Credit</th><th>Refund</th><th>User</th></tr></thead><tbody>{!loading&&!error&&pagination.rows.map(r=><tr key={r.id}><td>{dateLabel(r.created_at)}</td><td><Link to={"/invoice/"+r.order_id}>{orderNumber({id:r.order_id,order_type:r.order_type})}</Link></td><td>{r.action_type}</td><td>{r.party_name}</td><td className="wrap-cell">{r.reason}</td><td>{currency(Number(r.subtotal)+Number(r.tax_amount))}</td><td>{currency(r.refund_amount)}</td><td>{r.recorded_by}</td></tr>)}{(loading||error||!rows.length)&&<tr><td colSpan={8} className="route-empty">{loading?"Loading…":error?"Returns unavailable":"No reversals found"}</td></tr>}</tbody></table></div>{!loading&&!error&&<Pagination controls={pagination}/>}
    </section>
  </>;
}
