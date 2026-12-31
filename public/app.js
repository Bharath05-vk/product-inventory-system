const API = "/api/products";

// Auth check
const loggedInUser = localStorage.getItem("loggedInUser");
if (!loggedInUser) {
  window.location.href = "login.html";
} else {
  document.getElementById("userLabel").textContent = loggedInUser;
}

document.getElementById("logoutBtn").addEventListener("click", () => {
  localStorage.removeItem("loggedInUser");
  window.location.href = "login.html";
});

const form = document.getElementById("productForm");
const table = document.getElementById("productTable");
const search = document.getElementById("search");
const categoryFilter = document.getElementById("categoryFilter");
const sortSelect = document.getElementById("sortSelect");
const lowStockCard = document.getElementById("lowStockCard");
const filterBadge = document.getElementById("filterBadge");

let products = [];
let lowStockOnly = false;
let toastTimer;

function showToast(message, type = "success") {
  const toast = document.getElementById("toast");
  toast.textContent = message;
  toast.className = `toast ${type}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toast.classList.add("hidden"), 2500);
}

// READ: Get all products
async function loadProducts() {
  try {
    const response = await fetch(API);
    if (!response.ok) throw new Error("Unable to load products");
    products = await response.json();
    displayProducts();
    updateStats();
  } catch (error) {
    showToast(error.message, "error");
  }
}

// DISPLAY PRODUCTS
function displayProducts() {
  const keyword = search.value.trim().toLowerCase();
  const selectedCat = categoryFilter.value;

  let filtered = products.filter((p) => {
    const matchesSearch =
      p.name.toLowerCase().includes(keyword) ||
      p.category.toLowerCase().includes(keyword);
    const matchesCat =
      selectedCat === "All" ||
      p.category.toLowerCase() === selectedCat.toLowerCase();
    const matchesLow = !lowStockOnly || Number(p.quantity) <= 5;
    return matchesSearch && matchesCat && matchesLow;
  });

  // Sort
  const sortBy = sortSelect.value;
  filtered.sort((a, b) => {
    if (sortBy === "id-asc") return Number(a.id) - Number(b.id);
    if (sortBy === "id-desc") return Number(b.id) - Number(a.id);
    if (sortBy === "price-asc") return Number(a.price) - Number(b.price);
    if (sortBy === "price-desc") return Number(b.price) - Number(a.price);
    if (sortBy === "qty-asc") return Number(a.quantity) - Number(b.quantity);
    if (sortBy === "name-asc") return a.name.localeCompare(b.name);
    return 0;
  });

  table.innerHTML = "";

  if (filtered.length === 0) {
    table.innerHTML = `<tr><td colspan="7" style="text-align:center;color:#64748b;padding:30px;">No products found</td></tr>`;
    return;
  }

  filtered.forEach((p) => {
    let status = "In Stock";
    let statusClass = "in-stock";
    if (Number(p.quantity) === 0) {
      status = "Out of Stock";
      statusClass = "out-stock";
    } else if (Number(p.quantity) <= 5) {
      status = "Low Stock";
      statusClass = "low-stock";
    }

    const tr = document.createElement("tr");

    // ID
    const idTd = document.createElement("td");
    idTd.textContent = p.id;
    tr.appendChild(idTd);

    // Name
    const nameTd = document.createElement("td");
    nameTd.className = "capitalize";
    nameTd.innerHTML = `<strong>${p.name}</strong>`;
    tr.appendChild(nameTd);

    // Category
    const catTd = document.createElement("td");
    catTd.className = "capitalize";
    catTd.textContent = p.category;
    tr.appendChild(catTd);

    // Price
    const priceTd = document.createElement("td");
    priceTd.textContent = `₹${Number(p.price).toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`;
    tr.appendChild(priceTd);

    // Quantity with inline - / +
    const qtyTd = document.createElement("td");
    const qtyWrap = document.createElement("div");
    qtyWrap.className = "qty-control";

    const minusBtn = document.createElement("button");
    minusBtn.type = "button";
    minusBtn.className = "qty-btn";
    minusBtn.textContent = "−";
    minusBtn.disabled = Number(p.quantity) <= 0;
    minusBtn.addEventListener("click", () => adjustStock(p, -1));

    const qtySpan = document.createElement("span");
    qtySpan.textContent = p.quantity;

    const plusBtn = document.createElement("button");
    plusBtn.type = "button";
    plusBtn.className = "qty-btn";
    plusBtn.textContent = "+";
    plusBtn.addEventListener("click", () => adjustStock(p, 1));

    qtyWrap.append(qtySpan, minusBtn, plusBtn);
    qtyTd.appendChild(qtyWrap);
    tr.appendChild(qtyTd);

    // Status
    const statusTd = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = `status ${statusClass}`;
    badge.textContent = status;
    statusTd.appendChild(badge);
    tr.appendChild(statusTd);

    // Actions
    const actionTd = document.createElement("td");
    const editBtn = document.createElement("button");
    editBtn.textContent = "Edit";
    editBtn.className = "edit-btn";
    editBtn.addEventListener("click", () => editProduct(p.id));

    const deleteBtn = document.createElement("button");
    deleteBtn.textContent = "Delete";
    deleteBtn.className = "delete-btn";
    deleteBtn.addEventListener("click", () => deleteProduct(p.id, p.name));

    actionTd.append(editBtn, deleteBtn);
    tr.appendChild(actionTd);

    table.appendChild(tr);
  });
}

// Quick + / - stock update
async function adjustStock(product, delta) {
  const newQty = Math.max(0, Number(product.quantity) + delta);
  try {
    const res = await fetch(`${API}/${encodeURIComponent(product.id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: product.name,
        category: product.category,
        price: Number(product.price),
        quantity: newQty,
      }),
    });
    const result = await res.json();
    if (!res.ok) throw new Error(result.message);
    await loadProducts();
  } catch (err) {
    showToast(err.message, "error");
  }
}

// CREATE & UPDATE
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const id = document.getElementById("productId").value;

  const product = {
    name: document.getElementById("name").value.trim(),
    category: document.getElementById("category").value,
    price: Number(document.getElementById("price").value),
    quantity: Number(document.getElementById("quantity").value),
  };

  if (
    !product.name ||
    !product.category ||
    !Number.isFinite(product.price) ||
    product.price < 0 ||
    !Number.isInteger(product.quantity) ||
    product.quantity < 0
  ) {
    showToast("Please enter valid product details.", "error");
    return;
  }

  try {
    const response = await fetch(
      id ? `${API}/${encodeURIComponent(id)}` : API,
      {
        method: id ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(product),
      }
    );

    const result = await response.json();
    if (!response.ok) throw new Error(result.message);

    showToast(id ? "Product updated!" : "Product added!", "success");
    resetForm();
    await loadProducts();
  } catch (error) {
    showToast(error.message, "error");
  }
});

// EDIT
function editProduct(id) {
  const p = products.find((item) => String(item.id) === String(id));
  if (!p) return;

  document.getElementById("productId").value = p.id;
  document.getElementById("name").value = p.name;
  document.getElementById("category").value = p.category;
  document.getElementById("price").value = p.price;
  document.getElementById("quantity").value = p.quantity;

  document.getElementById("formTitle").textContent = "Update Product";
  document.getElementById("submitBtn").textContent = "Save Changes";
  document.getElementById("cancelBtn").hidden = false;

  window.scrollTo({ top: 0, behavior: "smooth" });
}

// DELETE
async function deleteProduct(id, name) {
  if (!confirm(`Are you sure you want to delete "${name}"?`)) return;

  try {
    const response = await fetch(`${API}/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.message);

    showToast("Product deleted!", "success");
    await loadProducts();
  } catch (error) {
    showToast(error.message, "error");
  }
}

// STATS
function updateStats() {
  document.getElementById("totalProducts").textContent = products.length;
  document.getElementById("totalStock").innerHTML = `${products.reduce(
    (sum, p) => sum + Number(p.quantity),
    0
  )} <small>units</small>`;
  document.getElementById("lowStock").textContent = products.filter(
    (p) => Number(p.quantity) <= 5
  ).length;

  const totalValue = products.reduce(
    (sum, p) => sum + Number(p.price) * Number(p.quantity),
    0
  );
  document.getElementById("totalValue").textContent =
    "₹" + totalValue.toLocaleString("en-IN");
}

// EXPORT CSV
document.getElementById("exportBtn").addEventListener("click", () => {
  const headers = ["ID", "Name", "Category", "Price", "Quantity"];
  const rows = products.map((p) => [
    p.id,
    `"${p.name.replace(/"/g, '""')}"`,
    `"${p.category}"`,
    p.price,
    p.quantity,
  ]);
  const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "inventory.csv";
  a.click();
  showToast("Exported inventory.csv", "success");
});

// RESET FORM
function resetForm() {
  form.reset();
  document.getElementById("productId").value = "";
  document.getElementById("formTitle").textContent = "Add New Product";
  document.getElementById("submitBtn").textContent = "+ Add Product";
  document.getElementById("cancelBtn").hidden = true;
}

document.getElementById("cancelBtn").addEventListener("click", resetForm);

// Low stock KPI click toggle
lowStockCard.addEventListener("click", () => {
  lowStockOnly = !lowStockOnly;
  lowStockCard.classList.toggle("active", lowStockOnly);
  filterBadge.classList.toggle("hidden", !lowStockOnly);
  displayProducts();
});

filterBadge.addEventListener("click", () => {
  lowStockOnly = false;
  lowStockCard.classList.remove("active");
  filterBadge.classList.add("hidden");
  displayProducts();
});

search.addEventListener("input", displayProducts);
categoryFilter.addEventListener("change", displayProducts);
sortSelect.addEventListener("change", displayProducts);

// Initial load
loadProducts();