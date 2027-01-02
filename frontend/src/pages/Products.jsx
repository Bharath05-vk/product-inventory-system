import ProductForm from "../components/ProductForm.jsx";
import ProductTable from "../components/ProductTable.jsx";

export default function Products({ draft, setDraft, editing, onSave, onCancel, busy, categories, tableProps, categoriesLoading, categoriesError, onRetryCategories }) {
  return (
    <>
      <header className="workspace-header">
        <div><h1>Stock items</h1><p>Add, edit and manage inventory products.</p></div>
      </header>
      {categoriesError && <div className="route-error" role="alert">
        <span>Could not load categories: {categoriesError}</span>
        <button className="button button-outline" onClick={onRetryCategories}>Retry categories</button>
      </div>}
      {!categoriesLoading && !categoriesError && categories.length === 0 && <div className="route-error">No categories available. An administrator must create one first.</div>}
      <div className="route-form"><ProductForm draft={draft} setDraft={setDraft} editing={editing} onSave={onSave} onCancel={onCancel} busy={busy} categories={categories} categoriesLoading={categoriesLoading} categoriesError={categoriesError} /></div>
      <ProductTable {...tableProps} />
    </>
  );
}
