import { Plus, Save, X } from 'lucide-react';

export default function ProductForm({ draft, setDraft, editing, onSave, onCancel, busy, categories = [], categoriesLoading, categoriesError }) {
  const unavailable = categoriesLoading || !!categoriesError || categories.length === 0;

  function update(event) {
    const { name, value } = event.target;
    setDraft(old => ({ ...old, [name]: value }));
  }

  return (
    <section className="panel product-form-panel" id="product-form">
      <div className="panel-heading">
        <div>
          <h2>{editing ? 'Edit product' : 'Add a product'}</h2>
          <p>{editing ? 'Update the selected product details.' : 'Enter product details to update your inventory.'}</p>
        </div>
        {editing && <button className="icon-button" type="button" aria-label="Cancel editing" onClick={onCancel}><X size={20} /></button>}
      </div>
      <form className="product-form" onSubmit={onSave}>
        <div className="field">
          <label htmlFor="name">Product name <span className="char-count">{draft.name.length}/15</span></label>
          <input id="name" name="name" value={draft.name} onChange={update} placeholder="e.g. Wireless Mouse" maxLength={15} required />
        </div>
        <div className="field">
          <label htmlFor="category">Category</label>
          <select id="category" name="category" value={draft.category} onChange={update} required disabled={busy || unavailable}>
            <option value="">{categoriesLoading ? "Loading categories…" : "Select category"}</option>
            {categories.map(c => <option value={c} key={c}>{c}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="price">Unit price (₹)</label>
          <input id="price" type="number" name="price" value={draft.price} onChange={update} placeholder="0.00" min="0" max="99999999.99" step="0.01" required />
        </div>
        <div className="field">
          <label htmlFor="quantity">Quantity</label>
          <input id="quantity" type="number" name="quantity" value={draft.quantity} onChange={update} placeholder="0" min="0" max="2147483647" step="1" required />
        </div>
        <div className="field"><label htmlFor="sku">SKU / barcode (optional)</label><input id="sku" name="sku" value={draft.sku || ""} onChange={update} maxLength={40} pattern="[A-Za-z0-9\-]+" placeholder="ITEM-001"/></div><div className="form-actions">
          {editing && <button type="button" className="button button-outline" onClick={onCancel} disabled={busy}>Cancel</button>}
          <button className="button button-primary" type="submit" disabled={busy || unavailable || !categories.includes(draft.category)}>
            {editing ? <Save size={17} /> : <Plus size={18} />}
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Add product'}
          </button>
        </div>
      </form>
    </section>
  );
}
