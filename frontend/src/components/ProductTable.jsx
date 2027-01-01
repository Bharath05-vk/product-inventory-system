
import {
  ArrowDownUp,
  Download,
  PackageSearch,
  Pencil,
  Plus,
  Minus,
  Search,
  Trash2,
  X,
  RefreshCw
} from "lucide-react";

import {
  currency,
  stockStatus
} from "../api.js";

export default function ProductTable({

  products,
  total,

  search,
  setSearch,

  category,
  setCategory,
  categories,

  sort,
  setSort,

  lowOnly,
  setLowOnly,

  busy,
  loading,
  loadError,

  onRetry,
  onEdit,
  onDelete,
  onAdjustStock,
  onExport

}) {

  // Clear filters
  function clearFilters() {

    setSearch("");

    setCategory("All");

    setLowOnly(false);

  }

  return (

    <section
      className="panel table-panel"
      id="products"
    >

      {/* TABLE HEADER */}

      <div className="panel-heading table-title">

        <div>

          <h2>Products</h2>

          <p>
            {products.length} of {total} products
          </p>

        </div>

        <button
          className="button button-outline"
          onClick={onExport}
          disabled={loading || !!loadError}
        >

          <Download size={17} />

          Export CSV

        </button>

      </div>

      {/* SEARCH AND FILTERS */}

      <div className="table-toolbar">

        <div className="search-wrap">

          <Search size={18} />

          <input

            aria-label="Search products"

            type="search"

            placeholder="Search products..."

            value={search}

            onChange={e => setSearch(e.target.value)}

          />

        </div>

        {/* Category filter */}

        <select

          aria-label="Filter category"

          value={category}

          onChange={e => setCategory(e.target.value)}

        >

          <option value="All">
            All categories
          </option>

          {categories.map(c => (

            <option key={c} value={c}>
              {c}
            </option>

          ))}

        </select>

        {/* Sorting */}

        <div className="sort-wrap">

          <ArrowDownUp size={16} />

          <select

            aria-label="Sort products"

            value={sort}

            onChange={e => setSort(e.target.value)}

          >

            <option value="id-desc">
              Newest first
            </option>

            <option value="id-asc">
              Oldest first
            </option>

            <option value="price-asc">
              Price: low to high
            </option>

            <option value="price-desc">
              Price: high to low
            </option>

            <option value="qty-asc">
              Stock: low to high
            </option>

            <option value="name-asc">
              Name: A to Z
            </option>

          </select>

        </div>

        {/* Low stock filter badge */}

        {lowOnly && (

          <button

            className="filter-chip"

            onClick={() => setLowOnly(false)}

          >

            Needs restock

            <X size={14} />

          </button>

        )}

      </div>

      {/* PRODUCT TABLE */}

      <div className="table-scroll">

        <table>

          <thead>

            <tr>

              <th>ID</th>

              <th>Product</th>

              <th>Category</th>

              <th>Price</th>

              <th>Quantity</th>

              <th>Status</th>

              <th className="actions-heading">
                Actions
              </th>

            </tr>

          </thead>

          <tbody>

            {!loading &&
              !loadError &&
              products.map(p => {

                const status = stockStatus(
                  p.quantity
                );

                return (

                  <tr key={p.id}>

                    {/* ID */}

                    <td className="product-id">
                      #{p.id}
                    </td>

                    {/* Product name */}

                    <td>

                      <div className="product-name">

                        <span className="product-initial">

                          {p.name
                            .charAt(0)
                            .toUpperCase()}

                        </span>

                        <strong>{p.name}</strong>

                      </div>

                    </td>

                    {/* Category */}

                    <td>

                      <span className="category-label">
                        {p.category}
                      </span>

                    </td>

                    {/* Price */}

                    <td className="price-cell">

                      {currency(p.price)}

                    </td>

                    {/* Quantity controls */}

                    <td>

                      <div className="quantity-control">

                        <button

                          className="quantity-button"

                          aria-label={
                            "Decrease stock for " + p.name
                          }

                          onClick={() =>
                            onAdjustStock(p, -1)
                          }

                          disabled={
                            busy || p.quantity <= 0
                          }

                        >

                          <Minus size={14} />

                        </button>

                        <span>{p.quantity}</span>

                        <button

                          className="quantity-button"

                          aria-label={
                            "Increase stock for " + p.name
                          }

                          onClick={() =>
                            onAdjustStock(p, 1)
                          }

                          disabled={busy}

                        >

                          <Plus size={14} />

                        </button>

                      </div>

                    </td>

                    {/* Stock status */}

                    <td>

                      <span
                        className={
                          "status-badge status-" +
                          status.type
                        }
                      >

                        <span />

                        {status.title}

                      </span>

                    </td>

                    {/* ACTION BUTTONS */}

                    <td>

                      <div className="row-actions">

                        {/* Edit — Admin and Staff */}

                        <button

                          className="icon-button edit-action"

                          aria-label={"Edit " + p.name}

                          title="Edit product"

                          disabled={busy}

                          onClick={() => onEdit(p)}

                        >

                          <Pencil size={17} />

                        </button>

                        {/* Delete — Admin only */}

                        {onDelete && (

                          <button

                            className="icon-button delete-action"

                            aria-label={"Delete " + p.name}

                            title="Delete product"

                            disabled={busy}

                            onClick={() => onDelete(p)}

                          >

                            <Trash2 size={17} />

                          </button>

                        )}

                      </div>

                    </td>

                  </tr>

                );

              })}

            {/* Empty, loading and error states */}

            {(loading ||
              loadError ||
              products.length === 0) && (

                <tr>

                  <td colSpan="7">

                    <div className="empty-state">

                      {loading

                        ? (
                          <RefreshCw
                            className="spin"
                            size={28}
                          />
                        )

                        : (
                          <PackageSearch
                            size={36}
                            strokeWidth={1.5}
                          />
                        )

                      }

                      <strong>

                        {loading

                          ? "Loading products..."

                          : loadError

                            ? "Could not load inventory"

                            : total === 0

                              ? "Your inventory is empty"

                              : "No matching products"

                        }

                      </strong>

                      <p>

                        {loadError ||

                          (!loading &&

                            (total === 0

                              ? "Add your first product using the form above."

                              : "Try a different search or clear the filters."

                            )

                          )

                        }

                      </p>

                      {loadError ? (

                        <button

                          className="button button-outline"

                          onClick={onRetry}

                        >
                          Try again
                        </button>

                      ) : !loading && total > 0 && (

                        <button

                          className="button button-outline"

                          onClick={clearFilters}

                        >
                          Clear filters
                        </button>

                      )}

                    </div>

                  </td>

                </tr>

              )}

          </tbody>

        </table>

      </div>

    </section>

  );

}
