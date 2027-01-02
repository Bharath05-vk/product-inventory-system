
// API request function
export async function apiRequest(
  url,
  method = "GET",
  body
) {

  const options = {
    method,
    credentials: "same-origin"
  };

  // Check whether request contains data
  if (body !== undefined) {

    options.headers = {
      "Content-Type": "application/json"
    };

    options.body = JSON.stringify(body);

  }

  // Send request to backend
  const response = await fetch(url, options);

  // Convert response to JSON
  const result = await response.json()
    .catch(() => null);

  // Check expired or missing session
  if (
    response.status === 401 &&
    url.startsWith("/api/") && !["/api/login", "/api/signup", "/api/me"].includes(url)
  ) {

    window.dispatchEvent(
      new Event("session-expired")
    );

  }

  // Handle errors
  if (!response.ok) {

    throw new Error(

      result?.message ||

      "Request failed. Check whether the backend is running."

    );

  }

  // Validate response
  if (result === null) {

    throw new Error(
      "Unexpected server response."
    );

  }

  if (method !== "GET") window.dispatchEvent(new Event("stockflow-change"));
  return result;

}

// Product categories
export const CATEGORIES = [

  "Electronics",

  "Clothing",

  "Grocery",

  "Accessories",

  "Furniture",

  "Fashion",

  "Stationery"

];

// Low stock threshold
export const LOW_STOCK_LIMIT = 5;

// Empty product form
export const emptyProduct = {

  sku: "",
  name: "",

  category: "",

  price: "",

  quantity: ""

};

// Format currency
export function currency(value) {

  return new Intl.NumberFormat("en-IN", {

    style: "currency",

    currency: "INR",

    minimumFractionDigits: 2,

    maximumFractionDigits: 2

  }).format(Number(value));

}

// Format numbers
export function number(value) {

  return new Intl.NumberFormat("en-IN")
    .format(Number(value));

}

// Convert database values into numbers
export function normalizeProduct(product) {

  return {

    ...product,

    id: Number(product.id),

    price: Number(product.price),

    quantity: Number(product.quantity)

  };

}

// Determine stock status
export function stockStatus(quantity, threshold = LOW_STOCK_LIMIT) {

  if (quantity === 0) {

    return {

      title: "Out of stock",

      type: "out"

    };

  }

  if (quantity <= threshold) {

    return {

      title: "Low stock",

      type: "low"

    };

  }

  return {

    title: "In stock",

    type: "in"

  };

}

// Export products as CSV
export function exportCSV(products) {

  // Escape values safely for spreadsheets
  const escape = value => {

    let text = String(value);

    // Prevent spreadsheet formula injection
    if (/^[\s]*[=+\-@]/.test(text)) {

      text = "'" + text;

    }

    return '"' + text.replace(/"/g, '""') + '"';

  };

  // Convert products into CSV rows
  const rows = products.map(p => [

    p.id,

    p.name,

    p.category,

    p.price,

    p.quantity

  ].map(escape).join(","));

  // Include column headers
  const csv = [

    "ID,Name,Category,Price,Quantity",

    ...rows

  ].join("\r\n");

  // Create downloadable CSV file
  const blob = new Blob(

    ["\uFEFF", csv],

    {
      type: "text/csv;charset=utf-8"
    }

  );

  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");

  link.href = url;

  link.download = "inventory.csv";

  link.click();

  // Release temporary URL
  setTimeout(() => {

    URL.revokeObjectURL(url);

  }, 1000);

}

// Used for authenticated PDF and database backup downloads.
export async function downloadFile(url, fallbackName) {
  const response = await fetch(url, { credentials: "same-origin" });
  if (response.status === 401) window.dispatchEvent(new Event("session-expired"));
  if (!response.ok) {
    const data = await response.json().catch(() => null);
    throw new Error(data?.message || "Download failed");
  }
  const file = await response.blob();
  const filename = response.headers.get("Content-Disposition")?.match(/filename="([^"]+)"/)?.[1] || fallbackName;
  const objectUrl = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = objectUrl; link.download = filename; link.click();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
