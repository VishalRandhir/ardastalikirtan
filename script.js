
/* =====================================
   FOUNDATION FUND MANAGER
   HTML + CSS + VANILLA JAVASCRIPT
===================================== */

const SUPABASE_URL = "https://ftxslbqltcojhqnzseou.supabase.co";
const SUPABASE_KEY = "sb_publishable_88MrjgWYDvuj08Ez-vn3tw_DY0vdcm1";

const db = window.supabase.createClient(
  SUPABASE_URL,
  SUPABASE_KEY
);

let donations = [];
let expenses = [];
let kirtans = [];
let currentUser = null;

const $ = id => document.getElementById(id);

const money = value =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2
  }).format(Number(value || 0));

function localDate() {
  const d = new Date();
  const offset = d.getTimezoneOffset();
  return new Date(d.getTime() - offset * 60000)
    .toISOString().slice(0, 10);
}

function safe(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function notify(message) {
  const toast = $("toast");
  toast.textContent = message;
  toast.style.display = "block";

  setTimeout(() => {
    toast.style.display = "none";
  }, 3000);
}

function setBusy(button, busy, originalText) {
  button.disabled = busy;
  button.textContent = busy ? "Saving..." : originalText;
}

/* =====================================
   LOGIN AND AUTHENTICATION
===================================== */

async function checkSession() {
  const { data, error } = await db.auth.getSession();

  if (error) {
    console.error(error);
    return;
  }

  if (data.session) {
    currentUser = data.session.user;
    await startApp();
  } else {
    showLogin();
  }
}

function showLogin() {
  $("loginPage").classList.remove("hidden");
  $("app").classList.add("hidden");
}

async function login(event) {
  event.preventDefault();

  $("loginError").textContent = "";

  const email = $("email").value.trim();
  const password = $("password").value;

  const { data, error } = await db.auth.signInWithPassword({
    email,
    password
  });

  if (error) {
    $("loginError").textContent = error.message;
    return;
  }

  currentUser = data.user;
  await startApp();
}

async function logout() {
  await db.auth.signOut();

  currentUser = null;
  donations = [];
  expenses = [];
  kirtans = [];

  $("app").classList.add("hidden");
  $("loginPage").classList.remove("hidden");
  $("loginForm").reset();
}

async function startApp() {
  $("loginPage").classList.add("hidden");
  $("app").classList.remove("hidden");

  await loadData();
}

db.auth.onAuthStateChange((event, session) => {
  if (event === "SIGNED_OUT") {
    currentUser = null;
    showLogin();
  }
});

/* =====================================
   DATABASE
===================================== */

async function fetchTable(table, orderColumn) {
  const { data, error } = await db
    .from(table)
    .select("*")
    .order(orderColumn, { ascending: false });

  if (error) throw error;
  return data || [];
}

async function loadData() {
  try {
    $("refreshBtn").disabled = true;

    const results = await Promise.all([
      fetchTable("donations", "donation_date"),
      fetchTable("expenses", "expense_date"),
      fetchTable("kirtans", "event_date")
    ]);

    donations = results[0];
    expenses = results[1];
    kirtans = results[2];

    renderAll();
  } catch (error) {
    console.error(error);
    notify("Unable to load records: " + error.message);
  } finally {
    $("refreshBtn").disabled = false;
  }
}

async function insertRecord(table, values) {
  if (!currentUser) throw new Error("Please sign in again.");

  const { error } = await db.from(table).insert({
    ...values,
    created_by: currentUser.id
  });

  if (error) throw error;
}

/* =====================================
   DASHBOARD
===================================== */

function renderDashboard() {
  const totalIn = donations.reduce(
    (sum, item) => sum + Number(item.amount), 0
  );

  const totalOut = expenses.reduce(
    (sum, item) => sum + Number(item.amount), 0
  );

  const donors = new Set(
    donations.map(x => x.donor_name.trim().toLowerCase())
  );

  $("totalDonations").textContent = money(totalIn);
  $("totalExpenses").textContent = money(totalOut);
  $("balance").textContent = money(totalIn - totalOut);
  $("totalDonors").textContent = donors.size;

  $("todayDate").textContent = new Date().toLocaleDateString(
    "en-IN",
    { day: "2-digit", month: "short", year: "numeric" }
  );

  renderDonationRows(
    donations.slice(0, 5),
    $("recentDonations")
  );

  renderExpenseRows(
    expenses.slice(0, 5),
    $("recentExpenses")
  );
}

/* =====================================
   DONATION RECORDS
===================================== */

function renderDonationRows(rows, target) {
  if (!rows.length) {
    target.innerHTML = '<p class="empty">No donations recorded yet.</p>';
    return;
  }

  target.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Donor</th>
            <th>Method</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(x => `
            <tr>
              <td>${safe(x.donation_date)}</td>
              <td>${safe(x.donor_name)}</td>
              <td>${safe(x.payment_mode)}</td>
              <td class="positive">${money(x.amount)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderDonations(search = "") {
  const filtered = donations.filter(x =>
    x.donor_name.toLowerCase().includes(search.toLowerCase()) ||
    (x.transaction_ref || "").toLowerCase().includes(search.toLowerCase())
  );

  renderDonationRows(filtered, $("donationTable"));
}

/* =====================================
   EXPENSE RECORDS
===================================== */

function renderExpenseRows(rows, target) {
  if (!rows.length) {
    target.innerHTML = '<p class="empty">No expenses recorded yet.</p>';
    return;
  }

  target.innerHTML = `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Date</th>
            <th>Category</th>
            <th>Description</th>
            <th>Amount</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map(x => `
            <tr>
              <td>${safe(x.expense_date)}</td>
              <td>${safe(x.category)}</td>
              <td>${safe(x.description)}</td>
              <td class="negative">${money(x.amount)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

function renderExpenses(search = "") {
  const filtered = expenses.filter(x =>
    x.description.toLowerCase().includes(search.toLowerCase()) ||
    x.category.toLowerCase().includes(search.toLowerCase())
  );

  renderExpenseRows(filtered, $("expenseTable"));
}

/* =====================================
   KIRTAN RECORDS
===================================== */

function renderKirtans() {
  if (!kirtans.length) {
    $("kirtanTable").innerHTML =
      '<p class="empty">No kirtan events recorded.</p>';
  } else {
    $("kirtanTable").innerHTML = `
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Event</th>
              <th>Date</th>
              <th>Description</th>
            </tr>
          </thead>
          <tbody>
            ${kirtans.map(k => `
              <tr>
                <td>${safe(k.title)}</td>
                <td>${safe(k.event_date)}</td>
                <td>${safe(k.description || "—")}</td>
              </tr>
            `).join("")}
          </tbody>
        </table>
      </div>
    `;
  }

  $("expenseKirtan").innerHTML =
    '<option value="">Not linked</option>' +
    kirtans.map(k => `
      <option value="${safe(k.id)}">
        ${safe(k.title)} - ${safe(k.event_date)}
      </option>
    `).join("");
}

/* =====================================
   DONOR SUMMARY
===================================== */

function renderDonors() {
  const groups = {};

  donations.forEach(x => {
    const key = x.donor_name.trim().toLowerCase();

    if (!groups[key]) {
      groups[key] = {
        name: x.donor_name,
        total: 0,
        count: 0,
        last: x.donation_date
      };
    }

    groups[key].total += Number(x.amount);
    groups[key].count++;

    if (x.donation_date > groups[key].last) {
      groups[key].last = x.donation_date;
    }
  });

  const list = Object.values(groups)
    .sort((a, b) => b.total - a.total);

  $("donorTable").innerHTML = list.length ? `
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Donor Name</th>
            <th>Donations</th>
            <th>Last Contribution</th>
            <th>Total Amount</th>
          </tr>
        </thead>
        <tbody>
          ${list.map(x => `
            <tr>
              <td>${safe(x.name)}</td>
              <td>${x.count}</td>
              <td>${safe(x.last)}</td>
              <td class="positive">${money(x.total)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  ` : '<p class="empty">No donors yet.</p>';
}

/* =====================================
   REPORTS
===================================== */

function downloadCSV(filename, rows) {
  if (!rows.length) {
    notify("No records available to export.");
    return;
  }

  const keys = Object.keys(rows[0]);

  const escapeCSV = value => {
    let str = String(value ?? "");

    // Prevent spreadsheet formula injection.
    if (/^[\s]*[=+\-@]/.test(str)) str = "'" + str;

    return '"' + str.replace(/"/g, '""') + '"';
  };

  const csv = [
    keys.map(escapeCSV).join(","),
    ...rows.map(row =>
      keys.map(key => escapeCSV(row[key])).join(",")
    )
  ].join("\r\n");

  const blob = new Blob(
    ["\uFEFF" + csv],
    { type: "text/csv;charset=utf-8;" }
  );

  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = filename;
  link.click();

  URL.revokeObjectURL(url);
}

function renderReports() {
  const totalIn = donations.reduce(
    (s, x) => s + Number(x.amount), 0
  );

  const totalOut = expenses.reduce(
    (s, x) => s + Number(x.amount), 0
  );

  $("reportSummary").innerHTML = `
    <h3>Financial Summary</h3>
    <p>Total donations: <strong>${money(totalIn)}</strong></p>
    <p>Total expenses: <strong>${money(totalOut)}</strong></p>
    <p>Available balance: <strong>${money(totalIn - totalOut)}</strong></p>
    <p>Total kirtan events: <strong>${kirtans.length}</strong></p>
  `;
}

/* =====================================
   NAVIGATION
===================================== */

function navigate(page) {
  document.querySelectorAll(".page").forEach(el =>
    el.classList.remove("active-page")
  );

  document.querySelectorAll(".nav-link").forEach(el =>
    el.classList.remove("active")
  );

  $(page).classList.add("active-page");

  const selected = document.querySelector(
    `.nav-link[data-page="${page}"]`
  );

  if (selected) selected.classList.add("active");

  const titles = {
    dashboard: "Dashboard",
    donations: "Donations",
    expenses: "Expenses",
    kirtans: "Kirtan Events",
    donors: "Donors",
    reports: "Financial Reports"
  };

  $("pageTitle").textContent = titles[page] || "Dashboard";
  $("sidebar").classList.remove("open");

  if (page === "reports") renderReports();
}

/* =====================================
   FORM SUBMISSIONS
===================================== */

async function handleForm(event, table, convert) {
  event.preventDefault();

  const form = event.currentTarget;
  const button = form.querySelector('button[type="submit"], button:not([type])');
  const originalText = button.textContent;

  const values = Object.fromEntries(new FormData(form).entries());

  if (convert) convert(values);

  try {
    setBusy(button, true, originalText);
    await insertRecord(table, values);
    form.reset();

    // Restore today's date on date fields.
    form.querySelectorAll('input[type="date"]').forEach(input => {
      input.value = localDate();
    });

    if (table === "kirtans") {
      const title = form.querySelector('[name="title"]');
      if (title) title.value = "Monthly Kirtan";
    }

    await loadData();
    notify("Record saved successfully!");
  } catch (error) {
    console.error(error);
    notify("Error: " + error.message);
  } finally {
    setBusy(button, false, originalText);
  }
}

/* =====================================
   INITIALISE
===================================== */

function renderAll() {
  renderDashboard();
  renderDonations($("donationSearch").value);
  renderExpenses($("expenseSearch").value);
  renderKirtans();
  renderDonors();
  renderReports();
}

function init() {
  if (
    SUPABASE_URL.includes("YOUR_") ||
    SUPABASE_KEY.includes("YOUR_")
  ) {
    $("loginError").textContent =
      "Please configure your Supabase URL and publishable key in script.js.";
  }

  $("loginForm").addEventListener("submit", login);
  $("logoutBtn").addEventListener("click", logout);

  $("refreshBtn").addEventListener("click", loadData);

  document.querySelectorAll(".nav-link").forEach(button => {
    button.addEventListener("click", () =>
      navigate(button.dataset.page)
    );
  });

  document.querySelectorAll("[data-go]").forEach(button => {
    button.addEventListener("click", () =>
      navigate(button.dataset.go)
    );
  });

  $("menuBtn").addEventListener("click", () =>
    $("sidebar").classList.toggle("open")
  );

  $("donationForm").addEventListener("submit", event =>
    handleForm(event, "donations", values => {
      values.amount = Number(values.amount);
    })
  );

  $("expenseForm").addEventListener("submit", event =>
    handleForm(event, "expenses", values => {
      values.amount = Number(values.amount);
      values.kirtan_id = values.kirtan_id || null;
    })
  );

  $("kirtanForm").addEventListener("submit", event =>
    handleForm(event, "kirtans")
  );

  $("donationSearch").addEventListener("input", event =>
    renderDonations(event.target.value)
  );

  $("expenseSearch").addEventListener("input", event =>
    renderExpenses(event.target.value)
  );

  $("donationExport").addEventListener("click", () =>
    downloadCSV("donations.csv", donations)
  );

  $("expenseExport").addEventListener("click", () =>
    downloadCSV("expenses.csv", expenses)
  );

  document.querySelectorAll('input[type="date"]').forEach(input => {
    input.value = localDate();
  });

  $("todayDate").textContent = localDate();

  checkSession();
}

init();
