import { useState } from "react";
import { apiRequest, currency } from "../api.js";

export default function OrderReturnForm({ order, onSaved, onClose }) {
  const [action, setAction] = useState("return");
  const [quantities, setQuantities] = useState({});
  const [reason, setReason] = useState("");
  const [preview, setPreview] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const available = order.items.filter(i => Number(i.quantity) > Number(i.returned_quantity));
  const items = available.filter(i => Number(quantities[i.id]) > 0).map(i=>({itemId:i.id,quantity:Number(quantities[i.id])}));
  const payload = { action, items };
  const invalidate = () => { setPreview(null); setConfirmed(false); setError(""); };

  async function quote(event) {
    event.preventDefault(); setBusy(true); setError(""); setPreview(null); setConfirmed(false);
    try { setPreview(await apiRequest("/api/orders/" + order.id + "/returns/preview", "POST", payload)); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function save() {
    if (!preview || !reason.trim() || (Number(preview.refund) > 0 && !confirmed) || busy) return;
    setBusy(true); setError("");
    try {
      await apiRequest("/api/orders/" + order.id + "/returns", "POST", {
        ...payload, reason, expectedCredit:preview.credit, expectedRefund:preview.refund, refundConfirmed:confirmed
      });
      await onSaved();
    } catch (err) { setPreview(null); setConfirmed(false); setError(err.message); }
    finally { setBusy(false); }
  }

  return <div className="reversal-panel">
    <div className="panel-heading"><div><h3>Return or cancel order</h3><p>Original order history is retained. Stock and balances are reversed only when saved.</p></div><button className="button button-outline" onClick={onClose} disabled={busy}>Close</button></div>
    {error && <div className="module-message module-error" role="alert">{error}</div>}
    <form onSubmit={quote} className="reversal-form">
      <div className="field"><label htmlFor="reversal-action">Action</label><select id="reversal-action" disabled={busy} value={action} onChange={e=>{setAction(e.target.value);invalidate();}}>
        <option value="return">Return selected items</option>
        {order.order_status === "completed" && <option value="cancel">Cancel entire order</option>}
      </select></div>
      {action === "return" && <div className="table-scroll"><table className="detail-table"><thead><tr><th>Product</th><th>Remaining</th><th>Return quantity</th></tr></thead><tbody>{available.map(i=><tr key={i.id}><td>{i.product_name}</td><td>{i.quantity-i.returned_quantity}</td><td><input aria-label={"Return quantity for "+i.product_name} type="number" min="0" max={i.quantity-i.returned_quantity} step="1" value={quantities[i.id] ?? ""} disabled={busy} onChange={e=>{setQuantities(old=>({...old,[i.id]:e.target.value}));invalidate();}}/></td></tr>)}</tbody></table></div>}
      <div className="field"><label htmlFor="reversal-reason">Reason</label><textarea id="reversal-reason" maxLength={500} required value={reason} onChange={e=>setReason(e.target.value)} disabled={busy}/></div>
      <button className="button button-outline" disabled={busy || (action==="return"&&!items.length)}>Preview reversal</button>
    </form>
    {preview && <div className="reversal-preview">
      <div className="order-summary"><span>Credit including tax<strong>{currency(preview.credit)}</strong></span><span>Refund {order.order_type==="sale"?"to customer":"from supplier"}<strong>{currency(preview.refund)}</strong></span><span>Remaining order value<strong>{currency(preview.netTotal)}</strong></span><span>Remaining balance<strong>{currency(Number(preview.netTotal)-Number(preview.netPaid))}</strong></span></div>
      {Number(preview.refund)>0 && <label className="refund-check"><input type="checkbox" checked={confirmed} disabled={busy} onChange={e=>setConfirmed(e.target.checked)}/> I confirm the refund has been settled outside StockFlow. This records the settlement; it does not transfer money.</label>}
      <button className="button button-danger" disabled={busy || !reason.trim() || Number(preview.refund)>0&&!confirmed} onClick={save}>{busy?"Saving…":action==="cancel"?"Confirm cancellation":"Confirm return"}</button>
    </div>}
  </div>;
}
