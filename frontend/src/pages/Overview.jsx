import Analytics from "./Analytics.jsx";
import { Box, Package, AlertTriangle, Wallet, ChevronRight, Plus, ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import { currency, number, LOW_STOCK_LIMIT, stockStatus } from "../api.js";

function StatCard({ label, value, detail, icon: Icon, tone }) {
  return (
    <article className="stat-card">
      <div className={"stat-icon " + tone}><Icon size={21} /></div>
      <div className="stat-label">{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-detail">{detail}</div>
    </article>
  );
}

export function StockHealth({ products, ready, lowStockLimit = LOW_STOCK_LIMIT }) {
  const parts = [
    { label: "In stock", value: products.filter(p => p.quantity > lowStockLimit).length, color: "good" },
    { label: "Low stock", value: products.filter(p => p.quantity > 0 && p.quantity <= lowStockLimit).length, color: "warning" },
    { label: "Out of stock", value: products.filter(p => p.quantity === 0).length, color: "danger" }
  ];
  return (
    <section className="panel stock-panel">
      <div className="panel-heading"><div><h2>Stock health</h2><p>Product availability breakdown</p></div></div>
      <div className="stock-total">{ready ? number(products.length) : "—"} <span>products</span></div>
      <div className="health-bar" aria-label="Stock status breakdown">
        {ready && products.length > 0 && parts.map(part => <div key={part.label} className={part.color} style={{ width: (part.value / products.length * 100) + "%" }} />)}
      </div>
      <div className="health-legend">
        {parts.map(part => <div key={part.label}><span className={"legend-dot " + part.color} /><span>{part.label}</span><strong>{ready ? part.value : "—"}</strong></div>)}
      </div>
      <p className="stock-footnote">Low stock: 1–{lowStockLimit} units. Out of stock: 0 units.</p>
    </section>
  );
}

export default function Overview({ products, ready, loading, loadError, onRetry, lowStockLimit = LOW_STOCK_LIMIT }) {
  const stock = products.reduce((sum, p) => sum + p.quantity, 0);
  const value = products.reduce((sum, p) => sum + p.price * p.quantity, 0);
  const low = products.filter(p => p.quantity <= lowStockLimit);
  const recent = [...products].sort((a, b) => b.id - a.id).slice(0, 6);

  return (
    <>
      <header className="workspace-header">
        <div><h1>Inventory dashboard</h1><p>Current stock and inventory availability.</p></div>
        <Link to="/products" className="button button-primary"><Plus size={18} /> New product</Link>
      </header>
      {loadError && <div className="route-error">{loadError} <button className="button button-outline" onClick={onRetry}>Try again</button></div>}
      <section className="stats-grid">
        <StatCard label="Total products" value={ready ? number(products.length) : "—"} detail="Product records" icon={Box} tone="blue" />
        <StatCard label="Total stock" value={ready ? number(stock) : "—"} detail="Available units" icon={Package} tone="violet" />
        <Link className="stat-route-link" to="/reports/low-stock"><StatCard label="Needs restock" value={ready ? number(low.length) : "—"} detail={lowStockLimit + " units or fewer"} icon={AlertTriangle} tone="amber" /></Link>
        <StatCard label="Inventory value" value={ready ? currency(value) : "—"} detail="Unit price × quantity" icon={Wallet} tone="teal" />
      </section>
      <Analytics/>
      <div className="workspace-grid overview-panels">
        <section className="panel route-panel">
          <div className="panel-heading"><div><h2>Recently added products</h2><p>Latest records by product ID</p></div></div>
          {loading ? <div className="route-empty">Loading products…</div> : loadError ? <div className="route-empty">Inventory unavailable</div> : recent.length === 0 ? <div className="route-empty">No products yet.</div> :
            <div className="recent-list">{recent.map(p => <div className="recent-row" key={p.id}>
              <span className="product-initial">{p.name.charAt(0).toUpperCase()}</span>
              <div className="recent-name"><strong>{p.name}</strong><small>{p.category}</small></div>
              <span className={"status-badge status-" + stockStatus(p.quantity, lowStockLimit).type}><span />{p.quantity} units</span>
            </div>)}</div>}
          <Link to="/products" className="route-link">View stock items <ArrowRight size={15}/></Link>
        </section>
        <StockHealth products={products} ready={ready} lowStockLimit={lowStockLimit} />
      </div>
      <section className="panel route-panel">
        <div className="panel-heading"><div><h2>Inventory reports</h2><p>Current records and restock needs</p></div></div>
        <div className="report-links">
          <Link to="/reports/inventory">Inventory valuation <ChevronRight size={17} /></Link>
          <Link to="/reports/low-stock">Low stock report <ChevronRight size={17} /></Link>
          <Link to="/masters/categories">Category overview <ChevronRight size={17} /></Link>
        </div>
      </section>
    </>
  );
}
