import Pagination, { usePagination } from "../components/Pagination.jsx";
import { useEffect, useRef, useState } from "react";
import { Plus, Trash2, Download, Eye, Package, RefreshCw } from "lucide-react";
import { Link } from "react-router-dom";
import OrderReturnForm from "./OrderReturnForm.jsx";
import { apiRequest, currency } from "../api.js";

export function orderNumber(order) {
  return (order.order_type === "purchase" ? "PO-" : "SO-") + String(order.id).padStart(4, "0");
}

// Original amounts stay unchanged. These are the current balances after credits.
export function orderAmounts(order) {
  const round = n => Math.round(n * 100) / 100;
  const credit = round(Number(order.returned_subtotal || 0) + Number(order.returned_tax || 0));
  return { credit, total: round(Number(order.order_total) - credit),
    paid: round(Number(order.paid_amount) - Number(order.refunded_amount || 0)),
    tax: round(Number(order.tax_amount || 0) - Number(order.returned_tax || 0)) };
}
export function statusLabel(status) {
  return ({completed:"Completed",partially_returned:"Partly returned",returned:"Returned",cancelled:"Cancelled"})[status] || "Completed";
}

export function dateLabel(value) {
  return new Date(value).toLocaleString("en-IN");
}

export function localDate(value) {
  const date = new Date(value);
  return [date.getFullYear(), String(date.getMonth()+1).padStart(2,"0"), String(date.getDate()).padStart(2,"0")].join("-");
}

export function downloadTable(filename, columns, rows) {
  function escape(value) {
    let str = String(value ?? "");
    if (typeof value === "string" && /^[\s]*[=+\-@]/.test(str)) str = "'" + str;
    return '"' + str.replace(/"/g, '""') + '"';
  }
  const csv = [columns, ...rows].map(row => row.map(escape).join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function useRecords(endpoint) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const requestId = useRef(0);
  async function reload() {
    const id = ++requestId.current;
    setLoading(true); setError("");
    try {
      const result = await apiRequest(endpoint);
      if (id === requestId.current) setRecords(result);
    } catch (err) {
      if (id === requestId.current) setError(err.message);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }
  useEffect(() => { reload(); return () => { requestId.current++; }; }, [endpoint]);
  return { records, loading, error, reload };
}

function PaymentBadge({ order }) {
  const balance = Number(order.outstanding);
  const paid = orderAmounts(order).paid;
  if (["cancelled","returned"].includes(order.order_status)) return <span className="status-badge status-low">{statusLabel(order.order_status)}</span>;
  return <span className={"status-badge " + (balance === 0 ? "status-in" : paid > 0 ? "status-low" : "status-out")}>
    <span/>{balance === 0 ? "Paid" : paid > 0 ? "Part paid" : "Unpaid"}
  </span>;
}

export function OrderTable({ records, loading, error, onView, filterKey = "" }) {
  const pagination = usePagination(records, filterKey);
  return <><div className="table-scroll">
    <table className="order-table">
      <thead><tr><th>Order</th><th>Date</th><th>Supplier / Customer</th><th>Status</th><th>Net tax</th><th>Net total</th><th>Net paid</th><th>Outstanding</th><th>Payment</th><th>Actions</th></tr></thead>
      <tbody>{!loading && !error && pagination.rows.map(order => <tr key={order.id}>
        <td><strong>{orderNumber(order)}</strong></td><td>{dateLabel(order.created_at)}</td>
        <td className="wrap-cell">{order.party_name}</td><td>{statusLabel(order.order_status)}</td><td>{currency(orderAmounts(order).tax)}</td><td>{currency(orderAmounts(order).total)}</td><td>{currency(orderAmounts(order).paid)}</td><td>{currency(order.outstanding)}</td>
        <td><PaymentBadge order={order}/></td><td><button className="icon-button" aria-label={"View " + orderNumber(order)} title="Order details" onClick={() => onView(order.id)}><Eye size={18}/></button></td>
      </tr>)}
      {(loading || error || !records.length) && <tr><td colSpan="10"><div className="empty-state"><Package size={30}/><strong>{loading ? "Loading orders…" : error ? "Orders unavailable" : "No matching orders"}</strong></div></td></tr>}</tbody>
    </table>
  </div>{!loading && !error && <Pagination controls={pagination}/>}</>;
}

export function OrderDetail({ id, isAdmin, onClose, onChanged }) {
  const [record, setRecord] = useState(null);
  const [reversing,setReversing] = useState(false);
  const [error, setError] = useState("");
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  async function load() {
    setLoading(true); setError("");
    try { setRecord(await apiRequest("/api/orders/" + id)); }
    catch (err) { setError(err.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { setReversing(false); load(); }, [id]);
  async function pay(event) {
    event.preventDefault(); setBusy(true); setError("");
    try {
      await apiRequest("/api/orders/" + id + "/payments", "POST", { amount });
      setAmount(""); await load(); await onChanged?.();
    } catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }
  return <section className="panel route-panel order-detail">
    <div className="panel-heading"><div><h2>{record ? "Order " + orderNumber(record) : "Order details"}</h2><p>{record ? record.party_name + " · " + dateLabel(record.created_at) : ""}</p></div><button className="button button-outline" onClick={onClose}>Close details</button></div>
    {error && <div className="module-message module-error" role="alert">{error}</div>}
    {loading ? <div className="route-empty">Loading detail…</div> : record && <>
      <div className="order-summary"><span>Order status <strong>{statusLabel(record.order_status)}</strong></span><span>Net total <strong>{currency(orderAmounts(record).total)}</strong></span><span>Net paid <strong>{currency(orderAmounts(record).paid)}</strong></span><span>Outstanding <strong>{currency(record.outstanding)}</strong></span></div>
      <div className="order-tax-summary"><span>Original total: <strong>{currency(record.order_total)}</strong></span><span>Credit: <strong>{currency(orderAmounts(record).credit)}</strong></span><span>Refund settled: <strong>{currency(record.refunded_amount||0)}</strong></span></div>
      <div className="order-tax-summary"><span>Subtotal: <strong>{currency(record.subtotal ?? record.order_total)}</strong></span><span>{record.tax_name || "No tax"} ({Number(record.tax_rate || 0).toFixed(2)}%): <strong>{currency(record.tax_amount || 0)}</strong></span></div>
      <div className="table-scroll"><table className="detail-table"><thead><tr><th>Product</th><th>Category</th><th>Quantity</th><th>Returned</th><th>Unit price</th><th>Line total</th></tr></thead><tbody>{record.items.map(item => <tr key={item.id}><td>{item.product_name}</td><td>{item.category}</td><td>{item.quantity}</td><td>{item.returned_quantity||0}</td><td>{currency(item.unit_price)}</td><td>{currency(item.line_total)}</td></tr>)}</tbody></table></div>
      <div className="stage-actions"><Link className="button button-primary detail-export" to={"/invoice/"+record.id}>{record.order_type==="sale"?"View invoice":"View purchase receipt"}</Link><button className="button button-outline detail-export" onClick={()=>downloadTable(orderNumber(record)+"-items.csv",["Order","Product","Category","Quantity","Unit price","Line total"],record.items.map(i=>[orderNumber(record),i.product_name,i.category,i.quantity,Number(i.unit_price),Number(i.line_total)]))}><Download size={16}/> Export order items</button></div>
      <h3 className="module-subheading">Payment history</h3>
      {record.payments.length === 0 ? <p className="muted-copy">No payments recorded.</p> :
        <div className="table-scroll"><table className="detail-table"><thead><tr><th>Date</th><th>Amount</th><th>Recorded by</th></tr></thead><tbody>{record.payments.map(p => <tr key={p.id}><td>{dateLabel(p.created_at)}</td><td>{currency(p.amount)}</td><td>{p.recorded_by}</td></tr>)}</tbody></table></div>}
      {isAdmin && !reversing && Number(record.outstanding) > 0 && <form onSubmit={pay} className="module-inline-form">
        <div className="field"><label htmlFor="payment-amount">Additional payment (₹)</label><input id="payment-amount" type="number" min="0.01" max={Number(record.outstanding)} step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} required/></div>
        <button className="button button-primary" disabled={busy}>Record payment</button>
      </form>}
      <h3 className="module-subheading">Returns and cancellations</h3>
      {!record.returns?.length ? <p className="muted-copy">No reversals recorded.</p> : <div className="table-scroll"><table className="detail-table"><thead><tr><th>Date</th><th>Action / items</th><th>Reason</th><th>Credit</th><th>Refund</th><th>User</th></tr></thead><tbody>{record.returns.map(r=><tr key={r.id}><td>{dateLabel(r.created_at)}</td><td>{r.action_type}<small className="return-items">{r.items?.map(i=>i.product_name+" × "+i.quantity).join(", ")}</small></td><td className="wrap-cell">{r.reason}</td><td>{currency(Number(r.subtotal)+Number(r.tax_amount))}</td><td>{currency(r.refund_amount)}</td><td>{r.recorded_by}</td></tr>)}</tbody></table></div>}
      {isAdmin && !["returned","cancelled"].includes(record.order_status) && !reversing && <button className="button button-outline detail-export" onClick={()=>setReversing(true)} disabled={busy}>Return / cancel order</button>}
      {reversing && <OrderReturnForm order={record} onClose={()=>setReversing(false)} onSaved={async()=>{setReversing(false);await load();await onChanged?.();window.dispatchEvent(new Event("inventory-changed"));}}/>}
    </>}
  </section>;
}

const blankLine = () => ({ productId: "", quantity: "", unitPrice: "" });

export default function OrdersPage({ type, products, inventoryReady, role, onInventoryChange, notify }) {
  const purchase = type === "purchase";
  const { records, loading, error, reload } = useRecords("/api/orders?type=" + type);
  const partners = useRecords("/api/partners?type=" + (purchase ? "supplier" : "customer"));
  const taxes = useRecords("/api/taxes");
  const [party, setParty] = useState("");
  const [taxId, setTaxId] = useState("");
  const [lines, setLines] = useState([blankLine()]);
  const [paid, setPaid] = useState("0");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState("");
  const [viewId, setViewId] = useState(null);
  const [search, setSearch] = useState("");
  const selectedTax = taxes.records.find(t => String(t.id) === taxId);
  const subtotalCents = lines.reduce((sum, line) => sum + Math.round(Number(line.unitPrice || 0) * 100) * Number(line.quantity || 0), 0);
  const rate = Math.round(Number(selectedTax?.rate || 0) * 100);
  const taxCents = Number.isSafeInteger(subtotalCents) && subtotalCents >= 0
    ? Number((BigInt(subtotalCents) * BigInt(rate) + 5000n) / 10000n) : NaN;
  const total = (subtotalCents + taxCents) / 100;
  const mastersReady = !partners.loading && !partners.error && !taxes.loading && !taxes.error;
  const partyExists = partners.records.some(p => String(p.id) === party);
  const filtered = records.filter(o => (orderNumber(o) + " " + o.party_name).toLowerCase().includes(search.toLowerCase().trim()));

  function updateLine(index, field, value) {
    setLines(old => old.map((line, i) => i !== index ? line : field === "productId" ?
      { productId: value, quantity: line.quantity, unitPrice: String(products.find(p => String(p.id) === value)?.price ?? "") } :
      { ...line, [field]: value }));
  }

  async function submit(event) {
    event.preventDefault(); setFormError("");
    if (!inventoryReady || !mastersReady || busy) return;
    if (!partyExists || (taxId && !selectedTax)) return setFormError("Select a registered contact and valid tax rate.");
    if (!Number.isSafeInteger(subtotalCents + taxCents) || subtotalCents + taxCents > 99999999999999) return setFormError("Order total is too large.");
    if (new Set(lines.map(l => l.productId)).size !== lines.length) return setFormError("Choose each product only once.");
    setBusy(true);
    try {
      const result = await apiRequest("/api/orders", "POST", { type, partnerId: party, taxId: taxId || null, expectedTaxRate: selectedTax?.rate, items: lines, paid });
      setParty(""); setTaxId(""); setLines([blankLine()]); setPaid("0");
      notify(result.message);
      await Promise.all([reload(), onInventoryChange()]);
    } catch (err) { setFormError(err.message); }
    finally { setBusy(false); }
  }

  return <>
    <header className="workspace-header"><div><h1>{purchase ? "Purchase orders" : "Sales orders"}</h1><p>{purchase ? "Record received goods and increase available stock." : "Record completed sales and reduce available stock."}</p></div></header>
    <section className="panel route-panel order-form">
      <div className="panel-heading"><div><h2>{purchase ? "Record purchase" : "Record sale"}</h2><p>Orders are immutable; administrators can record returns or cancellations in order details.</p></div></div>
      {formError && <div className="module-message module-error" role="alert">{formError}</div>}
      {!inventoryReady && <div className="module-message module-error">Inventory is loading or unavailable. Return to Stock items to retry.</div>}
      {inventoryReady && products.length === 0 && <div className="module-message">Add at least one product in Stock items before creating an order.</div>}
      {(partners.error || taxes.error) && <div className="module-message module-error">{partners.error || taxes.error} <button className="button button-outline" onClick={() => { partners.reload(); taxes.reload(); }}>Retry master data</button></div>}
      {mastersReady && !partners.records.length && <div className="module-message">An administrator must add a {purchase ? "supplier" : "customer"} under Masters first.</div>}
      <form onSubmit={submit}>
        <div className="order-party-tax">
          <div className="field order-party"><label htmlFor="order-party">{purchase ? "Supplier" : "Customer"}</label><select id="order-party" value={party} onChange={e=>setParty(e.target.value)} required disabled={busy || !mastersReady}><option value="">Select {purchase ? "supplier" : "customer"}</option>{partners.records.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
          <div className="field"><label htmlFor="order-tax">Tax rate</label><select id="order-tax" value={taxId} onChange={e=>setTaxId(e.target.value)} disabled={busy || !mastersReady}><option value="">No tax</option>{taxes.records.map(t=><option key={t.id} value={t.id}>{t.name} — {Number(t.rate).toFixed(2)}%</option>)}</select></div>
        </div>
        <div className="order-lines">
          {lines.map((line, i) => {
            const selected = products.find(p => String(p.id) === line.productId);
            return <div className="order-line" key={i}>
              <div className="field"><input aria-label="Scan SKU" placeholder="Scan or type SKU, then Enter" onKeyDown={e=>{if(e.key==="Enter"){e.preventDefault();const p=products.find(p=>p.sku===e.currentTarget.value.trim().toUpperCase());if(p){updateLine(i,"productId",String(p.id));e.currentTarget.value="";}}}}/><label htmlFor={"order-product-" + i}>Product {i + 1}</label><select id={"order-product-" + i} value={line.productId} onChange={e=>updateLine(i,"productId",e.target.value)} required disabled={busy}>
                <option value="">Select a product</option>{products.map(p => <option key={p.id} value={p.id} disabled={lines.some((other,j)=>j!==i && other.productId===String(p.id))}>{p.name} · {p.quantity} available</option>)}
              </select></div>
              <div className="field"><label htmlFor={"order-qty-" + i}>Quantity</label><input id={"order-qty-" + i} type="number" min="1" max={purchase ? 2147483647 : selected?.quantity ?? 2147483647} step="1" required value={line.quantity} onChange={e=>updateLine(i,"quantity",e.target.value)} disabled={busy}/></div>
              <div className="field"><label htmlFor={"order-price-" + i}>{purchase ? "Unit cost (₹)" : "Unit price (₹)"}</label><input id={"order-price-" + i} type="number" min="0" max="99999999.99" step="0.01" required value={line.unitPrice} onChange={e=>updateLine(i,"unitPrice",e.target.value)} disabled={busy}/></div>
              <div className="line-total"><small>Line total</small><strong>{currency(Number(line.quantity || 0) * Number(line.unitPrice || 0))}</strong></div>
              <button type="button" className="icon-button delete-action" aria-label={"Remove line " + (i+1)} disabled={busy || lines.length===1} onClick={()=>setLines(old=>old.filter((_,j)=>j!==i))}><Trash2 size={18}/></button>
            </div>;
          })}
        </div>
        <button type="button" className="button button-outline" disabled={busy || lines.length>=50 || lines.length>=products.length} onClick={()=>setLines(old=>[...old,blankLine()])}><Plus size={17}/> Add product line</button>
        <div className="order-footer">
          <div className="field"><label htmlFor="order-paid">Amount paid (₹)</label><input id="order-paid" type="number" min="0" max={Number.isFinite(total) ? total : 0} step="0.01" value={paid} onChange={e=>setPaid(e.target.value)} required disabled={busy}/><button type="button" className="text-action" disabled={busy || !Number.isFinite(total)} onClick={()=>setPaid(total.toFixed(2))}>Set fully paid</button></div>
          <div className="order-total-block"><small>Subtotal: {currency(subtotalCents / 100)}</small><small>Tax: {currency(taxCents / 100)}</small><small>Order total</small><strong>{currency(total)}</strong><small>Outstanding: {currency(Math.max(0,total-Number(paid || 0)))}</small></div>
          <button className="button button-primary" type="submit" disabled={busy || !inventoryReady || !mastersReady || !partyExists || !products.length}>{busy ? "Saving…" : purchase ? "Save purchase & receive stock" : "Save sale & reduce stock"}</button>
        </div>
      </form>
    </section>
    {viewId !== null && <OrderDetail id={viewId} isAdmin={role==="admin"} onClose={()=>setViewId(null)} onChanged={reload}/>}
    <section className="panel table-panel">
      <div className="panel-heading table-title"><div><h2>{purchase ? "Purchase history" : "Sales history"}</h2><p>{records.length} orders</p></div><button className="button button-outline" disabled={loading} onClick={reload}><RefreshCw size={16}/> Refresh</button></div>
      <div className="table-toolbar"><input type="search" aria-label="Search orders" placeholder="Search order or party..." value={search} onChange={e=>setSearch(e.target.value)}/></div>
      {error && <div className="module-message module-error" role="alert">{error}</div>}
      <OrderTable filterKey={search} records={filtered} loading={loading} error={error} onView={id=>{setViewId(id);setTimeout(()=>document.querySelector(".order-detail")?.scrollIntoView({behavior:"smooth",block:"start"}),0);}}/>
    </section>
  </>;
}
