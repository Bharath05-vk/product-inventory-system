import { useState } from "react";
import { Plus, Save, Pencil, Trash2, Layers3, Search } from "lucide-react";

export default function Categories({ records, isAdmin, loading, error, busy, onRetry, onSave, onDelete }) {
  const [name, setName] = useState("");
  const [editing, setEditing] = useState(null);
  const [search, setSearch] = useState("");
  const visible = records.filter(c => c.name.toLowerCase().includes(search.trim().toLowerCase()));

  function reset() {
    setName("");
    setEditing(null);
  }

  function edit(record) {
    setEditing(record.id);
    setName(record.name);
    document.getElementById("category-name")?.focus();
  }

  async function submit(event) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || trimmed.length > 100 || !isAdmin) return;
    if (await onSave(trimmed, editing)) reset();
  }

  async function remove(record) {
    if (await onDelete(record) && editing === record.id) reset();
  }

  return (
    <>
      <header className="workspace-header">
        <div><h1>Stock categories</h1><p>Manage the categories used by your inventory.</p></div>
      </header>
      {error && <div className="route-error" role="alert"><span>{error}</span><button className="button button-outline" onClick={onRetry}>Try again</button></div>}
      {isAdmin && <section className="panel route-panel">
        <div className="panel-heading"><div><h2>{editing === null ? "Add category" : "Edit category"}</h2><p>{editing === null ? "Create a category for your products." : "Renaming also updates products using this category."}</p></div></div>
        <form className="category-form" onSubmit={submit}>
          <div className="field">
            <label htmlFor="category-name">Category name <span className="char-count">{name.length}/100</span></label>
            <input id="category-name" placeholder="e.g. Home appliances" value={name} onChange={e => setName(e.target.value)} maxLength={100} required disabled={busy} />
          </div>
          <div className="category-form-actions">
            {editing !== null && <button type="button" className="button button-outline" disabled={busy} onClick={reset}>Cancel</button>}
            <button className="button button-primary" disabled={busy || loading || !!error || !name.trim()} type="submit">
              {editing === null ? <Plus size={17}/> : <Save size={17}/>}
              {busy ? "Saving…" : editing === null ? "Add category" : "Save category"}
            </button>
          </div>
        </form>
      </section>}
      <section className="panel table-panel">
        <div className="panel-heading table-title"><div><h2>Category list</h2><p>{loading || error ? "Category records" : records.length + " categories"}</p></div></div>
        <div className="table-toolbar">
          <div className="search-wrap"><Search size={18}/><input aria-label="Search categories" type="search" placeholder="Search categories…" value={search} onChange={e => setSearch(e.target.value)}/></div>
        </div>
        <div className="table-scroll">
          <table className="category-management-table">
            <thead><tr><th>ID</th><th>Category</th><th>Products</th><th>Status</th>{isAdmin && <th>Actions</th>}</tr></thead>
            <tbody>
              {!loading && !error && visible.map(record => {
                const used = Number(record.productCount) > 0;
                return <tr key={record.id}>
                  <td className="product-id">#{record.id}</td>
                  <td><div className="product-name"><span className="product-initial"><Layers3 size={17}/></span><strong>{record.name}</strong></div></td>
                  <td>{record.productCount}</td>
                  <td><span className={"status-badge " + (used ? "status-in" : "category-unused")}><span/>{used ? "In use" : "Unused"}</span></td>
                  {isAdmin && <td><div className="row-actions">
                    <button className="icon-button edit-action" aria-label={"Edit category " + record.name} title="Rename category" disabled={busy} onClick={() => edit(record)}><Pencil size={17}/></button>
                    <button className="icon-button delete-action" aria-label={"Delete category " + record.name} title={used ? "Move products to another category before deleting" : "Delete category"} disabled={busy || used} onClick={() => remove(record)}><Trash2 size={17}/></button>
                  </div></td>}
                </tr>;
              })}
              {(loading || error || visible.length === 0) && <tr><td colSpan={isAdmin ? 5 : 4}><div className="empty-state"><Layers3 size={30}/><strong>{loading ? "Loading categories…" : error ? "Categories unavailable" : search ? "No matching categories" : "No categories yet"}</strong></div></td></tr>}
            </tbody>
          </table>
        </div>
        {isAdmin && <p className="category-note">Categories in use cannot be deleted until their products are moved to another category.</p>}
      </section>
    </>
  );
}
