import { useRef, useState } from "react";
import { Download, Upload, CheckCircle2 } from "lucide-react";
import { apiRequest } from "../api.js";
import { downloadTable } from "./OrderPages.jsx";

export default function ImportProducts({ notify, onInventoryChange }) {
  const input = useRef(null);
  const [fileName, setFileName] = useState("");
  const [csv, setCsv] = useState("");
  const [preview, setPreview] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  async function selectFile(event) {
    const file = event.target.files?.[0];
    setCsv(""); setPreview(null); setError(""); setFileName("");
    if (!file) return;
    if (!/\.csv$/i.test(file.name) || file.size > 128 * 1024) {
      setError("Select a CSV file no larger than 128 KB."); return;
    }
    setBusy(true);
    try { setCsv(await file.text()); setFileName(file.name); }
    catch { setError("Unable to read file."); }
    finally { setBusy(false); }
  }

  async function validate() {
    if (!csv || busy) return;
    setBusy(true); setError(""); setPreview(null);
    try { setPreview(await apiRequest("/api/import/products/preview", "POST", { csv })); }
    catch (err) { setError(err.message); }
    finally { setBusy(false); }
  }

  async function importRows() {
    if (!preview || preview.valid !== preview.rows.length || busy) return;
    if (!window.confirm("Import " + preview.valid + " new products?")) return;
    setBusy(true); setError("");
    try {
      const result = await apiRequest("/api/import/products", "POST", { csv });
      notify(result.message);
      setCsv(""); setPreview(null); setFileName("");
      if (input.current) input.current.value = "";
      await onInventoryChange();
    } catch (err) { setError(err.message); setPreview(null); }
    finally { setBusy(false); }
  }

  return <>
    <header className="workspace-header"><div><h1>Import products</h1><p>Upload a CSV and validate every row before saving products to MySQL.</p></div>
      <button className="button button-outline" onClick={() => downloadTable("products-template.csv",["Name","Category","Price","Quantity"],[])}><Download size={17}/> CSV template</button>
    </header>
    <section className="panel route-panel">
      <div className="panel-heading"><div><h2>Choose CSV file</h2><p>Maximum 500 products and 128 KB per import. Existing categories only.</p></div></div>
      {error && <div className="module-message module-error" role="alert">{error}</div>}
      <label className="import-drop-label" htmlFor="csv-file"><Upload size={26}/><strong>{fileName || "Select a CSV file"}</strong>
        <input ref={input} id="csv-file" type="file" accept=".csv,text/csv" onChange={selectFile} disabled={busy}/>
      </label>
      <p className="muted-copy">Required columns: Name, Category, Price, Quantity. An exported ID column is allowed but ignored. Duplicate name/category combinations are rejected.</p>
      <div className="master-actions import-actions"><button className="button button-primary" onClick={validate} disabled={!csv || busy}>{busy ? "Processing…" : "Preview and validate"}</button></div>
    </section>
    {preview && <section className="panel table-panel">
      <div className="panel-heading table-title"><div><h2>Import preview</h2><p>{preview.valid} valid · {preview.rows.length - preview.valid} invalid</p></div><button className="button button-primary" disabled={busy || preview.valid !== preview.rows.length} onClick={importRows}><CheckCircle2 size={17}/> Import {preview.valid} products</button></div>
      {preview.valid !== preview.rows.length && <div className="module-message module-error">Correct all invalid rows in the original file and select it again. No products have been saved.</div>}
      <div className="table-scroll"><table className="master-table"><thead><tr><th>Row</th><th>Name</th><th>Category</th><th>Price</th><th>Quantity</th><th>Validation</th></tr></thead><tbody>
        {preview.rows.map(row => <tr key={row.row}><td>{row.row}</td><td className="wrap-cell">{row.name}</td><td className="wrap-cell">{row.category}</td><td className="wrap-cell">{row.price}</td><td className="wrap-cell">{row.quantity}</td><td className="wrap-cell">{row.errors.length ? <span className="negative-change">{row.errors.join("; ")}</span> : <span className="status-badge status-in">Valid</span>}</td></tr>)}
      </tbody></table></div>
    </section>}
  </>;
}
