import Pagination, { usePagination } from "../components/Pagination.jsx";
import { useState } from "react";
import { Download, RefreshCw } from "lucide-react";
import { currency, number } from "../api.js";
import { useRecords, OrderTable, OrderDetail, orderNumber, dateLabel, localDate, downloadTable, orderAmounts, statusLabel } from "./OrderPages.jsx";

const names = {
  activity: "Daily activity report", sales: "Sales report", purchases: "Purchase report",
  "sales-outstanding": "Sales outstanding", "purchase-outstanding": "Purchase outstanding",
  "purchase-details": "Purchase order details"
};

export default function TransactionReports({ mode, role }) {
  const activity = mode === "activity";
  const outstanding = mode.endsWith("outstanding");
  const isPurchase = mode.startsWith("purchase");
  const endpoint = activity ? "/api/movements" : "/api/orders?type=" + (isPurchase ? "purchase" : "sale");
  const {records, loading, error, reload} = useRecords(endpoint);
  const [from,setFrom]=useState(activity ? localDate(new Date()) : "");
  const [to,setTo]=useState("");
  const [viewId,setViewId]=useState(null);
  const [search,setSearch]=useState("");
  const validRange = !from || !to || from <= to;
  const filtered = validRange ? records.filter(r => {
    const day = localDate(r.created_at);
    const text = activity ? r.product_name + " " + r.movement_type + " " + r.created_by : orderNumber(r) + " " + r.party_name;
    return (!from || day>=from) && (!to || day<=to) && (!outstanding || Number(r.outstanding)>0) && text.toLowerCase().includes(search.trim().toLowerCase());
  }) : [];
  const filterKey = JSON.stringify([from,to,search,mode]);
  const pagination = usePagination(filtered, filterKey);
  const total = filtered.reduce((sum,r)=>sum + (activity ? 0 : orderAmounts(r).total),0);
  const taxes = filtered.reduce((sum,r)=>sum + (activity ? 0 : orderAmounts(r).tax),0);
  const paid = filtered.reduce((sum,r)=>sum + (activity ? 0 : orderAmounts(r).paid),0);
  const balance = filtered.reduce((sum,r)=>sum + Number(r.outstanding || 0),0);
  const ins=filtered.reduce((sum,r)=>sum+Math.max(0,Number(r.quantity_change || 0)),0);
  const outs=filtered.reduce((sum,r)=>sum+Math.max(0,-Number(r.quantity_change || 0)),0);
  function exportReport() {
    if (activity) downloadTable("stock-movements.csv",["Date","Product","Type","Change","Stock after","Order ID","User"],filtered.map(r=>[dateLabel(r.created_at),r.product_name,r.movement_type,Number(r.quantity_change),r.quantity_after,r.order_id,r.created_by]));
    else downloadTable(mode+".csv",["Order","Date","Party","Status","Original subtotal","Tax name","Tax rate (%)","Original tax","Original total","Credit","Refund","Net tax","Net total","Net paid","Outstanding","User"],filtered.map(r=>[orderNumber(r),dateLabel(r.created_at),r.party_name,statusLabel(r.order_status),Number(r.subtotal ?? r.order_total),r.tax_name || "",Number(r.tax_rate || 0),Number(r.tax_amount || 0),Number(r.order_total),orderAmounts(r).credit,Number(r.refunded_amount||0),orderAmounts(r).tax,orderAmounts(r).total,orderAmounts(r).paid,Number(r.outstanding),r.created_by]));
  }
  return <>
    <header className="workspace-header"><div><h1>{names[mode]}</h1><p>{activity ? "Recorded stock changes from purchases, sales and manual adjustments." : outstanding ? "Current unpaid balances on matching orders. Dates refer to the original order date." : "Current net order amounts after returns and cancellations. Dates refer to the original order date."}</p></div><button className="button button-primary" disabled={loading || !!error || !validRange} onClick={exportReport}><Download size={17}/> Export CSV</button></header>
    <div className="module-stats">
      {(activity ? [["Stock movements",number(filtered.length)],["Units added",number(ins)],["Units removed",number(outs)]] : [["Orders",number(filtered.length)],["Net order value",currency(total)],["Net tax",currency(taxes)],["Net paid",currency(paid)],["Outstanding",currency(balance)]]).map(([label,value])=><section className="panel module-stat" key={label}><span>{label}</span><strong>{loading||error?"—":value}</strong></section>)}
    </div>
    {viewId!==null && !activity && <OrderDetail id={viewId} isAdmin={role==="admin"} onClose={()=>setViewId(null)} onChanged={reload}/>}
    <section className="panel table-panel">
      <div className="panel-heading table-title"><div><h2>{activity?"Stock movement history":"Order records"}</h2><p>{filtered.length} matching records</p></div><button className="button button-outline" onClick={reload} disabled={loading}><RefreshCw size={16}/> Refresh</button></div>
      <div className="report-filter">
        <div className="field"><label htmlFor="report-from">From date</label><input id="report-from" type="date" value={from} onChange={e=>setFrom(e.target.value)}/></div>
        <div className="field"><label htmlFor="report-to">To date</label><input id="report-to" type="date" value={to} onChange={e=>setTo(e.target.value)}/></div>
        <div className="field report-search"><label htmlFor="report-search">Search</label><input id="report-search" type="search" placeholder={activity?"Product, action or user":"Order or party"} value={search} onChange={e=>setSearch(e.target.value)}/></div>
        <button className="button button-outline" onClick={()=>{setFrom("");setTo("");setSearch("");}}>Clear filters</button>
      </div>
      {!validRange && <div className="module-message module-error">From date must not be later than To date.</div>}
      {error && <div className="module-message module-error" role="alert">{error}</div>}
      {activity ? <><div className="table-scroll"><table className="order-table"><thead><tr><th>Date</th><th>Product</th><th>Movement</th><th>Stock change</th><th>Stock after</th><th>Order</th><th>Recorded by</th></tr></thead><tbody>
        {!loading && !error && pagination.rows.map(r=><tr key={r.id}><td>{dateLabel(r.created_at)}</td><td>{r.product_name}</td><td className="capitalize">{r.movement_type}</td><td className={Number(r.quantity_change)>0?"positive-change":Number(r.quantity_change)<0?"negative-change":""}>{Number(r.quantity_change)>0?"+":""}{r.quantity_change}</td><td>{r.quantity_after}</td><td>{r.order_id?"#"+r.order_id:"—"}</td><td>{r.created_by}</td></tr>)}
        {(loading||error||!filtered.length)&&<tr><td colSpan="7" className="route-empty">{loading?"Loading movements…":error?"Movements unavailable":"No movements for this period"}</td></tr>}
      </tbody></table></div>{!loading && !error && <Pagination controls={pagination}/>}</> : <OrderTable filterKey={filterKey} records={filtered} loading={loading} error={error} onView={id=>{setViewId(id);window.scrollTo({top:0,behavior:"smooth"});}}/>}
    </section>
    {activity && <p className="module-footnote">Stock movement history includes opening stock, purchases, sales, adjustments and reversals recorded by StockFlow.</p>}
  </>;
}
