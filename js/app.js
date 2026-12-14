/* ==========================================================================
   SkillSwap – Main Application Controller, Dashboard & UI Interactions
   ========================================================================== */
(function () {
  "use strict";

  const VIEW_META = {
    dashboard: {
      title: "Dashboard",
      subtitle: "Your SkillSwap time-credit overview & learning activity"
    },
    marketplace: {
      title: "Skill Marketplace",
      subtitle: "Discover peer-taught skills, filter by level, and book time slots"
    },
    wallet: {
      title: "My Wallet",
      subtitle: "Track your time credits, earnings, deductions, and refunds"
    },
    sessions: {
      title: "My Sessions",
      subtitle: "Manage upcoming bookings, cancellations, and mentor ratings"
    },
    mentor: {
      title: "Mentor Desk",
      subtitle: "Publish new skill offers and complete scheduled peer sessions"
    }
  };

  let activeView = "dashboard";
  let pendingConfirmHandler = null;

  const Storage = window.SkillSwapStorage;
  const Data = window.SkillSwapData;
  const Wallet = window.SkillSwapWallet;
  const Booking = window.SkillSwapBooking;
  const Marketplace = window.SkillSwapMarketplace;
  const Sessions = window.SkillSwapSessions;
  const Mentor = window.SkillSwapMentor;

  function showToast(message, variant = "success") {
    const container = document.getElementById("toastContainer");
    if (!container) return;

    const iconMap = {
      success: "bi-check-circle-fill text-success",
      danger: "bi-exclamation-octagon-fill text-danger",
      warning: "bi-exclamation-triangle-fill text-warning",
      info: "bi-info-circle-fill text-primary"
    };
    const borderMap = {
      success: "border-success",
      danger: "border-danger",
      warning: "border-warning",
      info: "border-primary"
    };

    const toastEl = document.createElement("div");
    toastEl.className = `toast align-items-center bg-white border-start border-4 ${borderMap[variant] || "border-primary"} shadow-lg mb-2`;
    toastEl.setAttribute("role", "alert");
    toastEl.setAttribute("aria-live", "assertive");
    toastEl.setAttribute("aria-atomic", "true");

    toastEl.innerHTML = `
      <div class="d-flex">
        <div class="toast-body d-flex align-items-center gap-2 fw-medium">
          <i class="bi ${iconMap[variant] || iconMap.info} fs-5"></i>
          <span>${Data.escapeHtml(message)}</span>
        </div>
        <button type="button" class="btn-close me-2 m-auto" data-bs-dismiss="toast" aria-label="Close"></button>
      </div>
    `;

    container.appendChild(toastEl);
    if (window.bootstrap && window.bootstrap.Toast) {
      const toast = new window.bootstrap.Toast(toastEl, { delay: 4000 });
      toastEl.addEventListener("hidden.bs.toast", () => toastEl.remove());
      toast.show();
    } else {
      setTimeout(() => toastEl.remove(), 4000);
    }
  }

  function openConfirmModal({ title, bodyHtml, confirmLabel = "Confirm", confirmBtnClass = "btn-danger", onConfirm }) {
    const titleEl = document.getElementById("confirmActionTitle");
    const bodyEl = document.getElementById("confirmActionBody");
    const btnEl = document.getElementById("confirmActionBtn");
    const modalEl = document.getElementById("confirmActionModal");
    if (!modalEl) return;

    titleEl.textContent = title;
    bodyEl.innerHTML = bodyHtml;
    btnEl.textContent = confirmLabel;
    btnEl.className = `btn ${confirmBtnClass} px-4`;
    pendingConfirmHandler = onConfirm;

    const modal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
    modal.show();
  }

  function updateHeaderAndSidebar() {
    const state = Storage.getState();
    const member = Storage.getCurrentMember();
    const summary = Wallet.getWalletSummary(member.id);

    const rollEls = [
      document.getElementById("sidebarRollNumber"),
      document.getElementById("mobileRollNumber"),
      document.getElementById("topbarRollNumber")
    ];
    rollEls.forEach((el) => {
      if (el) el.textContent = state.rollNumber || Data.ROLL_NUMBER_DEFAULT;
    });

    const balEl = document.getElementById("headerCreditBalance");
    if (balEl) balEl.textContent = String(summary.currentBalance);

    const selector = document.getElementById("memberSelector");
    if (selector) {
      selector.innerHTML = state.members
        .map(
          (m) =>
            `<option value="${Data.escapeHtml(m.id)}" ${
              m.id === member.id ? "selected" : ""
            }>${Data.escapeHtml(m.name)} (${m.balance} cr)</option>`
        )
        .join("");
    }

    const avatarWrap = document.getElementById("headerMemberAvatarWrap");
    if (avatarWrap) {
      avatarWrap.innerHTML = `<span class="avatar-circle avatar-circle-xs" style="background:${member.avatarColor}">${Data.escapeHtml(member.initials)}</span>`;
    }

    const openOffersCount = state.offers.length;
    const myActiveSessions = state.bookings.filter(
      (b) => b.learnerId === member.id && b.status === "Booked"
    ).length;
    const myPendingMentor = state.bookings.filter(
      (b) => b.mentorId === member.id && b.status === "Booked"
    ).length;

    const badgePairs = [
      ["navMarketplaceCount", "mobileNavMarketplaceCount", openOffersCount],
      ["navSessionsCount", "mobileNavSessionsCount", myActiveSessions],
      ["navMentorCount", "mobileNavMentorCount", myPendingMentor]
    ];
    badgePairs.forEach(([deskId, mobId, val]) => {
      const dEl = document.getElementById(deskId);
      const mEl = document.getElementById(mobId);
      if (dEl) dEl.textContent = String(val);
      if (mEl) mEl.textContent = String(val);
    });

    const now = Storage.getNow();
    const offsetHrs = Math.round((Number(state.timeOffsetMs) || 0) / 3600000);
    const clockText = now.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
    const badgeText = offsetHrs === 0 ? "Live" : `+${offsetHrs}h`;

    ["demoClockDisplay", "mobileDemoClockDisplay"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = clockText;
    });
    ["clockOffsetBadge", "mobileClockOffsetBadge"].forEach((id) => {
      const el = document.getElementById(id);
      if (el) {
        el.textContent = badgeText;
        el.className = `badge rounded-pill ${
          offsetHrs === 0
            ? "text-bg-light border"
            : "text-bg-warning-soft border border-warning"
        }`;
      }
    });
  }

  function renderDashboardView(container) {
    const state = Storage.getState();
    const member = Storage.getCurrentMember();
    const summary = Wallet.getWalletSummary(member.id);

    const learnerBookings = Sessions.getLearnerBookings(member.id);
    const upcomingSessions = learnerBookings.filter((b) => b.status === "Booked");
    const completedLearnerSessions = learnerBookings.filter(
      (b) => b.status === "Completed"
    );
    const skillsTaughtCount = state.bookings.filter(
      (b) => b.mentorId === member.id && b.status === "Completed"
    ).length;

    const recentTxns = Wallet.getMemberTransactions(member.id).slice(0, 5);

    const popularOffers = state.offers
      .slice()
      .sort((a, b) => {
        const ra = Storage.getOfferRatingSummary(a);
        const rb = Storage.getOfferRatingSummary(b);
        if (rb.average !== ra.average) return rb.average - ra.average;
        return Storage.getOpenSlots(b).length - Storage.getOpenSlots(a).length;
      })
      .slice(0, 4);

    const popularHtml = popularOffers
      .map((offer) => {
        const mentor = Storage.getMemberById(offer.mentorId);
        const rating = Storage.getOfferRatingSummary(offer);
        const openCount = Storage.getOpenSlots(offer).length;
        return `
          <div class="col-12 col-sm-6">
            <div class="p-3 rounded-4 border bg-light-subtle h-100 d-flex flex-column justify-content-between gap-2">
              <div>
                <div class="d-flex justify-content-between align-items-start gap-2 mb-1">
                  <span class="badge rounded-pill text-bg-primary-soft">${Data.escapeHtml(offer.category)}</span>
                  <span class="skill-cost-badge">${offer.creditCost} cr</span>
                </div>
                <div class="fw-bold">${Data.escapeHtml(offer.title)}</div>
                <div class="text-muted small">by ${mentor ? Data.escapeHtml(mentor.name) : "Mentor"} • ${offer.duration} min</div>
              </div>
              <div class="d-flex justify-content-between align-items-center pt-2 border-top">
                <span class="small fw-semibold">
                  <i class="bi bi-star-fill text-warning me-1"></i>${rating.display}
                  <span class="text-muted fw-normal">(${openCount} open)</span>
                </span>
                <button type="button" class="btn btn-xs btn-outline-primary" data-action="view-offer" data-offer-id="${Data.escapeHtml(offer.id)}">
                  View
                </button>
              </div>
            </div>
          </div>
        `;
      })
      .join("");

    const upcomingHtml = upcomingSessions.length
      ? upcomingSessions
          .slice(0, 4)
          .map((b) => {
            const mentor = Storage.getMemberById(b.mentorId);
            return `
              <div class="d-flex align-items-center justify-content-between gap-2 rounded-3 border bg-light-subtle mb-2 p-2">
                <div class="d-flex align-items-center gap-2 min-w-0">
                  <span class="avatar-circle avatar-circle-sm" style="background:${mentor ? mentor.avatarColor : "#4f46e5"}">${mentor ? Data.escapeHtml(mentor.initials) : "?"}</span>
                  <div class="min-w-0">
                    <div class="fw-semibold small text-truncate">${Data.escapeHtml(b.skillTitle)}</div>
                    <div class="text-muted" style="font-size:0.75rem;">
                      ${Data.escapeHtml(Data.formatDisplayDate(b.date))} at ${Data.escapeHtml(Data.formatDisplayTime(b.time))} • with ${mentor ? Data.escapeHtml(mentor.name) : "Mentor"}
                    </div>
                  </div>
                </div>
                <span class="badge rounded-pill text-bg-primary-soft flex-shrink-0">${Data.escapeHtml(b.id)}</span>
              </div>
            `;
          })
          .join("")
      : `
        <div class="empty-state-box py-4">
          <div class="empty-state-icon"><i class="bi bi-calendar-plus"></i></div>
          <p class="fw-semibold mb-1">No upcoming sessions yet</p>
          <p class="text-muted small mb-2">Browse peer skills and spend your time credits to book a slot.</p>
          <button type="button" class="btn btn-sm btn-primary-gradient" data-nav-target="marketplace">Explore Marketplace</button>
        </div>
      `;

    const recentTxnHtml = recentTxns.length
      ? recentTxns
          .map((t) => {
            const pos = t.amount > 0;
            return `
              <div class="d-flex justify-content-between align-items-center py-2 border-bottom">
                <div class="min-w-0 pe-2">
                  <div class="fw-semibold small text-truncate">${Data.escapeHtml(t.description)}</div>
                  <div class="text-muted" style="font-size:0.73rem;">${Data.escapeHtml(t.type)} • ${Data.escapeHtml(Data.formatDateTimeStamp(t.createdAt))}</div>
                </div>
                <div class="text-end flex-shrink-0">
                  <div class="fw-bold small ${pos ? "text-success" : t.amount < 0 ? "text-danger" : "text-muted"}">
                    ${pos ? "+" : ""}${t.amount} cr
                  </div>
                  <div class="text-muted" style="font-size:0.7rem;">Bal: ${t.balanceAfter}</div>
                </div>
              </div>
            `;
          })
          .join("")
      : '<p class="text-muted small mb-0">No recent transactions.</p>';

    container.innerHTML = `
      <section class="dashboard-hero mb-4">
        <div class="row g-3 align-items-center position-relative" style="z-index: 1;">
          <div class="col-12 col-lg-8">
            <div class="d-flex flex-wrap align-items-center gap-2 mb-2">
              <span class="hero-pill"><i class="bi bi-mortarboard-fill"></i>SkillSwap – Peer Skill Exchange</span>
              <span class="hero-pill">
                <i class="bi bi-person-badge-fill"></i>
                Enrollment Number: <strong id="heroRollNumber">${Data.escapeHtml(state.rollNumber)}</strong>
              </span>
            </div>
            <h2 class="h3 fw-bold mb-1">Welcome back, ${Data.escapeHtml(member.fullName)}!</h2>
            <p class="mb-0 opacity-90 small">
              Learn new skills from fellow students and earn time credits by sharing what you know best.
              <span class="d-none d-sm-inline">Teaching skills: ${Data.escapeHtml(member.skillsToTeach.join(", "))}.</span>
            </p>
          </div>
          <div class="col-12 col-lg-4 d-flex justify-content-lg-end">
            <div class="hero-wallet-glass">
              <div class="small text-uppercase opacity-75 fw-semibold">Current Credit Balance</div>
              <div class="display-6 fw-extrabold my-1">${summary.currentBalance} <span class="fs-6 fw-semibold opacity-75">Credits</span></div>
              <button type="button" class="btn btn-light btn-sm fw-semibold text-primary mt-1" data-nav-target="wallet">
                Open Wallet <i class="bi bi-arrow-right ms-1"></i>
              </button>
            </div>
          </div>
        </div>
      </section>

      <section class="row g-3 mb-4">
        <div class="col-6 col-md-4 col-xl-2">
          <div class="stat-card">
            <div class="stat-icon stat-icon-indigo mb-2"><i class="bi bi-lightning-charge-fill"></i></div>
            <div class="stat-label">Credit Balance</div>
            <div class="stat-value">${summary.currentBalance}</div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="stat-card">
            <div class="stat-icon stat-icon-blue mb-2"><i class="bi bi-grid-fill"></i></div>
            <div class="stat-label">Skills Available</div>
            <div class="stat-value">${state.offers.length}</div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="stat-card">
            <div class="stat-icon stat-icon-purple mb-2"><i class="bi bi-calendar-event-fill"></i></div>
            <div class="stat-label">Upcoming Sessions</div>
            <div class="stat-value">${upcomingSessions.length}</div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="stat-card">
            <div class="stat-icon stat-icon-green mb-2"><i class="bi bi-patch-check-fill"></i></div>
            <div class="stat-label">Completed</div>
            <div class="stat-value">${completedLearnerSessions.length}</div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="stat-card">
            <div class="stat-icon stat-icon-amber mb-2"><i class="bi bi-easel2-fill"></i></div>
            <div class="stat-label">Skills Taught</div>
            <div class="stat-value">${skillsTaughtCount}</div>
          </div>
        </div>
        <div class="col-6 col-md-4 col-xl-2">
          <div class="stat-card">
            <div class="stat-icon stat-icon-green mb-2"><i class="bi bi-coin"></i></div>
            <div class="stat-label">Credits Earned</div>
            <div class="stat-value">+${summary.totalEarned}</div>
          </div>
        </div>
      </section>

      <section class="row g-3 mb-4">
        <div class="col-12 col-sm-6 col-xl-3">
          <button type="button" class="quick-action-btn" data-nav-target="marketplace">
            <div class="stat-icon stat-icon-blue"><i class="bi bi-compass-fill"></i></div>
            <div>
              <div class="fw-bold">Explore Skills</div>
              <div class="text-muted small">Browse ${state.offers.length} student offers</div>
            </div>
          </button>
        </div>
        <div class="col-12 col-sm-6 col-xl-3">
          <button type="button" class="quick-action-btn" data-nav-target="marketplace">
            <div class="stat-icon stat-icon-purple"><i class="bi bi-calendar2-plus-fill"></i></div>
            <div>
              <div class="fw-bold">Book a Session</div>
              <div class="text-muted small">Pick a slot over next 7 days</div>
            </div>
          </button>
        </div>
        <div class="col-12 col-sm-6 col-xl-3">
          <button type="button" class="quick-action-btn" data-nav-target="wallet">
            <div class="stat-icon stat-icon-indigo"><i class="bi bi-wallet2"></i></div>
            <div>
              <div class="fw-bold">View Wallet</div>
              <div class="text-muted small">${summary.transactionCount} ledger entries</div>
            </div>
          </button>
        </div>
        <div class="col-12 col-sm-6 col-xl-3">
          <button type="button" class="quick-action-btn" data-nav-target="mentor">
            <div class="stat-icon stat-icon-green"><i class="bi bi-mortarboard-fill"></i></div>
            <div>
              <div class="fw-bold">Become a Mentor</div>
              <div class="text-muted small">Teach &amp; earn time credits</div>
            </div>
          </button>
        </div>
      </section>

      <section class="row g-4">
        <div class="col-12 col-xl-5">
          <div class="ss-card p-3 p-md-4 h-100">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h3 class="h5 fw-bold mb-0">Popular Skills</h3>
              <button type="button" class="btn btn-sm btn-link text-decoration-none p-0 fw-semibold" data-nav-target="marketplace">See All</button>
            </div>
            <div class="row g-3">
              ${popularHtml}
            </div>
          </div>
        </div>

        <div class="col-12 col-md-6 col-xl-4">
          <div class="ss-card p-3 p-md-4 h-100">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h3 class="h5 fw-bold mb-0">Upcoming Sessions</h3>
              <button type="button" class="btn btn-sm btn-link text-decoration-none p-0 fw-semibold" data-nav-target="sessions">Manage</button>
            </div>
            ${upcomingHtml}
          </div>
        </div>

        <div class="col-12 col-md-6 col-xl-3">
          <div class="ss-card p-3 p-md-4 h-100">
            <div class="d-flex justify-content-between align-items-center mb-3">
              <h3 class="h5 fw-bold mb-0">Recent Transactions</h3>
              <button type="button" class="btn btn-sm btn-link text-decoration-none p-0 fw-semibold" data-nav-target="wallet">Ledger</button>
            </div>
            ${recentTxnHtml}
          </div>
        </div>
      </section>
    `;
  }

  function renderActiveView() {
    const meta = VIEW_META[activeView] || VIEW_META.dashboard;
    document.getElementById("pageTitle").textContent = meta.title;
    document.getElementById("pageSubtitle").textContent = meta.subtitle;

    document.querySelectorAll(".nav-pill-btn[data-view]").forEach((btn) => {
      btn.classList.toggle("active", btn.getAttribute("data-view") === activeView);
    });

    const viewIds = ["dashboard", "marketplace", "wallet", "sessions", "mentor"];
    viewIds.forEach((v) => {
      const el = document.getElementById(`view-${v}`);
      if (el) el.classList.toggle("d-none", v !== activeView);
    });

    const activeContainer = document.getElementById(`view-${activeView}`);
    if (!activeContainer) return;

    if (activeView === "dashboard") {
      renderDashboardView(activeContainer);
    } else if (activeView === "marketplace") {
      Marketplace.renderMarketplaceView(activeContainer);
    } else if (activeView === "wallet") {
      Wallet.renderWalletView(activeContainer);
    } else if (activeView === "sessions") {
      Sessions.renderSessionsView(activeContainer);
    } else if (activeView === "mentor") {
      Mentor.renderMentorView(activeContainer, {
        onToast: showToast,
        onStateChanged: refreshAll
      });
    }
  }

  function refreshAll() {
    updateHeaderAndSidebar();
    renderActiveView();
  }

  function navigateTo(viewName) {
    if (!VIEW_META[viewName]) return;
    activeView = viewName;
    refreshAll();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function openSkillModal(offerId) {
    const built = Marketplace.buildSkillDetailsModalContent(offerId);
    if (!built) {
      showToast("Skill offer not found.", "danger");
      return;
    }
    const modalEl = document.getElementById("skillDetailsModal");
    document.getElementById("modalSkillCategory").textContent = built.offer.category;
    document.getElementById("skillDetailsModalLabel").textContent = built.offer.title;
    document.getElementById("skillDetailsModalBody").innerHTML = built.html;

    const modal = window.bootstrap.Modal.getOrCreateInstance(modalEl);
    modal.show();
  }

  function openProfileModal() {
    const member = Storage.getCurrentMember();
    const state = Storage.getState();
    const summary = Wallet.getWalletSummary(member.id);

    const mentorOffers = state.offers.filter((o) => o.mentorId === member.id);
    const allMentorRatings = mentorOffers.flatMap((o) => o.ratings || []);
    const avgMentorRating = allMentorRatings.length
      ? (
          allMentorRatings.reduce((acc, r) => acc + Number(r.stars || 0), 0) /
          allMentorRatings.length
        ).toFixed(1)
      : "No ratings yet";

    const completedTaught = state.bookings.filter(
      (b) => b.mentorId === member.id && b.status === "Completed"
    ).length;
    const completedLearned = state.bookings.filter(
      (b) => b.learnerId === member.id && b.status === "Completed"
    ).length;

    const bodyEl = document.getElementById("profileModalBody");
    bodyEl.innerHTML = `
      <div class="d-flex flex-wrap align-items-center gap-3 p-3 rounded-4 bg-light border mb-3">
        <span class="avatar-circle avatar-circle-lg" style="background:${member.avatarColor}">${Data.escapeHtml(member.initials)}</span>
        <div>
          <h5 class="fw-bold mb-0">${Data.escapeHtml(member.fullName)}</h5>
          <div class="text-muted small">${Data.escapeHtml(member.department)} • ${Data.escapeHtml(member.year)} • ID: <span class="font-monospace">${Data.escapeHtml(member.id)}</span></div>
        </div>
      </div>

      <p class="text-secondary mb-3">${Data.escapeHtml(member.bio)}</p>

      <div class="mb-3">
        <div class="small fw-bold text-uppercase text-muted mb-2">Skills They Can Teach</div>
        <div class="d-flex flex-wrap gap-2">
          ${member.skillsToTeach
            .map(
              (s) =>
                `<span class="badge rounded-pill text-bg-primary-soft px-3 py-2">${Data.escapeHtml(s)}</span>`
            )
            .join("")}
        </div>
      </div>

      <div class="row g-2">
        <div class="col-6 col-sm-3">
          <div class="rounded-3 border text-center p-2">
            <div class="small text-muted">Credits</div>
            <div class="fw-bold fs-5 text-primary">${summary.currentBalance}</div>
          </div>
        </div>
        <div class="col-6 col-sm-3">
          <div class="rounded-3 border text-center p-2">
            <div class="small text-muted">Mentor Rating</div>
            <div class="fw-bold fs-5 text-warning">${Data.escapeHtml(avgMentorRating)}</div>
          </div>
        </div>
        <div class="col-6 col-sm-3">
          <div class="rounded-3 border text-center p-2">
            <div class="small text-muted">Taught</div>
            <div class="fw-bold fs-5 text-success">${completedTaught}</div>
          </div>
        </div>
        <div class="col-6 col-sm-3">
          <div class="rounded-3 border text-center p-2">
            <div class="small text-muted">Learned</div>
            <div class="fw-bold fs-5">${completedLearned}</div>
          </div>
        </div>
      </div>
    `;

    const modal = window.bootstrap.Modal.getOrCreateInstance(
      document.getElementById("profileModal")
    );
    modal.show();
  }

  function openRatingModal(bookingId) {
    const state = Storage.getState();
    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) return;

    const mentor = Storage.getMemberById(booking.mentorId);
    document.getElementById("ratingBookingId").value = booking.id;
    document.getElementById("ratingSessionSummary").textContent = `${
      booking.skillTitle
    } with ${mentor ? mentor.fullName : "Mentor"} (${booking.id})`;
    document.getElementById("ratingComment").value = "";
    setStarPickerValue(5);

    const modal = window.bootstrap.Modal.getOrCreateInstance(
      document.getElementById("ratingModal")
    );
    modal.show();
  }

  function setStarPickerValue(stars) {
    const labels = {
      1: "1 / 5 — Needs improvement",
      2: "2 / 5 — Fair",
      3: "3 / 5 — Good",
      4: "4 / 5 — Very Good",
      5: "5 / 5 — Excellent"
    };
    document.getElementById("ratingStarsValue").value = String(stars);
    document.getElementById("starRatingLabel").textContent =
      labels[stars] || `${stars} / 5`;

    document.querySelectorAll("#starPicker .star-btn").forEach((btn) => {
      const val = Number(btn.getAttribute("data-stars"));
      btn.classList.toggle("active", val <= stars);
    });
  }

  function bindGlobalEvents() {
    document.addEventListener("click", (e) => {
      const navBtn = e.target.closest("[data-view]");
      if (navBtn) {
        navigateTo(navBtn.getAttribute("data-view"));
        return;
      }

      const navTarget = e.target.closest("[data-nav-target]");
      if (navTarget) {
        navigateTo(navTarget.getAttribute("data-nav-target"));
        return;
      }

      const viewOfferBtn = e.target.closest('[data-action="view-offer"]');
      if (viewOfferBtn) {
        openSkillModal(viewOfferBtn.getAttribute("data-offer-id"));
        return;
      }

      const bookOfferBtn = e.target.closest('[data-action="book-offer"]');
      if (bookOfferBtn) {
        const offerId = bookOfferBtn.getAttribute("data-offer-id");
        const offer = Storage.getOfferById(offerId);
        const current = Storage.getCurrentMember();
        if (offer && offer.mentorId === current.id) {
          showToast("You cannot book your own skill.", "danger");
          return;
        }
        openSkillModal(offerId);
        return;
      }

      const slotBtn = e.target.closest('[data-action="select-slot"]');
      if (slotBtn) {
        const slotId = slotBtn.getAttribute("data-slot-id");
        const hiddenSlot = document.getElementById("modalSelectedSlotId");
        if (hiddenSlot) hiddenSlot.value = slotId;

        document
          .querySelectorAll("#modalSlotList .slot-option-card")
          .forEach((c) => c.classList.remove("selected"));
        slotBtn.classList.add("selected");

        const alertEl = document.getElementById("modalBookingAlert");
        if (alertEl) alertEl.classList.add("d-none");
        return;
      }

      const confirmBookBtn = e.target.closest("#confirmBookingBtn");
      if (confirmBookBtn) {
        const offerId = document.getElementById("modalSelectedOfferId")?.value;
        const slotId = document.getElementById("modalSelectedSlotId")?.value;
        const res = Booking.createBooking({
          offerId,
          slotId,
          learnerId: Storage.getCurrentMember().id
        });
        if (!res.ok) {
          const alertEl = document.getElementById("modalBookingAlert");
          if (alertEl) {
            alertEl.textContent = res.error;
            alertEl.classList.remove("d-none");
          }
          showToast(res.error, "danger");
          return;
        }
        const modalEl = document.getElementById("skillDetailsModal");
        window.bootstrap.Modal.getOrCreateInstance(modalEl).hide();
        showToast(res.message, "success");
        refreshAll();
        return;
      }

      const cancelBtn = e.target.closest('[data-action="cancel-session"]');
      if (cancelBtn) {
        const bookingId = cancelBtn.getAttribute("data-booking-id");
        const booking = Storage.getState().bookings.find(
          (b) => b.id === bookingId
        );
        if (!booking) return;

        const preview = Sessions.getCancellationPreview(booking);
        openConfirmModal({
          title: "Cancel Booked Session?",
          bodyHtml: `
            <p class="mb-2">Are you sure you want to cancel <strong>${Data.escapeHtml(
              booking.skillTitle
            )}</strong> (${Data.escapeHtml(booking.id)})?</p>
            <div class="p-3 rounded-3 bg-light border small">
              <div><strong>Refund Policy:</strong> ${Data.escapeHtml(
                preview.policyLabel
              )}</div>
              <div class="mt-1"><strong>Credits to be refunded:</strong> <span class="text-success fw-bold">${
                preview.refundAmount
              } credits</span></div>
            </div>
          `,
          confirmLabel: "Cancel Session",
          confirmBtnClass: "btn-danger",
          onConfirm: () => {
            const res = Sessions.cancelSession(
              bookingId,
              Storage.getCurrentMember().id
            );
            if (!res.ok) {
              showToast(res.error, "danger");
            } else {
              showToast(res.message, "success");
            }
            refreshAll();
          }
        });
        return;
      }

      const rateBtn = e.target.closest('[data-action="open-rate-modal"]');
      if (rateBtn) {
        openRatingModal(rateBtn.getAttribute("data-booking-id"));
        return;
      }

      const starBtn = e.target.closest("#starPicker .star-btn");
      if (starBtn) {
        setStarPickerValue(Number(starBtn.getAttribute("data-stars")));
        return;
      }

      const completeBtn = e.target.closest('[data-action="complete-session"]');
      if (completeBtn) {
        const bookingId = completeBtn.getAttribute("data-booking-id");
        const res = Mentor.completeSession(
          bookingId,
          Storage.getCurrentMember().id
        );
        if (!res.ok) {
          showToast(res.error, "danger");
        } else {
          showToast(
            `${res.message} +${res.earned} credits added to your wallet.`,
            "success"
          );
          refreshAll();
        }
        return;
      }

      const editRollBtn = e.target.closest('[data-action="edit-roll-number"]');
      if (editRollBtn) {
        const input = document.getElementById("rollNumberInput");
        if (input) input.value = Storage.getState().rollNumber || "";
        window.bootstrap.Modal.getOrCreateInstance(
          document.getElementById("rollNumberModal")
        ).show();
        return;
      }

      const advClockBtn = e.target.closest('[data-action="advance-clock"]');
      if (advClockBtn) {
        const hrs = Number(advClockBtn.getAttribute("data-hours")) || 1;
        Storage.advanceTimeHours(hrs);
        showToast(`Demo clock advanced by +${hrs} hour(s).`, "info");
        refreshAll();
        return;
      }

      const resetClockBtn = e.target.closest('[data-action="reset-clock"]');
      if (resetClockBtn) {
        Storage.resetTimeOffset();
        showToast("Demo clock reset to live time.", "info");
        refreshAll();
      }
    });

    document.addEventListener("change", (e) => {
      if (e.target && e.target.id === "modalSlotDateFilter") {
        const val = e.target.value;
        document
          .querySelectorAll("#modalSlotList [data-slot-date-group]")
          .forEach((col) => {
            const colDate = col.getAttribute("data-slot-date-group");
            col.classList.toggle("d-none", val !== "all" && colDate !== val);
          });
      }
    });

    const memberSelector = document.getElementById("memberSelector");
    if (memberSelector) {
      memberSelector.addEventListener("change", (e) => {
        const res = Storage.setCurrentMember(e.target.value);
        if (res.ok) {
          Mentor.resetStagedSlots();
          showToast(`Switched active member to ${res.member.fullName}.`, "info");
          refreshAll();
        }
      });
    }

    const walletBadge = document.getElementById("headerWalletBadge");
    if (walletBadge) {
      walletBadge.addEventListener("click", () => navigateTo("wallet"));
    }

    const profileBtn = document.getElementById("openProfileBtn");
    if (profileBtn) {
      profileBtn.addEventListener("click", openProfileModal);
    }

    const confirmBtn = document.getElementById("confirmActionBtn");
    if (confirmBtn) {
      confirmBtn.addEventListener("click", () => {
        const modalEl = document.getElementById("confirmActionModal");
        window.bootstrap.Modal.getOrCreateInstance(modalEl).hide();
        if (typeof pendingConfirmHandler === "function") {
          const fn = pendingConfirmHandler;
          pendingConfirmHandler = null;
          fn();
        }
      });
    }

    const ratingForm = document.getElementById("ratingForm");
    if (ratingForm) {
      ratingForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const bookingId = document.getElementById("ratingBookingId").value;
        const stars = Number(document.getElementById("ratingStarsValue").value);
        const comment = document.getElementById("ratingComment").value;

        const res = Sessions.rateSession({
          bookingId,
          learnerId: Storage.getCurrentMember().id,
          stars,
          comment
        });
        if (!res.ok) {
          showToast(res.error, "danger");
          return;
        }
        window.bootstrap.Modal.getOrCreateInstance(
          document.getElementById("ratingModal")
        ).hide();
        showToast(res.message, "success");
        refreshAll();
      });
    }

    const rollForm = document.getElementById("rollNumberForm");
    if (rollForm) {
      rollForm.addEventListener("submit", (e) => {
        e.preventDefault();
        const val = document.getElementById("rollNumberInput").value;
        const res = Storage.setRollNumber(val);
        if (!res.ok) {
          showToast(res.error, "danger");
          return;
        }
        window.bootstrap.Modal.getOrCreateInstance(
          document.getElementById("rollNumberModal")
        ).hide();
        showToast("Enrollment number updated!", "success");
        refreshAll();
      });
    }

    ["resetDemoBtnDesktop", "resetDemoBtnMobile"].forEach((btnId) => {
      const btn = document.getElementById(btnId);
      if (btn) {
        btn.addEventListener("click", () => {
          openConfirmModal({
            title: "Reset Demo Data?",
            bodyHtml:
              "<p class='mb-0'>This will restore all original demo members, 10-credit starting balances, skill offers, and baseline transactions. Any custom bookings or offers you created will be cleared.</p>",
            confirmLabel: "Reset Everything",
            confirmBtnClass: "btn-danger",
            onConfirm: () => {
              Storage.resetDemoData();
              Marketplace.resetFilters();
              Mentor.resetStagedSlots();
              showToast("Demo data restored to initial state.", "info");
              refreshAll();
            }
          });
        });
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    Storage.loadState();
    bindGlobalEvents();
    refreshAll();
  });
})();
