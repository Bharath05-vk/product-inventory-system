import { useState } from "react";
import { DatabaseBackup, Download, ShieldCheck } from "lucide-react";
import { downloadFile } from "../api.js";

export default function BackupPage() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [failed, setFailed] = useState(false);
  async function download() {
    setBusy(true); setMessage(""); setFailed(false);
    try { await downloadFile("/api/backup", "stockflow-backup.sql"); setMessage("Backup downloaded. Keep it in a secure location."); }
    catch (error) { setFailed(true); setMessage(error.message); }
    finally { setBusy(false); }
  }
  return <>
    <header className="workspace-header"><div><h1>Backup &amp; restore</h1><p>Protect the inventory and recover records safely.</p></div></header>
    <div className="backup-grid">
      <section className="panel route-panel backup-card">
        <div className="backup-icon"><DatabaseBackup size={26}/></div>
        <h2>Database backup</h2>
        <p>Download a MySQL dump of products, accounts, orders, contacts, transactions, reports and settings. Active login sessions are excluded.</p>
        <button className="button button-primary" disabled={busy} onClick={download}><Download size={18}/>{busy?"Creating backup…":"Download SQL backup"}</button>
        {message&&<div className={"module-message "+(failed?"module-error":"")} role="status">{message}</div>}
        <p className="module-footnote">Contains private business data and password hashes. Do not share or commit backups to GitHub.</p>
      </section>
      <section className="panel route-panel backup-card">
        <div className="backup-icon"><ShieldCheck size={26}/></div>
        <h2>Restore into a new database</h2>
        <p>For safety, restore is performed locally instead of uploading SQL through a browser.</p>
        <ol><li>Keep a recent backup of your working database.</li><li>Stop the StockFlow backend.</li><li>In your project terminal, run:</li></ol>
        <pre>node --env-file=.env restore-db.js &quot;backup.sql&quot; inventory_restore</pre>
        <p>Use the actual downloaded SQL path. The target must be a new database. Verify the restored data before changing DB_NAME in .env; keep email disabled while testing.</p>
      </section>
    </div>
  </>;
}
