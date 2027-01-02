import { Link } from "react-router-dom";
import { Download } from "lucide-react";
import ProductTable from "../components/ProductTable.jsx";
import { currency, number, LOW_STOCK_LIMIT } from "../api.js";

export function CategoryOverview({ products, ready, loading, loadError, onRetry, categories }) {
  return (
    <>
      <header className="workspace-header"><div><h1>Stock categories</h1><p>Current categories and their inventory totals.</p></div></header>
      <section className="panel route-panel">
        <div className="panel-heading"><div><h2>Category summary</h2><p>Category setup is currently fixed. Add and edit categories in a future phase.</p></div></div>
        {loadError ? <div className="route-empty">{loadError} <button className="button button-outline" onClick={onRetry}>Try again</button></div> : loading ? <div className="route-empty">Loading categories…</div> :
          <div className="category-grid">{categories.map(category => {
            const items = products.filter(p => p.category === category);
            const qty = items.reduce((sum, p) => sum + p.quantity, 0);
            return <article className="category-card" key={category}><strong>{category}</strong><span>{ready ? number(items.length) : "—"} products</span><small>{number(qty)} units</small></article>;
          })}</div>}
      </section>
    </>
  );
}

export function InventoryReport({ products, ready, loading, loadError, onRetry, onExport }) {
  const groups = [...new Set(products.map(p => p.category))];
  return (
    <>
      <header className="workspace-header">
        <div><h1>Inventory report</h1><p>Stock valuation by category, using current unit price.</p></div>
        <button className="button button-primary" disabled={!ready} onClick={onExport}><Download size={17}/> Export CSV</button>
      </header>
      <section className="panel route-panel">
        <div className="panel-heading"><div><h2>Total inventory value</h2><p>Price multiplied by available quantity</p></div></div>
        <div className="report-value">{ready ? currency(products.reduce((sum, p) => sum + p.price * p.quantity, 0)) : "—"}</div>
        {loadError ? <div className="route-empty">{loadError} <button className="button button-outline" onClick={onRetry}>Try again</button></div> : loading ? <div className="route-empty">Loading report…</div> : groups.length === 0 ? <div className="route-empty">No products to report.</div> :
          <div className="table-scroll"><table className="category-report"><thead><tr><th>Category</th><th>Products</th><th>Units</th><th>Inventory value</th></tr></thead>
            <tbody>{groups.map(category => {
              const items = products.filter(p => p.category === category);
              return <tr key={category}><td>{category}</td><td>{items.length}</td><td>{number(items.reduce((sum,p) => sum + p.quantity, 0))}</td><td>{currency(items.reduce((sum,p) => sum + p.price * p.quantity, 0))}</td></tr>;
            })}</tbody>
          </table></div>}
      </section>
    </>
  );
}

export function LowStockReport({ tableProps }) {
  return (
    <>
      <header className="workspace-header"><div><h1>Low stock report</h1><p>Products with {tableProps.lowStockLimit ?? LOW_STOCK_LIMIT} units or fewer, including zero.</p></div><Link to="/products" className="button button-outline">All stock items</Link></header>
      <ProductTable {...tableProps} />
    </>
  );
}
