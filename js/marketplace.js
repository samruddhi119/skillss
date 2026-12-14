/* ==========================================================================
   SkillSwap – Skill Marketplace (Search, Filter, Sort & Details/Booking Modal)
   ========================================================================== */
(function (root) {
  "use strict";

  const filterState = {
    query: "",
    category: "all",
    difficulty: "all",
    sortBy: "default"
  };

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

  function getFilteredOffers(customFilters) {
    const Storage = getStorage();
    const state = Storage.getState();
    const filters = customFilters || filterState;
    const q = String(filters.query || "").trim().toLowerCase();

    let list = state.offers.filter((offer) => {
      const mentor = Storage.getMemberById(offer.mentorId);
      const mentorName = mentor ? mentor.name.toLowerCase() : "";
      const mentorFullName = mentor ? mentor.fullName.toLowerCase() : "";
      const titleMatch = offer.title.toLowerCase().includes(q);
      const mentorMatch =
        mentorName.includes(q) || mentorFullName.includes(q);

      if (q && !titleMatch && !mentorMatch) {
        return false;
      }
      if (
        filters.category &&
        filters.category !== "all" &&
        offer.category !== filters.category
      ) {
        return false;
      }
      if (
        filters.difficulty &&
        filters.difficulty !== "all" &&
        offer.difficulty !== filters.difficulty
      ) {
        return false;
      }
      return true;
    });

    if (filters.sortBy === "cost_asc") {
      list = list.slice().sort((a, b) => a.creditCost - b.creditCost);
    } else if (filters.sortBy === "cost_desc") {
      list = list.slice().sort((a, b) => b.creditCost - a.creditCost);
    } else if (filters.sortBy === "rating_desc") {
      list = list.slice().sort((a, b) => {
        const ra = Storage.getOfferRatingSummary(a);
        const rb = Storage.getOfferRatingSummary(b);
        if (rb.average !== ra.average) return rb.average - ra.average;
        return rb.count - ra.count;
      });
    }

    return list;
  }

  function getDifficultyBadgeClass(level) {
    if (level === "Beginner") return "text-bg-success-soft";
    if (level === "Intermediate") return "text-bg-warning-soft";
    return "text-bg-purple-soft";
  }

  function renderMarketplaceCardsHtml(offers) {
    const Storage = getStorage();
    const Data = getData();
    const currentMember = Storage.getCurrentMember();

    if (!offers.length) {
      return `
        <div class="col-12">
          <div class="empty-state-box">
            <div class="empty-state-icon"><i class="bi bi-search"></i></div>
            <h4 class="h6 fw-bold mb-1">No matching skills found</h4>
            <p class="text-muted small mb-3">Try clearing your search keyword or adjusting category and difficulty filters.</p>
            <button type="button" class="btn btn-sm btn-outline-primary" id="clearMarketplaceFiltersBtn">
              Reset Filters
            </button>
          </div>
        </div>
      `;
    }

    return offers
      .map((offer) => {
        const mentor = Storage.getMemberById(offer.mentorId);
        const openSlots = Storage.getOpenSlots(offer);
        const isFullyBooked = openSlots.length === 0;
        const isOwnOffer = offer.mentorId === currentMember.id;
        const rating = Storage.getOfferRatingSummary(offer);

        return `
          <div class="col-12 col-md-6 col-xl-4">
            <article class="ss-card ss-card-hover skill-card">
              <div class="d-flex justify-content-between align-items-start gap-2 mb-2">
                <div class="d-flex flex-wrap gap-1">
                  <span class="badge rounded-pill text-bg-primary-soft">${Data.escapeHtml(offer.category)}</span>
                  <span class="badge rounded-pill ${getDifficultyBadgeClass(offer.difficulty)}">${Data.escapeHtml(offer.difficulty)}</span>
                  ${
                    isOwnOffer
                      ? '<span class="badge rounded-pill text-bg-light border text-dark">Your Offer</span>'
                      : ""
                  }
                </div>
                <span class="skill-cost-badge flex-shrink-0">
                  <i class="bi bi-lightning-charge-fill"></i>
                  ${offer.creditCost} ${offer.creditCost === 1 ? "Credit" : "Credits"}
                </span>
              </div>

              <h3 class="h5 fw-bold mb-1">${Data.escapeHtml(offer.title)}</h3>
              <p class="text-muted small mb-3 flex-grow-1">${Data.escapeHtml(offer.description)}</p>

              <div class="d-flex align-items-center justify-content-between py-2 px-2 rounded-3 bg-light mb-3">
                <div class="d-flex align-items-center gap-2 min-w-0">
                  <span class="avatar-circle avatar-circle-sm" style="background:${mentor ? mentor.avatarColor : "#4f46e5"}">
                    ${mentor ? Data.escapeHtml(mentor.initials) : "?"}
                  </span>
                  <div class="min-w-0">
                    <div class="fw-semibold small text-truncate">${mentor ? Data.escapeHtml(mentor.fullName) : "Mentor"}</div>
                    <div class="text-muted" style="font-size: 0.72rem;">${offer.duration} min session</div>
                  </div>
                </div>
                <div class="text-end flex-shrink-0">
                  <div class="small fw-bold text-dark">
                    <i class="bi bi-star-fill text-warning me-1"></i>${rating.display}
                  </div>
                  <div class="text-muted" style="font-size: 0.7rem;">
                    ${rating.count} ${rating.count === 1 ? "rating" : "ratings"}
                  </div>
                </div>
              </div>

              <div class="d-flex align-items-center justify-content-between gap-2 pt-1">
                <div>
                  ${
                    isFullyBooked
                      ? '<span class="badge rounded-pill text-bg-danger-soft"><i class="bi bi-lock-fill me-1"></i>Fully Booked</span>'
                      : `<span class="badge rounded-pill text-bg-success-soft"><i class="bi bi-calendar-check me-1"></i>${openSlots.length} open ${openSlots.length === 1 ? "slot" : "slots"}</span>`
                  }
                </div>
                <div class="d-flex gap-2">
                  <button type="button" class="btn btn-sm btn-light border fw-semibold" data-action="view-offer" data-offer-id="${Data.escapeHtml(offer.id)}">
                    Details
                  </button>
                  <button
                    type="button"
                    class="btn btn-sm ${isFullyBooked ? "btn-secondary" : "btn-primary-gradient"}"
                    data-action="book-offer"
                    data-offer-id="${Data.escapeHtml(offer.id)}"
                    ${isFullyBooked ? "disabled" : ""}
                  >
                    ${isFullyBooked ? "Fully Booked" : "Book Now"}
                  </button>
                </div>
              </div>
            </article>
          </div>
        `;
      })
      .join("");
  }

  function renderMarketplaceView(container) {
    const Data = getData();
    const Storage = getStorage();
    const state = Storage.getState();

    const categorySet = new Set(Data.CATEGORIES);
    state.offers.forEach((o) => categorySet.add(o.category));
    const categories = Array.from(categorySet);

    const filtered = getFilteredOffers();

    container.innerHTML = `
      <div class="ss-card p-3 p-md-4 mb-4">
        <div class="row g-3 align-items-end">
          <div class="col-12 col-md-4">
            <label for="marketplaceSearchInput" class="form-label small fw-semibold text-muted">Search Skills or Mentors</label>
            <div class="input-group">
              <span class="input-group-text bg-white"><i class="bi bi-search text-muted"></i></span>
              <input
                type="search"
                class="form-control"
                id="marketplaceSearchInput"
                placeholder="e.g. Python, Figma, Rahul..."
                value="${Data.escapeHtml(filterState.query)}"
              />
            </div>
          </div>

          <div class="col-6 col-md-3">
            <label for="marketplaceCategoryFilter" class="form-label small fw-semibold text-muted">Category</label>
            <select class="form-select" id="marketplaceCategoryFilter">
              <option value="all" ${filterState.category === "all" ? "selected" : ""}>All Categories</option>
              ${categories
                .map(
                  (c) =>
                    `<option value="${Data.escapeHtml(c)}" ${
                      filterState.category === c ? "selected" : ""
                    }>${Data.escapeHtml(c)}</option>`
                )
                .join("")}
            </select>
          </div>

          <div class="col-6 col-md-2">
            <label for="marketplaceDifficultyFilter" class="form-label small fw-semibold text-muted">Difficulty</label>
            <select class="form-select" id="marketplaceDifficultyFilter">
              <option value="all" ${filterState.difficulty === "all" ? "selected" : ""}>All Levels</option>
              ${Data.DIFFICULTIES.map(
                (d) =>
                  `<option value="${Data.escapeHtml(d)}" ${
                    filterState.difficulty === d ? "selected" : ""
                  }>${Data.escapeHtml(d)}</option>`
              ).join("")}
            </select>
          </div>

          <div class="col-12 col-md-3">
            <label for="marketplaceSortSelect" class="form-label small fw-semibold text-muted">Sort By</label>
            <select class="form-select" id="marketplaceSortSelect">
              <option value="default" ${filterState.sortBy === "default" ? "selected" : ""}>Recommended</option>
              <option value="cost_asc" ${filterState.sortBy === "cost_asc" ? "selected" : ""}>Lowest Credit Cost</option>
              <option value="cost_desc" ${filterState.sortBy === "cost_desc" ? "selected" : ""}>Highest Credit Cost</option>
              <option value="rating_desc" ${filterState.sortBy === "rating_desc" ? "selected" : ""}>Highest Rating</option>
            </select>
          </div>
        </div>

        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mt-3 pt-3 border-top">
          <div class="small text-muted" id="marketplaceResultCount">
            Showing <strong>${filtered.length}</strong> of ${state.offers.length} peer skill offers
          </div>
          <button type="button" class="btn btn-sm btn-link text-decoration-none p-0 fw-semibold" id="resetMarketplaceControlsBtn">
            <i class="bi bi-arrow-counterclockwise me-1"></i>Reset Search &amp; Filters
          </button>
        </div>
      </div>

      <div class="row g-4" id="marketplaceGrid">
        ${renderMarketplaceCardsHtml(filtered)}
      </div>
    `;

    bindMarketplaceControls(container);
  }

  function updateGridOnly(container) {
    const Storage = getStorage();
    const filtered = getFilteredOffers();
    const grid = container.querySelector("#marketplaceGrid");
    const countEl = container.querySelector("#marketplaceResultCount");
    if (grid) {
      grid.innerHTML = renderMarketplaceCardsHtml(filtered);
    }
    if (countEl) {
      countEl.innerHTML = `Showing <strong>${filtered.length}</strong> of ${Storage.getState().offers.length} peer skill offers`;
    }
  }

  function bindMarketplaceControls(container) {
    const searchInput = container.querySelector("#marketplaceSearchInput");
    const catSelect = container.querySelector("#marketplaceCategoryFilter");
    const diffSelect = container.querySelector("#marketplaceDifficultyFilter");
    const sortSelect = container.querySelector("#marketplaceSortSelect");
    const resetBtn = container.querySelector("#resetMarketplaceControlsBtn");

    if (searchInput) {
      searchInput.addEventListener("input", (e) => {
        filterState.query = e.target.value;
        updateGridOnly(container);
      });
    }
    if (catSelect) {
      catSelect.addEventListener("change", (e) => {
        filterState.category = e.target.value;
        updateGridOnly(container);
      });
    }
    if (diffSelect) {
      diffSelect.addEventListener("change", (e) => {
        filterState.difficulty = e.target.value;
        updateGridOnly(container);
      });
    }
    if (sortSelect) {
      sortSelect.addEventListener("change", (e) => {
        filterState.sortBy = e.target.value;
        updateGridOnly(container);
      });
    }
    if (resetBtn) {
      resetBtn.addEventListener("click", () => {
        resetFilters();
        renderMarketplaceView(container);
      });
    }

    container.addEventListener("click", (e) => {
      const clearBtn = e.target.closest("#clearMarketplaceFiltersBtn");
      if (clearBtn) {
        resetFilters();
        renderMarketplaceView(container);
      }
    });
  }

  function resetFilters() {
    filterState.query = "";
    filterState.category = "all";
    filterState.difficulty = "all";
    filterState.sortBy = "default";
  }

  function buildSkillDetailsModalContent(offerId) {
    const Storage = getStorage();
    const Data = getData();
    const offer = Storage.getOfferById(offerId);
    if (!offer) return null;

    const mentor = Storage.getMemberById(offer.mentorId);
    const currentMember = Storage.getCurrentMember();
    const rating = Storage.getOfferRatingSummary(offer);
    const openSlots = Storage.getOpenSlots(offer);

    const allSortedSlots = (offer.slots || [])
      .slice()
      .sort(
        (a, b) =>
          Data.parseDateTime(a.date, a.time).getTime() -
          Data.parseDateTime(b.date, b.time).getTime()
      );

    const uniqueDates = Array.from(new Set(allSortedSlots.map((s) => s.date)));
    const firstAvailableSlot = openSlots[0] || allSortedSlots[0] || null;

    const reviewsHtml =
      offer.ratings && offer.ratings.length
        ? offer.ratings
            .slice()
            .reverse()
            .map((r) => {
              const reviewer = Storage.getMemberById(r.learnerId);
              return `
                <div class="rounded-3 bg-light border mb-2 p-2">
                  <div class="d-flex justify-content-between align-items-center mb-1">
                    <span class="fw-semibold small">${reviewer ? Data.escapeHtml(reviewer.name) : "Learner"}</span>
                    <span class="text-warning small fw-bold"><i class="bi bi-star-fill me-1"></i>${r.stars}/5</span>
                  </div>
                  ${
                    r.comment
                      ? `<p class="small text-muted mb-0">${Data.escapeHtml(r.comment)}</p>`
                      : '<p class="small text-muted fst-italic mb-0">No written review provided.</p>'
                  }
                </div>
              `;
            })
            .join("")
        : '<p class="text-muted small mb-0">No reviews yet. Complete a session to be the first to rate!</p>';

    const slotButtonsHtml = allSortedSlots.length
      ? allSortedSlots
          .map((slot) => {
            const isPast = Storage.isSlotPast(slot.date, slot.time);
            const isBooked = Boolean(slot.isBooked);
            const isAvailable = !isPast && !isBooked;
            const isSelected =
              firstAvailableSlot && firstAvailableSlot.id === slot.id;

            let statusBadge =
              '<span class="badge rounded-pill text-bg-success-soft">Available</span>';
            if (isBooked) {
              statusBadge =
                '<span class="badge rounded-pill text-bg-warning-soft">Booked</span>';
            } else if (isPast) {
              statusBadge =
                '<span class="badge rounded-pill text-bg-light border text-muted">Past</span>';
            }

            return `
              <div class="col-12 col-sm-6" data-slot-date-group="${Data.escapeHtml(slot.date)}">
                <button
                  type="button"
                  class="slot-option-card ${isSelected ? "selected" : ""} ${
                    isAvailable ? "" : "slot-unavailable"
                  }"
                  data-action="select-slot"
                  data-slot-id="${Data.escapeHtml(slot.id)}"
                  data-slot-date="${Data.escapeHtml(slot.date)}"
                >
                  <div class="d-flex justify-content-between align-items-center gap-2">
                    <div>
                      <div class="fw-bold small">${Data.escapeHtml(Data.formatDisplayDate(slot.date))}</div>
                      <div class="text-muted small">${Data.escapeHtml(Data.formatDisplayTime(slot.time))} (${offer.duration} min)</div>
                    </div>
                    ${statusBadge}
                  </div>
                </button>
              </div>
            `;
          })
          .join("")
      : '<div class="col-12"><div class="alert alert-light border mb-0">No time slots available for this offer.</div></div>';

    const dateSelectOptions = [
      '<option value="all">All Dates (Next 7 Days)</option>',
      ...uniqueDates.map(
        (d) =>
          `<option value="${Data.escapeHtml(d)}">${Data.escapeHtml(
            Data.formatDisplayDate(d)
          )}</option>`
      )
    ].join("");

    return {
      offer,
      html: `
        <div class="d-flex flex-wrap align-items-center justify-content-between gap-3 p-3 rounded-4 bg-light border mb-3">
          <div class="d-flex align-items-center gap-3">
            <span class="avatar-circle" style="background:${mentor ? mentor.avatarColor : "#4f46e5"}">
              ${mentor ? Data.escapeHtml(mentor.initials) : "?"}
            </span>
            <div>
              <div class="fw-bold">${mentor ? Data.escapeHtml(mentor.fullName) : "Mentor"}</div>
              <div class="text-muted small">${mentor ? Data.escapeHtml(mentor.department + " • " + mentor.year) : ""}</div>
            </div>
          </div>
          <div class="d-flex flex-wrap gap-2">
            <span class="badge rounded-pill ${getDifficultyBadgeClass(offer.difficulty)} px-3 py-2">${Data.escapeHtml(offer.difficulty)}</span>
            <span class="badge rounded-pill text-bg-light border text-dark px-3 py-2"><i class="bi bi-clock me-1"></i>${offer.duration} mins</span>
            <span class="skill-cost-badge px-3 py-2"><i class="bi bi-lightning-charge-fill"></i>${offer.creditCost} Credits</span>
          </div>
        </div>

        <p class="text-secondary mb-3">${Data.escapeHtml(offer.description)}</p>

        <div id="modalBookingAlert" class="alert alert-danger d-none py-2 small mb-3" role="alert"></div>

        ${
          offer.mentorId === currentMember.id
            ? `<div class="alert alert-info py-2 small mb-3"><i class="bi bi-info-circle me-1"></i>This is your own skill offer. Switch to another demo member to book it.</div>`
            : ""
        }

        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-2">
          <h6 class="fw-bold mb-0">Select Date &amp; Time Slot (${openSlots.length} open)</h6>
          <select class="form-select form-select-sm w-auto" id="modalSlotDateFilter" aria-label="Filter slots by date">
            ${dateSelectOptions}
          </select>
        </div>

        <input type="hidden" id="modalSelectedOfferId" value="${Data.escapeHtml(offer.id)}" />
        <input type="hidden" id="modalSelectedSlotId" value="${firstAvailableSlot ? Data.escapeHtml(firstAvailableSlot.id) : ""}" />

        <div class="row g-2 mb-4" id="modalSlotList">
          ${slotButtonsHtml}
        </div>

        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 p-3 rounded-4 border bg-white mb-4">
          <div class="small">
            <div class="text-muted">Booking as <strong>${Data.escapeHtml(currentMember.name)}</strong> (Wallet: <strong>${currentMember.balance} credits</strong>)</div>
            <div class="fw-semibold text-dark">Cost: ${offer.creditCost} ${offer.creditCost === 1 ? "credit" : "credits"} • ${offer.duration} minutes</div>
          </div>
          <button
            type="button"
            class="btn btn-primary-gradient px-4"
            id="confirmBookingBtn"
            ${allSortedSlots.length === 0 ? "disabled" : ""}
          >
            <i class="bi bi-check2-circle me-1"></i>Confirm Booking
          </button>
        </div>

        <div>
          <h6 class="fw-bold mb-2">
            <i class="bi bi-star-fill text-warning me-1"></i>
            Learner Reviews (${rating.display} / 5 • ${rating.count})
          </h6>
          ${reviewsHtml}
        </div>
      `
    };
  }

  const exported = {
    filterState,
    getFilteredOffers,
    resetFilters,
    renderMarketplaceView,
    buildSkillDetailsModalContent
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  if (root) {
    root.SkillSwapMarketplace = exported;
  }
})(typeof window !== "undefined" ? window : globalThis);
