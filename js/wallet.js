/* ==========================================================================
   SkillSwap – Credit Wallet & Double-Checked Ledger Logic
   ========================================================================== */
(function (root) {
  "use strict";

  const VALID_TYPES = [
    "Initial credit",
    "Booking deduction",
    "Cancellation refund",
    "Teaching earnings"
  ];

  function getStorage() {
    if (typeof SkillSwapStorage !== "undefined") return SkillSwapStorage;
    if (typeof require === "function") return require("./storage.js");
    throw new Error("SkillSwapStorage is not loaded.");
  }

  function getData() {
    if (typeof SkillSwapData !== "undefined") return SkillSwapData;
    if (typeof require === "function") return require("./data.js");
    throw new Error("SkillSwapData is not loaded.");
  }

  function getMemberTransactions(memberId) {
    const state = getStorage().getState();
    return state.transactions
      .filter((t) => t.memberId === memberId)
      .slice()
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }

  function getLedgerBalance(memberId) {
    const state = getStorage().getState();
    return state.transactions
      .filter((t) => t.memberId === memberId)
      .reduce((sum, t) => sum + Number(t.amount || 0), 0);
  }

  function getWalletSummary(memberId) {
    const Storage = getStorage();
    const member = Storage.getMemberById(memberId);
    const txns = getMemberTransactions(memberId);

    let totalEarned = 0;
    let totalSpent = 0;
    let totalRefunds = 0;
    let ledgerSum = 0;

    for (const t of txns) {
      const amt = Number(t.amount || 0);
      ledgerSum += amt;
      if (t.type === "Teaching earnings") {
        totalEarned += amt;
      } else if (t.type === "Booking deduction") {
        totalSpent += Math.abs(amt);
      } else if (t.type === "Cancellation refund") {
        totalRefunds += amt;
      }
    }

    return {
      memberId,
      startingCredits: member ? member.startingCredits : 10,
      currentBalance: ledgerSum,
      totalEarned,
      totalSpent,
      totalRefunds,
      transactionCount: txns.length,
      isConsistent: member ? member.balance === ledgerSum : true
    };
  }

  function recordTransaction({ memberId, type, amount, bookingId = null, description }) {
    const Storage = getStorage();
    const state = Storage.getState();
    const member = Storage.getMemberById(memberId);

    if (!member) {
      return { ok: false, error: "Member not found for wallet transaction." };
    }
    if (!VALID_TYPES.includes(type)) {
      return { ok: false, error: `Invalid transaction type: ${type}` };
    }
    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount)) {
      return { ok: false, error: "Invalid transaction credit amount." };
    }

    const currentLedgerBalance = getLedgerBalance(memberId);
    const updatedBalance = currentLedgerBalance + numericAmount;

    if (updatedBalance < 0) {
      return { ok: false, error: "Wallet balance cannot become negative." };
    }

    const txnId = Storage.generateUniqueId(
      "TXN",
      "nextTransactionNumber",
      state.transactions
    );

    const entry = {
      id: txnId,
      memberId,
      type,
      description: String(description || type),
      bookingId: bookingId || null,
      amount: numericAmount,
      balanceAfter: updatedBalance,
      createdAt: Storage.getNow().toISOString()
    };

    state.transactions.push(entry);
    member.balance = updatedBalance;
    Storage.saveState(state);

    return { ok: true, transaction: entry, balance: updatedBalance };
  }

  function renderWalletView(container) {
    const Storage = getStorage();
    const Data = getData();
    const member = Storage.getCurrentMember();
    const summary = getWalletSummary(member.id);
    const txns = getMemberTransactions(member.id);

    const rowsHtml = txns.length
      ? txns
          .map((t) => {
            const isPositive = t.amount > 0;
            const isZero = t.amount === 0;
            const amountClass = isZero
              ? "text-muted"
              : isPositive
              ? "text-success fw-bold"
              : "text-danger fw-bold";
            const amountPrefix = t.amount > 0 ? "+" : "";
            const typeBadgeMap = {
              "Initial credit": "text-bg-primary-soft",
              "Booking deduction": "text-bg-danger-soft",
              "Cancellation refund": "text-bg-warning-soft",
              "Teaching earnings": "text-bg-success-soft"
            };
            const badgeCls = typeBadgeMap[t.type] || "text-bg-light";

            return `
              <tr>
                <td class="fw-semibold font-monospace">${Data.escapeHtml(t.id)}</td>
                <td class="text-muted small">${Data.escapeHtml(Data.formatDateTimeStamp(t.createdAt))}</td>
                <td><span class="badge rounded-pill ${badgeCls}">${Data.escapeHtml(t.type)}</span></td>
                <td>${Data.escapeHtml(t.description)}</td>
                <td class="font-monospace small">${
                  t.bookingId ? Data.escapeHtml(t.bookingId) : '<span class="text-muted">—</span>'
                }</td>
                <td class="text-end ${amountClass}">${amountPrefix}${t.amount}</td>
                <td class="text-end fw-bold">${t.balanceAfter}</td>
              </tr>
            `;
          })
          .join("")
      : `
        <tr>
          <td colspan="7" class="text-center py-4 text-muted">
            No transactions recorded yet.
          </td>
        </tr>
      `;

    container.innerHTML = `
      <div class="row g-4 mb-4">
        <div class="col-12 col-xl-5">
          <div class="wallet-hero-card h-100 d-flex flex-column justify-content-between">
            <div>
              <div class="d-flex justify-content-between align-items-start mb-3">
                <div>
                  <span class="badge rounded-pill bg-white bg-opacity-25 text-white mb-2">
                    <i class="bi bi-shield-check me-1"></i>Verified Time-Credit Ledger
                  </span>
                  <h2 class="h5 fw-bold mb-0">${Data.escapeHtml(member.fullName)}'s Wallet</h2>
                </div>
                <div class="stat-icon bg-white bg-opacity-25 text-white">
                  <i class="bi bi-wallet2"></i>
                </div>
              </div>
              <div class="display-4 fw-extrabold mb-1">${summary.currentBalance} <span class="fs-4 fw-semibold opacity-75">Credits</span></div>
              <p class="small opacity-75 mb-0">
                Ledger balance verified: ${summary.startingCredits} starting + ${summary.totalEarned} earned − ${summary.totalSpent} spent + ${summary.totalRefunds} refunded = <strong>${summary.currentBalance}</strong>
              </p>
            </div>
            <div class="d-flex flex-wrap gap-2 mt-4">
              <button type="button" class="btn btn-light btn-sm fw-semibold text-primary" data-nav-target="marketplace">
                <i class="bi bi-compass me-1"></i>Spend on a Skill
              </button>
              <button type="button" class="btn btn-outline-light btn-sm fw-semibold" data-nav-target="mentor">
                <i class="bi bi-mortarboard me-1"></i>Earn by Teaching
              </button>
            </div>
          </div>
        </div>

        <div class="col-12 col-xl-7">
          <div class="row g-3 h-100">
            <div class="col-12 col-sm-4">
              <div class="stat-card">
                <div class="stat-icon stat-icon-green mb-3"><i class="bi bi-arrow-down-left-circle-fill"></i></div>
                <div class="stat-label">Total Credits Earned</div>
                <div class="stat-value text-success">+${summary.totalEarned}</div>
                <div class="small text-muted mt-1">Released after completed sessions</div>
              </div>
            </div>
            <div class="col-12 col-sm-4">
              <div class="stat-card">
                <div class="stat-icon stat-icon-rose mb-3"><i class="bi bi-arrow-up-right-circle-fill"></i></div>
                <div class="stat-label">Total Credits Spent</div>
                <div class="stat-value text-danger">−${summary.totalSpent}</div>
                <div class="small text-muted mt-1">Deducted upon booking</div>
              </div>
            </div>
            <div class="col-12 col-sm-4">
              <div class="stat-card">
                <div class="stat-icon stat-icon-amber mb-3"><i class="bi bi-arrow-counterclockwise"></i></div>
                <div class="stat-label">Total Refunds Received</div>
                <div class="stat-value text-warning">+${summary.totalRefunds}</div>
                <div class="small text-muted mt-1">100% (&ge;2h) or 50% (&lt;2h)</div>
              </div>
            </div>
            <div class="col-12">
              <div class="ss-card p-3 bg-light-subtle d-flex flex-wrap align-items-center justify-content-between gap-2">
                <div class="small text-muted">
                  <i class="bi bi-info-circle-fill text-primary me-1"></i>
                  <strong>How Escrow Works:</strong> Credits are deducted immediately when you book a slot and transferred to the mentor only when the session is marked <strong>Completed</strong>.
                </div>
                <span class="badge rounded-pill text-bg-success-soft">
                  <i class="bi bi-check2-circle me-1"></i>${summary.isConsistent ? "Ledger In Sync" : "Check Ledger"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div class="ss-card p-3 p-md-4">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h3 class="h5 fw-bold mb-0">Transaction History Ledger</h3>
            <p class="text-muted small mb-0">Complete immutable record of every credit movement (${txns.length} entries)</p>
          </div>
        </div>

        <div class="table-responsive">
          <table class="table table-hover ss-table align-middle mb-0">
            <thead>
              <tr>
                <th>Transaction ID</th>
                <th>Date &amp; Time</th>
                <th>Type</th>
                <th>Description</th>
                <th>Booking ID</th>
                <th class="text-end">Amount</th>
                <th class="text-end">Updated Balance</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>
        </div>
      </div>
    `;
  }

  const exported = {
    VALID_TYPES,
    getMemberTransactions,
    getLedgerBalance,
    getWalletSummary,
    recordTransaction,
    renderWalletView
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  if (root) {
    root.SkillSwapWallet = exported;
  }
})(typeof window !== "undefined" ? window : globalThis);
