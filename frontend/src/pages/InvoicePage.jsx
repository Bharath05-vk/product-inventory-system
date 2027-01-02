import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { Printer, ArrowLeft, Download } from "lucide-react";
import { apiRequest, currency, downloadFile } from "../api.js";
import { orderNumber, dateLabel, orderAmounts, statusLabel } from "./OrderPages.jsx";

export default function InvoicePage({ role }) {
  const { id } = useParams();
  const [record,setRecord] = useState(null);
  const [settings,setSettings] = useState(null);
  const [error,setError] = useState("");
  useEffect(()=>{
    let active=true;
    Promise.all([apiRequest("/api/orders/"+id),apiRequest("/api/settings")])
      .then(([order,config])=>{if(active){setRecord(order);setSettings(config);}})
      .catch(err=>{if(active)setError(err.message);});
    return ()=>{active=false;};
  },[id]);
  if(error) return <section className="panel route-panel"><div className="route-error">{error}</div><Link to="/sales">Back to orders</Link></section>;
  if(!record || !settings) return <section className="panel route-panel">Loading invoice…</section>;
  const sale=record.order_type==="sale";
  const a=orderAmounts(record);
  const documentNumber=(sale?"INV-":"REC-")+orderNumber(record);
  return <>
    <header className="workspace-header invoice-controls"><div><h1>{sale?"Sales invoice":"Purchase receipt"}</h1><p>Download a PDF, print this document, or email it to the saved contact.</p></div><div className="stage-actions"><Link className="button button-outline" to={sale?"/sales":"/purchases"}><ArrowLeft size={17}/> Orders</Link><button className="button button-outline" onClick={async()=>{try{await downloadFile("/api/orders/"+id+"/pdf",documentNumber+".pdf")}catch(e){alert(e.message)}}}><Download size={17}/> Download PDF</button>{role === "admin" && <button className="button button-outline" onClick={async()=>{try{const r=await apiRequest("/api/email/order/"+id,"POST");alert(r.message)}catch(e){alert(e.message)}}}>Email with PDF</button>}<button className="button button-primary" onClick={()=>window.print()}><Printer size={17}/> Print / Save PDF</button></div></header>
    <article className="invoice-paper" id="invoice-print">
      <div className="invoice-head"><div className="invoice-business">{settings.logo&&<img src={settings.logo} alt="Company logo"/>}<h2>{settings.company_name}</h2><p>{settings.address}</p><p>{[settings.email,settings.phone].filter(Boolean).join(" · ")}</p></div><div className="invoice-meta"><h2>{sale?"SALES INVOICE":"PURCHASE RECEIPT"}</h2><strong>{documentNumber}</strong><p>{dateLabel(record.created_at)}</p><span className={"invoice-status "+(record.order_status==="completed"?"":"reversed")}>{statusLabel(record.order_status)}</span></div></div>
      <div className="invoice-party"><small>{sale?"BILL TO":"SUPPLIER"}</small><h3>{record.party_name}</h3><p>{record.contact?.address}</p><p>{[record.contact?.email,record.contact?.phone].filter(Boolean).join(" · ")}</p><small>Order {orderNumber(record)} · Recorded by {record.created_by}</small></div>
      <table className="invoice-table"><thead><tr><th>Item</th><th>Qty</th><th>Returned</th><th>Unit price</th><th>Original amount</th></tr></thead><tbody>{record.items.map(i=><tr key={i.id}><td>{i.product_name}<small>{i.category}</small></td><td>{i.quantity}</td><td>{i.returned_quantity||0}</td><td>{currency(i.unit_price)}</td><td>{currency(i.line_total)}</td></tr>)}</tbody></table>
      <div className="invoice-totals">
        <div><span>Original subtotal</span><strong>{currency(record.subtotal)}</strong></div>
        <div><span>{record.tax_name||"Tax"} ({Number(record.tax_rate||0).toFixed(2)}%)</span><strong>{currency(record.tax_amount)}</strong></div>
        <div><span>Original total</span><strong>{currency(record.order_total)}</strong></div>
        {a.credit>0&&<div><span>Returns / cancellation credit</span><strong>−{currency(a.credit)}</strong></div>}
        <div className="invoice-grand"><span>Net total</span><strong>{currency(a.total)}</strong></div>
        <div><span>Original and later payments</span><strong>{currency(record.paid_amount)}</strong></div>
        {Number(record.refunded_amount)>0&&<div><span>Refund settled</span><strong>−{currency(record.refunded_amount)}</strong></div>}
        <div><span>Net paid</span><strong>{currency(a.paid)}</strong></div>
        <div><span>Outstanding</span><strong>{currency(record.outstanding)}</strong></div>
      </div>
      {!!record.returns?.length&&<div className="invoice-adjustments"><h3>Return / cancellation history</h3>{record.returns.map(r=><p key={r.id}>#{r.id} · {r.action_type} · {dateLabel(r.created_at)} · Credit {currency(Number(r.subtotal)+Number(r.tax_amount))} · Refund {currency(r.refund_amount)} · {r.reason}</p>)}</div>}
      {settings.invoice_footer&&<p className="invoice-footer">{settings.invoice_footer}</p>}
      <p className="invoice-note">Order amounts and tax are historical. Company and contact information reflect currently saved master records. For internal inventory use; not a certified statutory tax invoice.</p>
    </article>
  </>;
}
