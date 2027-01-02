import { useEffect, useRef, useState } from "react";
import { BrowserRouter, Routes, Route, Navigate, Link, useLocation, useNavigate } from "react-router-dom";
import { AlertTriangle, Check, CircleAlert, X, Bell, Moon, Sun } from "lucide-react";
import Sidebar from "./Sidebar.jsx";
import Overview from "../pages/Overview.jsx";
import Products from "../pages/Products.jsx";
import { InventoryReport, LowStockReport } from "../pages/Reports.jsx";
import Categories from "../pages/Categories.jsx";
import OrdersPage from "../pages/OrderPages.jsx";
import TransactionReports from "../pages/TransactionReports.jsx";
import UsersPage from "../pages/UsersPage.jsx";
import Profile from "../pages/Profile.jsx";
import MastersPage from "../pages/MastersPage.jsx";
import ImportProducts from "../pages/ImportProducts.jsx";
import InvoicePage from "../pages/InvoicePage.jsx";
import SettingsPage from "../pages/SettingsPage.jsx";
import NotificationsPage from "../pages/NotificationsPage.jsx";
import AuditPage from "../pages/AuditPage.jsx";
import ReturnsReport from "../pages/ReturnsReport.jsx";
import BackupPage from "../pages/BackupPage.jsx";
import "../stage4.css";
import { apiRequest, LOW_STOCK_LIMIT, emptyProduct, exportCSV, normalizeProduct } from "../api.js";
import "../navigation.css";
import "../categories.css";
import "../modules.css";
import "../masters.css";
import "../stage13.css";

// Keep existing App.jsx login and logout logic unchanged.
export default function Dashboard(props) {
  return <BrowserRouter><InventoryLayout {...props} /></BrowserRouter>;
}

function InventoryLayout({ user, role, onLogout }) {
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const isAdmin = role === "admin";
  const [dark,setDark] = useState(()=>localStorage.getItem("stockflow-theme")==="dark");
  useEffect(()=>{localStorage.setItem("stockflow-theme",dark?"dark":"light");},[dark]);
  const [products, setProducts] = useState([]);
  const [settings,setSettings] = useState(null);
  const [settingsError,setSettingsError] = useState("");
  const [alerts,setAlerts] = useState(null);
  const [alertsError,setAlertsError] = useState("");
  const alertRequest = useRef(0);
  const lowStockLimit = Number(settings?.low_stock_limit ?? LOW_STOCK_LIMIT);
  async function reloadAlerts() {
    const id=++alertRequest.current;
    try { const result=await apiRequest("/api/notifications"); if(id===alertRequest.current){setAlerts(result);setAlertsError("");} }
    catch(err){if(id===alertRequest.current)setAlertsError(err.message);}
  }
  async function reloadSettings() {
    try { setSettings(await apiRequest("/api/settings")); setSettingsError(""); }
    catch(err){setSettingsError(err.message);}
  }
  useEffect(()=>{
    reloadSettings();
    const refresh = () => reloadAlerts();
    const inventory = () => refreshInventory();
    window.addEventListener("stockflow-change",refresh);
    window.addEventListener("inventory-changed",inventory);
    const timer=setInterval(refresh,30000);
    return ()=>{clearInterval(timer);window.removeEventListener("stockflow-change",refresh);window.removeEventListener("inventory-changed",inventory);};
  },[]);
  useEffect(()=>{reloadAlerts();},[pathname]);
  // Category names now come from MySQL, never the old hardcoded list.
  const [categoryRecords, setCategoryRecords] = useState([]);
  const [categoriesLoading, setCategoriesLoading] = useState(true);
  const [categoriesError, setCategoriesError] = useState('');
  const [draft, setDraft] = useState({ ...emptyProduct });
  const [editingId, setEditingId] = useState(null);
  const [editingQuantity, setEditingQuantity] = useState(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [sort, setSort] = useState('id-desc');
  const lowOnly = pathname === '/reports/low-stock';
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [toast, setToast] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const toastTimer = useRef(null);
  const deleteDialog = useRef(null);

  useEffect(() => {
    refreshInventory();
    return () => clearTimeout(toastTimer.current);
  }, []);

  useEffect(() => {
    if (deleteTarget && deleteDialog.current && !deleteDialog.current.open) {
      deleteDialog.current.showModal();
    }
  }, [deleteTarget]);

  function notify(message, type = 'success') {
    clearTimeout(toastTimer.current);
    setToast({ message, type });
    toastTimer.current = setTimeout(() => setToast(null), 3500);
  }

  async function loadProducts() {
    setLoading(true);
    setLoadError('');
    try {
      const result = await apiRequest('/api/products');
      setProducts(result.map(normalizeProduct));
    } catch (error) {
      setLoadError(error.message);
    } finally {
      setLoading(false);
    }
  }

  async function loadCategories() {
    setCategoriesLoading(true);
    setCategoriesError('');
    try {
      const rows = await apiRequest('/api/categories');
      setCategoryRecords(rows);
      const names = rows.map(row => row.name);
      // Discard selections that are no longer present in the database.
      setCategory(old => old === '' || names.includes(old) ? old : '');
      setDraft(old => names.includes(old.category) ? old : { ...old, category: '' });
    } catch (error) {
      setCategoriesError(error.message);
    } finally {
      setCategoriesLoading(false);
    }
  }

  async function refreshInventory() {
    await Promise.all([loadProducts(), loadCategories()]);
  }

  async function saveCategory(name, id = null) {
    if (!isAdmin || busy) return false;
    setBusy(true);
    try {
      const editing = id !== null;
      const oldName = categoryRecords.find(c => c.id === id)?.name;
      const result = await apiRequest(
        editing ? '/api/categories/' + id : '/api/categories',
        editing ? 'PUT' : 'POST',
        { name }
      );
      // The database foreign key renames the linked products.
      // Keep the selected category in the form and filter synchronized too.
      if (editing) {
        setCategory(old => old === oldName ? result.name : old);
        setDraft(old => old.category === oldName ? { ...old, category: result.name } : old);
      }
      notify(editing ? 'Category updated.' : 'Category added.');
      await refreshInventory();
      return true;
    } catch (error) {
      notify(error.message, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function deleteCategory(record) {
    if (!isAdmin || busy || Number(record.productCount) > 0) return false;
    if (!window.confirm('Delete category "' + record.name + '"?')) return false;
    setBusy(true);
    try {
      await apiRequest('/api/categories/' + record.id, 'DELETE');
      notify('Category deleted.');
      await refreshInventory();
      return true;
    } catch (error) {
      notify(error.message, 'error');
      return false;
    } finally {
      setBusy(false);
    }
  }

  function resetForm() {
    setDraft({ ...emptyProduct });
    setEditingId(null);
    setEditingQuantity(null);
  }

  function editProduct(product) {
    setEditingId(product.id);
    setEditingQuantity(product.quantity);
    setDraft({
      sku: product.sku || "", name: product.name, category: product.category,
      price: String(product.price), quantity: String(product.quantity)
    });
    navigate("/products");
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function saveProduct(event) {
    event.preventDefault();
    const product = {
      sku: draft.sku.trim().toUpperCase(),
      name: draft.name.trim(),
      category: draft.category,
      price: Number(draft.price),
      quantity: Number(draft.quantity)
    };

    if (!product.name || product.name.length > 15 || !categories.includes(product.category) ||
        categoriesLoading || categoriesError ||
        draft.price === '' || draft.quantity === '' ||
        !Number.isFinite(product.price) || product.price < 0 ||
        !Number.isInteger(product.quantity) || product.quantity < 0) {
      notify('Please enter valid product details.', 'error');
      return;
    }

    setBusy(true);
    try {
      const updating = editingId !== null;
      if (updating) product.expectedQuantity = editingQuantity;
      await apiRequest(updating ? '/api/products/' + editingId : '/api/products', updating ? 'PUT' : 'POST', product);
      notify(updating ? 'Product updated.' : 'Product added.');
      resetForm();
      await refreshInventory();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function deleteProduct() {
    if (!isAdmin || !deleteTarget) return;
    setBusy(true);
    try {
      await apiRequest('/api/products/' + deleteTarget.id, 'DELETE');
      if (editingId === deleteTarget.id) resetForm();
      setDeleteTarget(null);
      notify('Product deleted.');
      await refreshInventory();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  async function adjustStock(product, delta) {
    if (product.quantity + delta < 0) return;
    setBusy(true);
    try {
      const result = await apiRequest('/api/products/' + product.id + '/stock', 'PATCH', { delta });
      if (editingId === product.id) {
        setDraft(old => ({ ...old, quantity: String(result.quantity) }));
        setEditingQuantity(result.quantity);
      }
      notify('Stock updated.');
      await refreshInventory();
    } catch (error) {
      notify(error.message, 'error');
    } finally {
      setBusy(false);
    }
  }

  function downloadReport(items = products) {
    if (loading || loadError) return;
    exportCSV(items);
    notify('Inventory CSV exported.');
  }

  const categories = categoryRecords.map(record => record.name);
  const ready = !loading && !loadError;

  const keyword = search.trim().toLowerCase();
  const filtered = products.filter(p =>
    ((p.sku || "").toLowerCase().includes(keyword) || p.name.toLowerCase().includes(keyword) || p.category.toLowerCase().includes(keyword)) &&
    (category === '' || category === p.category) &&
    (!lowOnly || p.quantity <= lowStockLimit)
  );

  filtered.sort((a, b) => {
    if (sort === 'id-asc') return a.id - b.id;
    if (sort === 'price-asc') return a.price - b.price;
    if (sort === 'price-desc') return b.price - a.price;
    if (sort === 'qty-asc') return a.quantity - b.quantity;
    if (sort === 'name-asc') return a.name.localeCompare(b.name);
    return b.id - a.id;
  });

  // Reuse the same table and product API state on different pages.
  const tableProps = {
    products: filtered, total: products.length, lowStockLimit,
    search, setSearch, category, setCategory, categories,
    sort, setSort, lowOnly,
    setLowOnly: value => navigate(value ? "/reports/low-stock" : "/products"),
    busy, loading, loadError,
    onRetry: refreshInventory, onEdit: editProduct,
    onDelete: isAdmin ? setDeleteTarget : null,
    onAdjustStock: adjustStock,
    onExport: () => downloadReport(lowOnly ? filtered : products)
  };
  const reportProps = { products, ready, loading, loadError, lowStockLimit, onRetry: loadProducts };

  return (
    <div className={"app-layout phase-layout"+(dark?" dark-theme":"")}>
      <Sidebar user={user} role={role} onLogout={onLogout} />
      <main className="workspace phase-workspace">
        <div className="workspace-alerts"><button className="button button-outline" onClick={()=>setDark(!dark)} aria-label={dark?"Light mode":"Dark mode"}>{dark?<Sun size={18}/>:<Moon size={18}/>}<span>{dark?"Light mode":"Dark mode"}</span></button><Link to="/notifications" className="button button-outline notification-bell" aria-label={"Notifications, "+(alerts?.unread??0)+" unread"}><Bell size={19}/><span>Notifications</span>{!!alerts?.unread&&<strong>{alerts.unread}</strong>}</Link></div>
        {settingsError&&<div className="route-error" role="alert">Settings unavailable; using default threshold. <button className="button button-outline" onClick={reloadSettings}>Retry</button></div>}
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/dashboard" element={<Overview {...reportProps} />} />
          <Route path="/products" element={<Products
            draft={draft} setDraft={setDraft} editing={editingId !== null}
            onSave={saveProduct} onCancel={resetForm} busy={busy}
            categories={categories} tableProps={tableProps}
            categoriesLoading={categoriesLoading} categoriesError={categoriesError} onRetryCategories={loadCategories}
          />} />
          <Route path="/masters/categories" element={<Categories records={categoryRecords} isAdmin={isAdmin} loading={categoriesLoading} error={categoriesError} busy={busy} onRetry={refreshInventory} onSave={saveCategory} onDelete={deleteCategory} />} />
          <Route path="/reports/inventory" element={<InventoryReport {...reportProps} onExport={() => downloadReport()} />} />
          <Route path="/reports/low-stock" element={<LowStockReport tableProps={tableProps} />} />
          <Route path="/purchases" element={<OrdersPage key="purchase" type="purchase" products={products} inventoryReady={ready} role={role} onInventoryChange={refreshInventory} notify={notify} />} />
          <Route path="/sales" element={<OrdersPage key="sale" type="sale" products={products} inventoryReady={ready} role={role} onInventoryChange={refreshInventory} notify={notify} />} />
          {["activity","sales","purchases","sales-outstanding","purchase-outstanding","purchase-details"].map(mode => (
            <Route key={mode} path={"/reports/" + mode} element={<TransactionReports key={mode} mode={mode} role={role} />} />
          ))}
          <Route path="/users" element={isAdmin ? <UsersPage notify={notify}/> : <Navigate to="/dashboard" replace/>} />
          <Route path="/profile" element={<Profile user={user} role={role} />} />
          <Route path="/invoice/:id" element={<InvoicePage key={pathname} role={role}/>} />
          <Route path="/reports/returns" element={<ReturnsReport/>} />
          <Route path="/notifications" element={<NotificationsPage data={alerts} error={alertsError} reload={reloadAlerts}/>} />
          <Route path="/settings" element={isAdmin ? <SettingsPage settings={settings} onSaved={value=>{setSettings(value);reloadAlerts();}} notify={notify}/> : <Navigate to="/dashboard" replace/>} />
          <Route path="/backup" element={isAdmin ? <BackupPage/> : <Navigate to="/dashboard" replace/>} />
          <Route path="/audit" element={isAdmin ? <AuditPage/> : <Navigate to="/dashboard" replace/>} />
          <Route path="/masters/customers" element={<MastersPage key="customer" type="customer" role={role} notify={notify}/>} />
          <Route path="/masters/suppliers" element={<MastersPage key="supplier" type="supplier" role={role} notify={notify}/>} />
          <Route path="/masters/taxes" element={<MastersPage key="tax" type="tax" role={role} notify={notify}/>} />
          <Route path="/import/products" element={isAdmin ? <ImportProducts notify={notify} onInventoryChange={refreshInventory}/> : <Navigate to="/dashboard" replace/>} />
          <Route path="*" element={<Navigate to="/dashboard" replace />} />
        </Routes>
      </main>
      {toast && <div className={"toast toast-" + toast.type} role="status">{toast.type === "success" ? <Check size={20} /> : <CircleAlert size={20} />}<span>{toast.message}</span><button className="icon-button" aria-label="Dismiss notification" onClick={() => setToast(null)}><X size={16} /></button></div>}
      {isAdmin && deleteTarget && <dialog ref={deleteDialog} className="dialog" aria-labelledby="dialog-title" onCancel={event => { event.preventDefault(); if (!busy) setDeleteTarget(null); }}>
        <div className="dialog-icon"><AlertTriangle size={26} /></div>
        <h2 id="dialog-title">Delete product?</h2>
        <p>Remove <strong>{deleteTarget.name}</strong> from inventory? This cannot be undone.</p>
        <div className="dialog-actions">
          <button autoFocus className="button button-outline" disabled={busy} onClick={() => setDeleteTarget(null)}>Cancel</button>
          <button className="button button-danger" disabled={busy} onClick={deleteProduct}>{busy ? "Deleting…" : "Delete product"}</button>
        </div>
      </dialog>}
    </div>
  );
}
