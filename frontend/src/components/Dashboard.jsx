
import { useEffect, useRef, useState } from "react";

import {
  AlertTriangle,
  ArrowDownToLine,
  Box,
  Check,
  ChevronRight,
  CircleAlert,
  LayoutDashboard,
  LogOut,
  Package,
  Plus,
  Wallet,
  X
} from "lucide-react";

import { Brand } from "./Login.jsx";
import ProductForm from "./ProductForm.jsx";
import ProductTable from "./ProductTable.jsx";

import {
  apiRequest,
  CATEGORIES,
  LOW_STOCK_LIMIT,
  currency,
  number,
  emptyProduct,
  exportCSV,
  normalizeProduct
} from "../api.js";

// Dashboard statistics card
function StatCard({
  label,
  value,
  detail,
  icon: Icon,
  tone,
  onClick
}) {

  const content = (
    <>
      <div className={"stat-icon " + tone}>
        <Icon size={21} strokeWidth={1.9} />
      </div>

      <div className="stat-label">
        {label}
      </div>

      <div className="stat-value">
        {value}
      </div>

      <div className="stat-detail">
        {detail}
      </div>

      {onClick && (
        <ChevronRight
          className="stat-arrow"
          size={16}
        />
      )}
    </>
  );

  return onClick ? (

    <button
      className="stat-card stat-button"
      onClick={onClick}
    >
      {content}
    </button>

  ) : (

    <article className="stat-card">
      {content}
    </article>

  );
}

// Stock health component
function StockHealth({ products, ready }) {

  const healthy = products.filter(
    p => p.quantity > LOW_STOCK_LIMIT
  ).length;

  const low = products.filter(
    p =>
      p.quantity > 0 &&
      p.quantity <= LOW_STOCK_LIMIT
  ).length;

  const out = products.filter(
    p => p.quantity === 0
  ).length;

  const parts = [
    {
      label: "In stock",
      value: healthy,
      color: "good"
    },
    {
      label: "Low stock",
      value: low,
      color: "warning"
    },
    {
      label: "Out of stock",
      value: out,
      color: "danger"
    }
  ];

  return (

    <section className="panel stock-panel">

      <div className="panel-heading">

        <div>
          <h2>Stock health</h2>
          <p>Product availability breakdown</p>
        </div>

      </div>

      <div className="stock-total">

        {ready ? number(products.length) : "—"}

        <span> products</span>

      </div>

      <div
        className="health-bar"
        aria-label="Stock status breakdown"
      >

        {ready &&
          products.length > 0 &&
          parts.map(part => (

            <div
              key={part.label}
              className={part.color}
              style={{
                width:
                  (part.value / products.length * 100)
                  + "%"
              }}
            />

          ))
        }

      </div>

      <div className="health-legend">

        {parts.map(part => (

          <div key={part.label}>

            <span
              className={"legend-dot " + part.color}
            />

            <span>{part.label}</span>

            <strong>
              {ready ? part.value : "—"}
            </strong>

          </div>

        ))}

      </div>

      <p className="stock-footnote">

        Low stock: 1–{LOW_STOCK_LIMIT} units.
        Out of stock: 0 units.

      </p>

    </section>

  );
}

// MAIN DASHBOARD
export default function Dashboard({
  user,
  role,
  onLogout
}) {

  // Check user role
  const isAdmin = role === "admin";

  // React states
  const [products, setProducts] = useState([]);

  const [draft, setDraft] = useState({
    ...emptyProduct
  });

  const [editingId, setEditingId] = useState(null);

  const [search, setSearch] = useState("");

  const [category, setCategory] = useState("All");

  const [sort, setSort] = useState("id-desc");

  const [lowOnly, setLowOnly] = useState(false);

  const [activeNav, setActiveNav] =
    useState("overview");

  const [busy, setBusy] = useState(false);

  const [loading, setLoading] = useState(true);

  const [loadError, setLoadError] = useState("");

  const [toast, setToast] = useState(null);

  const [deleteTarget, setDeleteTarget] =
    useState(null);

  const toastTimer = useRef(null);

  const deleteDialog = useRef(null);

  // Load products when dashboard opens
  useEffect(() => {

    loadProducts();

    return () => clearTimeout(toastTimer.current);

  }, []);

  // Open delete confirmation dialog
  useEffect(() => {

    if (
      deleteTarget &&
      deleteDialog.current &&
      !deleteDialog.current.open
    ) {
      deleteDialog.current.showModal();
    }

  }, [deleteTarget]);

  // Toast notification
  function notify(message, type = "success") {

    clearTimeout(toastTimer.current);

    setToast({ message, type });

    toastTimer.current = setTimeout(
      () => setToast(null),
      3500
    );

  }

  // READ products
  async function loadProducts() {

    setLoading(true);

    setLoadError("");

    try {

      const result = await apiRequest("/api/products");

      setProducts(
        result.map(normalizeProduct)
      );

    } catch (error) {

      setLoadError(error.message);

    } finally {

      setLoading(false);

    }

  }

  // Reset product form
  function resetForm() {

    setDraft({ ...emptyProduct });

    setEditingId(null);

  }

  // Scroll to section
  function goTo(id) {

    document.getElementById(id)?.scrollIntoView({
      behavior: "smooth",
      block: "start"
    });

  }

  // Sidebar navigation
  function navigate(section) {

    setActiveNav(section);

    setLowOnly(section === "low");

    goTo(
      section === "overview"
        ? "overview"
        : "products"
    );

  }

  // Add product button
  function startNewProduct() {

    resetForm();

    goTo("product-form");

    document.getElementById("name")?.focus({
      preventScroll: true
    });

  }

  // Edit product form
  function editProduct(product) {

    setEditingId(product.id);

    setDraft({
      name: product.name,
      category: product.category,
      price: String(product.price),
      quantity: String(product.quantity)
    });

    goTo("product-form");

    document.getElementById("name")?.focus({
      preventScroll: true
    });

  }

  // CREATE and UPDATE product
  async function saveProduct(event) {

    event.preventDefault();

    const product = {
      name: draft.name.trim(),
      category: draft.category,
      price: Number(draft.price),
      quantity: Number(draft.quantity)
    };

    // Product validation
    if (
      !product.name ||
      product.name.length > 15 ||
      !product.category ||
      draft.price === "" ||
      draft.quantity === "" ||
      !Number.isFinite(product.price) ||
      product.price < 0 ||
      !Number.isInteger(product.quantity) ||
      product.quantity < 0
    ) {

      notify(
        "Please enter valid product details.",
        "error"
      );

      return;

    }

    setBusy(true);

    try {

      const updating = editingId !== null;

      await apiRequest(
        updating
          ? "/api/products/" + editingId
          : "/api/products",

        updating ? "PUT" : "POST",

        product
      );

      notify(
        updating
          ? "Product updated."
          : "Product added."
      );

      resetForm();

      await loadProducts();

    } catch (error) {

      notify(error.message, "error");

    } finally {

      setBusy(false);

    }

  }

  // DELETE product — Admin only
  async function deleteProduct() {

    if (!isAdmin) {

      notify("Admin access required", "error");

      return;

    }

    if (!deleteTarget) return;

    setBusy(true);

    try {

      await apiRequest(
        "/api/products/" + deleteTarget.id,
        "DELETE"
      );

      if (editingId === deleteTarget.id) {
        resetForm();
      }

      setDeleteTarget(null);

      notify("Product deleted.");

      await loadProducts();

    } catch (error) {

      notify(error.message, "error");

    } finally {

      setBusy(false);

    }

  }

  // Increase or decrease stock
  async function adjustStock(product, delta) {

    if (product.quantity + delta < 0) return;

    setBusy(true);

    try {

      await apiRequest(

        "/api/products/" + product.id,

        "PUT",

        {
          name: product.name,
          category: product.category,
          price: product.price,
          quantity: product.quantity + delta
        }

      );

      if (editingId === product.id) {

        setDraft(old => ({

          ...old,

          quantity: String(
            product.quantity + delta
          )

        }));

      }

      notify("Stock updated.");

      await loadProducts();

    } catch (error) {

      notify(error.message, "error");

    } finally {

      setBusy(false);

    }

  }

  // Export CSV
  function downloadReport() {

    if (loading || loadError) return;

    exportCSV(products);

    notify("Inventory CSV exported.");

  }

  // Total available stock
  const totalStock = products.reduce(
    (sum, p) => sum + p.quantity,
    0
  );

  // Total inventory value
  const totalValue = products.reduce(
    (sum, p) => sum + p.price * p.quantity,
    0
  );

  // Low stock count
  const lowCount = products.filter(
    p => p.quantity <= LOW_STOCK_LIMIT
  ).length;

  // Available categories
  const categories = [
    ...new Set([
      ...CATEGORIES,
      ...products.map(p => p.category)
    ])
  ];

  const ready = !loading && !loadError;

  const keyword = search.trim().toLowerCase();

  // Search and filter
  const filtered = products.filter(p =>

    (
      p.name.toLowerCase().includes(keyword) ||
      p.category.toLowerCase().includes(keyword)
    ) &&

    (
      category === "All" ||
      category === p.category
    ) &&

    (
      !lowOnly ||
      p.quantity <= LOW_STOCK_LIMIT
    )

  );

  // Sort products
  filtered.sort((a, b) => {

    if (sort === "id-asc")
      return a.id - b.id;

    if (sort === "price-asc")
      return a.price - b.price;

    if (sort === "price-desc")
      return b.price - a.price;

    if (sort === "qty-asc")
      return a.quantity - b.quantity;

    if (sort === "name-asc")
      return a.name.localeCompare(b.name);

    return b.id - a.id;

  });

  return (

    <div className="app-layout">

      {/* SIDEBAR */}

      <aside className="sidebar">

        <Brand />

        <nav
          className="navigation"
          aria-label="Inventory navigation"
        >

          <button
            className={
              activeNav === "overview"
                ? "nav-item active"
                : "nav-item"
            }
            onClick={() => navigate("overview")}
          >
            <LayoutDashboard size={19} />
            <span>Overview</span>
          </button>

          <button
            className={
              activeNav === "products"
                ? "nav-item active"
                : "nav-item"
            }
            onClick={() => navigate("products")}
          >
            <Package size={19} />
            <span>Products</span>
          </button>

          <button
            className={
              activeNav === "low"
                ? "nav-item active"
                : "nav-item"
            }
            onClick={() => navigate("low")}
          >
            <AlertTriangle size={19} />
            <span>Low stock</span>
          </button>

          <button
            className="nav-item"
            onClick={downloadReport}
            disabled={!ready}
          >
            <ArrowDownToLine size={19} />
            <span>Export CSV</span>
          </button>

        </nav>

        {/* Logged-in user */}

        <div className="sidebar-footer">

          <div className="user-avatar">
            {user.charAt(0).toUpperCase()}
          </div>

          <div className="user-detail">

            <strong>{user}</strong>

            <span>
              {isAdmin ? "Administrator" : "Staff"}
            </span>

          </div>

          <button
            className="logout-button"
            type="button"
            aria-label="Log out"
            title="Log out"
            onClick={onLogout}
          >
            <LogOut size={19} />
          </button>

        </div>

      </aside>

      {/* MAIN DASHBOARD */}

      <main className="workspace" id="overview">

        <header className="workspace-header">

          <div>

            <h1>Inventory overview</h1>

            <p>
              Manage products and monitor stock
              in one place.
            </p>

          </div>

          <button
            className="button button-primary"
            onClick={startNewProduct}
            disabled={busy}
          >
            <Plus size={19} />
            New product
          </button>

        </header>

        {/* STATISTICS */}

        <section
          className="stats-grid"
          aria-label="Inventory summary"
        >

          <StatCard
            label="Total products"
            value={
              ready ? number(products.length) : "—"
            }
            detail="Product records"
            icon={Box}
            tone="blue"
          />

          <StatCard
            label="Total stock"
            value={
              ready ? number(totalStock) : "—"
            }
            detail="Units available"
            icon={Package}
            tone="violet"
          />

          <StatCard
            label="Needs restock"
            value={
              ready ? number(lowCount) : "—"
            }
            detail={
              LOW_STOCK_LIMIT +
              " units or fewer, including zero"
            }
            icon={AlertTriangle}
            tone="amber"
            onClick={() => navigate("low")}
          />

          <StatCard
            label="Inventory value"
            value={
              ready ? currency(totalValue) : "—"
            }
            detail="Unit price × quantity"
            icon={Wallet}
            tone="teal"
          />

        </section>

        {/* PRODUCT FORM AND STOCK HEALTH */}

        <div className="workspace-grid">

          <ProductForm
            draft={draft}
            setDraft={setDraft}
            editing={editingId !== null}
            onSave={saveProduct}
            onCancel={resetForm}
            busy={busy}
            categories={categories}
          />

          <StockHealth
            products={products}
            ready={ready}
          />

        </div>

        {/* PRODUCT TABLE */}

        <ProductTable

          products={filtered}
          total={products.length}

          search={search}
          setSearch={setSearch}

          category={category}
          setCategory={setCategory}
          categories={categories}

          sort={sort}
          setSort={setSort}

          lowOnly={lowOnly}

          setLowOnly={value => {
            setLowOnly(value);
            setActiveNav(
              value ? "low" : "products"
            );
          }}

          busy={busy}
          loading={loading}
          loadError={loadError}

          onRetry={loadProducts}

          onEdit={editProduct}

          onDelete={
            isAdmin ? setDeleteTarget : null
          }

          onAdjustStock={adjustStock}

          onExport={downloadReport}

        />

      </main>

      {/* TOAST NOTIFICATION */}

      {toast && (

        <div
          className={"toast toast-" + toast.type}
          role="status"
        >

          {toast.type === "success"

            ? <Check size={20} />

            : <CircleAlert size={20} />

          }

          <span>{toast.message}</span>

          <button
            className="icon-button"
            aria-label="Dismiss notification"
            onClick={() => setToast(null)}
          >
            <X size={16} />
          </button>

        </div>

      )}

      {/* DELETE CONFIRMATION — ADMIN ONLY */}

      {isAdmin && deleteTarget && (

        <dialog
          ref={deleteDialog}
          className="dialog"
          aria-labelledby="dialog-title"
          onCancel={event => {
            event.preventDefault();

            if (!busy) {
              setDeleteTarget(null);
            }
          }}
        >

          <div className="dialog-icon">
            <AlertTriangle size={26} />
          </div>

          <h2 id="dialog-title">
            Delete product?
          </h2>

          <p>
            Remove <strong>{deleteTarget.name}</strong>
            {" "}from inventory?
            This cannot be undone.
          </p>

          <div className="dialog-actions">

            <button
              autoFocus
              className="button button-outline"
              disabled={busy}
              onClick={() => setDeleteTarget(null)}
            >
              Cancel
            </button>

            <button
              className="button button-danger"
              disabled={busy}
              onClick={deleteProduct}
            >
              {busy ? "Deleting..." : "Delete product"}
            </button>

          </div>

        </dialog>

      )}

    </div>

  );

}
