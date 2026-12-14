/* ==========================================================================
   SkillSwap – My Sessions (Learner View, Cancellations, Refunds & Ratings)
   ========================================================================== */
(function (root) {
  "use strict";

  const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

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

  function getWallet() {
    if (typeof SkillSwapWallet !== "undefined") return SkillSwapWallet;
    if (typeof require === "function") return require("./wallet.js");
    throw new Error("SkillSwapWallet is not loaded.");
  }

  function getLearnerBookings(memberId) {
    const Data = getData();
    const state = getStorage().getState();
    return state.bookings
      .filter((b) => b.learnerId === memberId)
      .slice()
      .sort(
        (a, b) =>
          Data.parseDateTime(a.date, a.time).getTime() -
          Data.parseDateTime(b.date, b.time).getTime()
      );
  }

  function getCancellationPreview(booking) {
    const Storage = getStorage();
    const Data = getData();
    const startDt = Data.parseDateTime(booking.date, booking.time);
    const now = Storage.getNow();
    const diffMs = startDt.getTime() - now.getTime();
    const isFullRefund = diffMs >= TWO_HOURS_MS;
    const refundAmount = isFullRefund
      ? Number(booking.creditCost)
      : Math.floor(Number(booking.creditCost) / 2);

    return {
      isFullRefund,
      refundAmount,
      hoursRemaining: diffMs / 3600000,
      policyLabel: isFullRefund
        ? "100% refund (cancelled at least 2 hours before start)"
        : "50% late-cancellation refund, rounded down (less than 2 hours before start)"
    };
  }

  function cancelSession(bookingId, memberId) {
    const Storage = getStorage();
    const Wallet = getWallet();
    const state = Storage.getState();

    const targetMemberId = memberId || Storage.getCurrentMember().id;
    const booking = state.bookings.find((b) => b.id === bookingId);

    if (!booking) {
      return { ok: false, error: "Booking record not found." };
    }
    if (booking.learnerId !== targetMemberId) {
      return { ok: false, error: "You can only cancel your own learner sessions." };
    }
    if (booking.status === "Completed") {
      return { ok: false, error: "You cannot cancel a completed session." };
    }
    if (booking.status === "Cancelled") {
      return { ok: false, error: "This session has already been cancelled." };
    }
    if (booking.status !== "Booked") {
      return { ok: false, error: "Only booked sessions can be cancelled." };
    }

    const preview = getCancellationPreview(booking);

    booking.status = "Cancelled";
    booking.cancelledAt = Storage.getNow().toISOString();
    booking.refundAmount = preview.refundAmount;

    const offer = Storage.getOfferById(booking.offerId);
    if (offer && Array.isArray(offer.slots)) {
      const slot = offer.slots.find(
        (s) => s.id === booking.slotId || s.bookingId === booking.id
      );
      if (slot) {
        slot.isBooked = false;
        slot.bookingId = null;
      }
    }

    const txnResult = Wallet.recordTransaction({
      memberId: booking.learnerId,
      type: "Cancellation refund",
      amount: preview.refundAmount,
      bookingId: booking.id,
      description: `Refund for cancelled ${booking.skillTitle} (${
        preview.isFullRefund ? "100%" : "50% late"
      })`
    });

    if (!txnResult.ok) {
      return { ok: false, error: txnResult.error };
    }

    Storage.saveState(state);

    return {
      ok: true,
      booking,
      refundAmount: preview.refundAmount,
      isFullRefund: preview.isFullRefund,
      newBalance: txnResult.balance,
      message:
        preview.refundAmount > 0
          ? `Session cancelled. ${preview.refundAmount} credit${
              preview.refundAmount === 1 ? "" : "s"
            } refunded successfully!`
          : "Session cancelled. Late cancellation of a 1-credit session yields 0 refund credits."
    };
  }

  function rateSession({ bookingId, learnerId, stars, comment = "" }) {
    const Storage = getStorage();
    const state = Storage.getState();
    const targetLearnerId = learnerId || Storage.getCurrentMember().id;

    const booking = state.bookings.find((b) => b.id === bookingId);
    if (!booking) {
      return { ok: false, error: "Booking not found." };
    }
    if (booking.learnerId !== targetLearnerId) {
      return { ok: false, error: "Only the learner who attended can rate this session." };
    }
    if (booking.status !== "Completed") {
      return { ok: false, error: "You can rate a session only after it is completed." };
    }
    if (booking.ratingId) {
      return { ok: false, error: "You have already rated this session." };
    }

    const offer = Storage.getOfferById(booking.offerId);
    if (!offer) {
      return { ok: false, error: "Skill offer associated with this session was not found." };
    }
    if (!Array.isArray(offer.ratings)) {
      offer.ratings = [];
    }
    const alreadyRatedInOffer = offer.ratings.some(
      (r) => r.bookingId === booking.id
    );
    if (alreadyRatedInOffer) {
      return { ok: false, error: "Duplicate rating is not allowed for the same session." };
    }

    const numericStars = Number(stars);
    if (!Number.isInteger(numericStars) || numericStars < 1 || numericStars > 5) {
      return { ok: false, error: "Please select a rating between 1 and 5 stars." };
    }

    const allRatings = state.offers.flatMap((o) => o.ratings || []);
    const ratingId = Storage.generateUniqueId(
      "RAT",
      "nextRatingNumber",
      allRatings
    );

    const ratingObj = {
      id: ratingId,
      bookingId: booking.id,
      learnerId: targetLearnerId,
      stars: numericStars,
      comment: String(comment || "").trim(),
      createdAt: Storage.getNow().toISOString()
    };

    offer.ratings.push(ratingObj);
    booking.ratingId = ratingId;
    Storage.saveState(state);

    const summary = Storage.getOfferRatingSummary(offer);

    return {
      ok: true,
      rating: ratingObj,
      ratingSummary: summary,
      message: "Rating submitted successfully!"
    };
  }

  function renderSessionRows(list, emptyMsg) {
    const Storage = getStorage();
    const Data = getData();

    if (!list.length) {
      return `
        <div class="empty-state-box">
          <div class="empty-state-icon"><i class="bi bi-calendar2-x"></i></div>
          <p class="fw-semibold mb-1">${Data.escapeHtml(emptyMsg)}</p>
          <p class="text-muted small mb-0">Explore the Skill Marketplace to book your next peer learning session.</p>
        </div>
      `;
    }

    const rows = list
      .map((b) => {
        const mentor = Storage.getMemberById(b.mentorId);
        const offer = Storage.getOfferById(b.offerId);
        const statusBadgeMap = {
          Booked: "text-bg-primary-soft",
          Completed: "text-bg-success-soft",
          Cancelled: "text-bg-danger-soft"
        };
        const statusCls = statusBadgeMap[b.status] || "text-bg-light";

        let actionCell = "";
        if (b.status === "Booked") {
          const preview = getCancellationPreview(b);
          actionCell = `
            <div class="d-flex flex-column align-items-end gap-1">
              <button type="button" class="btn btn-sm btn-outline-danger fw-semibold" data-action="cancel-session" data-booking-id="${Data.escapeHtml(b.id)}">
                <i class="bi bi-x-circle me-1"></i>Cancel
              </button>
              <span class="text-muted" style="font-size: 0.7rem;">
                Refund now: ${preview.refundAmount} cr (${preview.isFullRefund ? "100%" : "50%"})
              </span>
            </div>
          `;
        } else if (b.status === "Completed") {
          const rating =
            offer && Array.isArray(offer.ratings)
              ? offer.ratings.find((r) => r.bookingId === b.id)
              : null;
          if (rating) {
            actionCell = `
              <span class="badge rounded-pill text-bg-warning-soft px-3 py-2">
                <i class="bi bi-star-fill me-1"></i>Rated ${rating.stars}/5
              </span>
            `;
          } else {
            actionCell = `
              <button type="button" class="btn btn-sm btn-primary-gradient" data-action="open-rate-modal" data-booking-id="${Data.escapeHtml(b.id)}">
                <i class="bi bi-star-fill me-1"></i>Rate Session
              </button>
            `;
          }
        } else {
          actionCell = `
            <span class="text-muted small">
              Refunded ${b.refundAmount} cr
            </span>
          `;
        }

        return `
          <tr>
            <td class="fw-semibold font-monospace">${Data.escapeHtml(b.id)}</td>
            <td>
              <div class="fw-semibold">${Data.escapeHtml(b.skillTitle)}</div>
            </td>
            <td>
              <div class="d-flex align-items-center gap-2">
                <span class="avatar-circle avatar-circle-xs" style="background:${mentor ? mentor.avatarColor : "#64748b"}">${mentor ? Data.escapeHtml(mentor.initials) : "?"}</span>
                <span>${mentor ? Data.escapeHtml(mentor.name) : "Unknown"}</span>
              </div>
            </td>
            <td>${Data.escapeHtml(Data.formatDisplayDate(b.date))}</td>
            <td>${Data.escapeHtml(Data.formatDisplayTime(b.time))}</td>
            <td>${b.duration} min</td>
            <td class="fw-semibold">${b.creditCost} cr</td>
            <td><span class="badge rounded-pill ${statusCls}">${Data.escapeHtml(b.status)}</span></td>
            <td class="text-end">${actionCell}</td>
          </tr>
        `;
      })
      .join("");

    return `
      <div class="table-responsive">
        <table class="table table-hover ss-table align-middle mb-0">
          <thead>
            <tr>
              <th>Booking ID</th>
              <th>Skill Name</th>
              <th>Mentor</th>
              <th>Date</th>
              <th>Start Time</th>
              <th>Duration</th>
              <th>Credits</th>
              <th>Status</th>
              <th class="text-end">Action</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
      </div>
    `;
  }

  function renderSessionsView(container) {
    const Storage = getStorage();
    const Data = getData();
    const member = Storage.getCurrentMember();
    const allBookings = getLearnerBookings(member.id);

    const booked = allBookings.filter((b) => b.status === "Booked");
    const completed = allBookings.filter((b) => b.status === "Completed");
    const cancelled = allBookings.filter((b) => b.status === "Cancelled");

    container.innerHTML = `
      <div class="row g-3 mb-4">
        <div class="col-12 col-md-4">
          <div class="stat-card d-flex align-items-center justify-content-between">
            <div>
              <div class="stat-label">Upcoming / Booked</div>
              <div class="stat-value text-primary">${booked.length} <span class="fs-6 fw-normal text-muted">/ 3 max</span></div>
            </div>
            <div class="stat-icon stat-icon-blue"><i class="bi bi-calendar-event-fill"></i></div>
          </div>
        </div>
        <div class="col-12 col-md-4">
          <div class="stat-card d-flex align-items-center justify-content-between">
            <div>
              <div class="stat-label">Completed Sessions</div>
              <div class="stat-value text-success">${completed.length}</div>
            </div>
            <div class="stat-icon stat-icon-green"><i class="bi bi-check-circle-fill"></i></div>
          </div>
        </div>
        <div class="col-12 col-md-4">
          <div class="stat-card d-flex align-items-center justify-content-between">
            <div>
              <div class="stat-label">Cancelled Sessions</div>
              <div class="stat-value text-danger">${cancelled.length}</div>
            </div>
            <div class="stat-icon stat-icon-rose"><i class="bi bi-x-octagon-fill"></i></div>
          </div>
        </div>
      </div>

      <div class="ss-card p-3 p-md-4 mb-4">
        <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
          <div>
            <h3 class="h5 fw-bold mb-0"><i class="bi bi-clock-fill text-primary me-2"></i>Upcoming / Booked Sessions</h3>
            <p class="text-muted small mb-0">Cancel &ge;2 hours early for 100% refund, or &lt;2 hours before start for 50% (rounded down).</p>
          </div>
          <button type="button" class="btn btn-sm btn-primary-gradient" data-nav-target="marketplace">
            <i class="bi bi-plus-lg me-1"></i>Book Another Skill
          </button>
        </div>
        ${renderSessionRows(booked, "No upcoming booked sessions for " + Data.escapeHtml(member.name) + ".")}
      </div>

      <div class="ss-card p-3 p-md-4 mb-4">
        <div class="mb-3">
          <h3 class="h5 fw-bold mb-0"><i class="bi bi-patch-check-fill text-success me-2"></i>Completed Sessions</h3>
          <p class="text-muted small mb-0">Rate your completed sessions from 1 to 5 stars (one rating per session).</p>
        </div>
        ${renderSessionRows(completed, "No completed learning sessions yet.")}
      </div>

      <div class="ss-card p-3 p-md-4">
        <div class="mb-3">
          <h3 class="h5 fw-bold mb-0"><i class="bi bi-slash-circle-fill text-danger me-2"></i>Cancelled Sessions</h3>
          <p class="text-muted small mb-0">History of cancelled bookings and refunded credits.</p>
        </div>
        ${renderSessionRows(cancelled, "No cancelled sessions.")}
      </div>
    `;
  }

  const exported = {
    getLearnerBookings,
    getCancellationPreview,
    cancelSession,
    rateSession,
    renderSessionsView
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  if (root) {
    root.SkillSwapSessions = exported;
  }
})(typeof window !== "undefined" ? window : globalThis);
