import { useState } from "react";
import { Plus, Pencil, Trash2, History, RefreshCw } from "lucide-react";
import { apiRequest } from "../api.js";
import { useRecords, OrderTable, OrderDetail } from "./OrderPages.jsx";

function PartnerHistory({ partner, role, onClose }) {
  const { records, loading, error, reload } = useRecords("/api/partners/" + partner.id + "/orders");
  const [viewId, setViewId] = useState(null);
  return <>
    {viewId !== null && <OrderDetail key={viewId} id={viewId} isAdmin={role === "admin"} onClose={() => setViewId(null)} onChanged={reload}/>}
    <section className="panel table-panel master-history">
      <div className="panel-heading table-title"><div><h2>{partner.name} — order history</h2><p>{records.length} orders</p></div><button className="button button-outline" onClick={onClose}>Close history</button></div>
      {error && <div className="route-error" role="alert">{error}<button className="button button-outline" onClick={reload}>Retry</button></div>}
      <OrderTable records={records} loading={loading} error={error} onView={setViewId}/>
    </section>
  </>;
}

const emptyForm = { name: "", phone: "", email: "", address: "", rate: "" };

export default function MastersPage({ type, role, notify }) {
  const tax = type === "tax";
  const label = tax ? "tax rate" : type;
  const title = tax ? "Tax settings" : type === "supplier" ? "Suppliers" : "Customers";
  const base = tax ? "/api/taxes" : "/api/partners";
  const { records, loading, error, reload } = useRecords(base + (tax ? "" : "?type=" + type));
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState(null);
  const isAdmin = role === "admin";
  const filtered = records.filter(r => [r.name,r.phone,r.email,r.address,r.rate].some(value => String(value ?? "").toLowerCase().includes(search.trim().toLowerCase())));

  function reset() { setForm(emptyForm); setEditing(null); }
  function change(event) { setForm(old => ({ ...old, [event.target.name]: event.target.value })); }
  function edit(record) {
    setEditing(record.id);
    setForm({ name: record.name, phone: record.phone || "", email: record.email || "", address: record.address || "", rate: record.rate ?? "" });
    setMessage("");
    document.getElementById("master-name")?.focus();
  }

  async function save(event) {
    event.preventDefault();
    if (busy || !isAdmin) return;
    setBusy(true); setMessage("");
    try {
      const data = tax ? { name: form.name.trim(), rate: form.rate } :
        { type, name: form.name.trim(), phone: form.phone, email: form.email, address: form.address };
      const result = await apiRequest(editing === null ? base : base + "/" + editing, editing === null ? "POST" : "PUT", data);
      notify(result.message); reset(); setHistory(null); await reload();
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  }

  async function remove(record) {
    if (busy || !isAdmin || !window.confirm("Delete " + record.name + "?")) return;
    setBusy(true); setMessage("");
    try {
      const result = await apiRequest(base + "/" + record.id, "DELETE");
      notify(result.message);
      if (editing === record.id) reset();
      if (history?.id === record.id) setHistory(null);
      await reload();
    } catch (err) { setMessage(err.message); }
    finally { setBusy(false); }
  }

  return <>
    <header className="workspace-header"><div><h1>{title}</h1><p>{tax ? "Configure order-level tax rates for purchases and sales." : "Manage contact details and linked order history."}</p></div></header>
    {(message || error) && <div className="route-error" role="alert"><span>{message || error}</span>{error && <button className="button button-outline" onClick={reload}>Retry</button>}</div>}
    {isAdmin && <section className="panel route-panel">
      <div className="panel-heading"><div><h2>{editing === null ? "Add " + label : "Edit " + label}</h2><p>{tax ? "Enter a rate you want to apply. Existing orders retain their original tax." : "Name is required; contact fields are optional."}</p></div></div>
      <form className="master-form" onSubmit={save}>
        <div className="field"><label htmlFor="master-name">{tax ? "Tax name" : "Name"}</label><input id="master-name" name="name" required maxLength={100} value={form.name} onChange={change} disabled={busy} placeholder={tax ? "e.g. Standard tax" : "Enter full name"}/></div>
        {tax ? <div className="field"><label htmlFor="master-rate">Rate (%)</label><input id="master-rate" name="rate" type="number" min="0" max="100" step="0.01" required value={form.rate} onChange={change} disabled={busy}/></div> : <>
          <div className="field"><label htmlFor="master-phone">Phone</label><input id="master-phone" name="phone" type="tel" maxLength={30} value={form.phone} onChange={change} disabled={busy}/></div>
          <div className="field"><label htmlFor="master-email">Email</label><input id="master-email" name="email" type="email" maxLength={150} value={form.email} onChange={change} disabled={busy}/></div>
          <div className="field"><label htmlFor="master-address">Address</label><input id="master-address" name="address" maxLength={500} value={form.address} onChange={change} disabled={busy}/></div>
        </>}
        <div className="master-actions">{editing !== null && <button type="button" className="button button-outline" onClick={reset} disabled={busy}>Cancel</button>}<button className="button button-primary" disabled={busy || loading || !!error}><Plus size={17}/>{busy ? "Saving…" : editing === null ? "Add " + label : "Save changes"}</button></div>
      </form>
    </section>}
    {history && !tax && <PartnerHistory key={history.id} partner={history} role={role} onClose={() => setHistory(null)}/>}
    <section className="panel table-panel">
      <div className="panel-heading table-title"><div><h2>{tax ? "Tax rates" : title + " list"}</h2><p>{records.length} records</p></div><button className="button button-outline" disabled={loading || busy} onClick={reload}><RefreshCw size={16}/> Refresh</button></div>
      <div className="table-toolbar"><input type="search" aria-label={"Search " + title.toLowerCase()} placeholder="Search records…" value={search} onChange={e => setSearch(e.target.value)}/></div>
      <div className="table-scroll"><table className="master-table"><thead><tr><th>ID</th><th>Name</th>{tax ? <th>Rate (%)</th> : <><th>Phone</th><th>Email</th><th>Address</th><th>Orders</th></>} {(!tax || isAdmin) && <th>Actions</th>}</tr></thead>
        <tbody>{!loading && !error && filtered.map(record => <tr key={record.id}>
          <td className="product-id">#{record.id}</td><td className="wrap-cell"><strong>{record.name}</strong></td>
          {tax ? <td>{Number(record.rate).toFixed(2)}%</td> : <><td>{record.phone || "—"}</td><td className="wrap-cell">{record.email || "—"}</td><td className="wrap-cell">{record.address || "—"}</td><td>{record.order_count}</td></>}
          {(!tax || isAdmin) && <td><div className="row-actions">
            {!tax && <button type="button" className="icon-button" title="Order history" aria-label={"History for " + record.name} onClick={() => { setHistory(record); setTimeout(() => document.querySelector(".master-history")?.scrollIntoView({behavior:"smooth"}), 0); }}><History size={18}/></button>}
            {isAdmin && <><button type="button" className="icon-button edit-action" aria-label={"Edit " + record.name} disabled={busy} onClick={() => edit(record)}><Pencil size={17}/></button>
              <button type="button" className="icon-button delete-action" aria-label={"Delete " + record.name} title={!tax && Number(record.order_count) > 0 ? "Orders are linked to this contact" : "Delete record"} disabled={busy || (!tax && Number(record.order_count) > 0)} onClick={() => remove(record)}><Trash2 size={17}/></button></>}
          </div></td>}
        </tr>)}
        {(loading || error || !filtered.length) && <tr><td colSpan={tax ? (isAdmin ? 4 : 3) : 7}><div className="empty-state"><strong>{loading ? "Loading records…" : error ? "Records unavailable" : "No matching records"}</strong></div></td></tr>}
        </tbody></table></div>
      <p className="category-note">{tax ? "Rates are configurable for this inventory application. Historical tax snapshots do not change." : "Contacts linked to orders cannot be deleted. Editing a contact does not rewrite historical order names."}</p>
    </section>
  </>;
}
