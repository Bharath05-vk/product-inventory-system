import EmailSettings from "./EmailSettings.jsx";
import { useEffect, useState } from "react";
import { Save, Upload, X } from "lucide-react";
import { apiRequest } from "../api.js";

export default function SettingsPage({ settings, onSaved, notify }) {
  const [form,setForm]=useState(settings);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{setForm(settings);},[settings]);
  if(!form) return <section className="panel route-panel">Loading business settings…</section>;
  function field(e){setForm(old=>({...old,[e.target.name]:e.target.value}));}
  function logo(e){
    const file=e.target.files?.[0];e.target.value="";
    if(!file)return;
    if(!["image/png","image/jpeg"].includes(file.type)||file.size>102400){setError("Select a PNG or JPEG logo under 100 KB.");return;}
    const reader=new FileReader();
    reader.onload=()=>{setForm(old=>({...old,logo:reader.result}));setError("");};
    reader.onerror=()=>setError("Unable to read logo");
    reader.readAsDataURL(file);
  }
  async function submit(e){
    e.preventDefault();setBusy(true);setError("");
    try{const result=await apiRequest("/api/settings","PUT",form);onSaved(result.settings);notify(result.message);}
    catch(err){setError(err.message);}
    finally{setBusy(false);}
  }
  return <>
    <header className="workspace-header"><div><h1>Business settings</h1><p>Configure invoices, stock thresholds and payment reminders.</p></div></header>
    {error&&<div className="route-error" role="alert">{error}</div>}
    <form onSubmit={submit}>
      <section className="panel route-panel settings-panel">
        <div className="panel-heading"><div><h2>Business information</h2><p>Displayed on sales invoices and purchase receipts.</p></div></div>
        <div className="logo-editor"><div className="logo-preview">{form.logo?<img src={form.logo} alt="Company logo"/>:<Upload size={24}/>}</div><div><label className="button button-outline logo-upload"><Upload size={16}/> Upload logo<input type="file" accept="image/png,image/jpeg" onChange={logo} disabled={busy}/></label><small>PNG or JPEG, max 100 KB</small></div>{form.logo&&<button type="button" className="button button-outline" disabled={busy} onClick={()=>setForm(old=>({...old,logo:null}))}><X size={16}/> Remove</button>}</div>
        <div className="settings-grid">
          <div className="field"><label htmlFor="company-name">Company name</label><input id="company-name" name="company_name" value={form.company_name} maxLength={100} required onChange={field} disabled={busy}/></div>
          <div className="field"><label htmlFor="company-email">Email</label><input id="company-email" name="email" type="email" value={form.email} maxLength={150} onChange={field} disabled={busy}/></div>
          <div className="field"><label htmlFor="company-phone">Phone</label><input id="company-phone" name="phone" value={form.phone} maxLength={30} onChange={field} disabled={busy}/></div>
          <div className="field"><label htmlFor="company-address">Address</label><textarea id="company-address" name="address" value={form.address} maxLength={500} onChange={field} disabled={busy}/></div>
          <div className="field wide"><label htmlFor="invoice-footer">Invoice footer / terms</label><textarea id="invoice-footer" name="invoice_footer" value={form.invoice_footer} maxLength={500} onChange={field} disabled={busy}/></div>
        </div>
      </section>
      <section className="panel route-panel settings-panel">
        <div className="panel-heading"><div><h2>Inventory and reminders</h2><p>These settings apply to both Admin and Staff.</p></div></div>
        <div className="settings-grid">
          <div className="field"><label htmlFor="low-stock-limit">Low-stock threshold (units)</label><input id="low-stock-limit" name="low_stock_limit" type="number" min="1" max="1000000" step="1" required value={form.low_stock_limit} onChange={field} disabled={busy}/><small>Zero stock is always out of stock.</small></div>
          <div className="field"><label htmlFor="reminder-days">Outstanding reminder after (days)</label><input id="reminder-days" name="reminder_days" type="number" min="0" max="365" step="1" required value={form.reminder_days} onChange={field} disabled={busy}/><small>Measured from original order date. 0 shows all outstanding orders.</small></div>
        </div>
        <div className="stage-actions"><button className="button button-primary" disabled={busy}><Save size={17}/>{busy?"Saving…":"Save settings"}</button></div>
      </section>
    </form><EmailSettings/>
  </>;
}
