/* ==========================================================================
   SkillSwap – Mentor Desk (Create Skill Offers & Manage Mentor Bookings)
   ========================================================================== */
(function (root) {
  "use strict";

  let stagedSlots = [];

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

  function getMentorBookings(mentorId) {
    const Data = getData();
    const state = getStorage().getState();
    return state.bookings
      .filter((b) => b.mentorId === mentorId)
      .slice()
      .sort(
        (a, b) =>
          Data.parseDateTime(a.date, a.time).getTime() -
          Data.parseDateTime(b.date, b.time).getTime()
      );
  }

  function validateOfferInput(payload) {
    const Data = getData();
    const Storage = getStorage();

    const title = String(payload.title || "").trim();
    if (!title) {
      return { ok: false, error: "Skill title cannot be empty." };
    }

    const category = String(payload.category || "").trim();
    if (!category) {
      return { ok: false, error: "Category is required." };
    }

    const difficulty = String(payload.difficulty || "").trim();
    if (!Data.DIFFICULTIES.includes(difficulty)) {
      return {
        ok: false,
        error: "Difficulty level must be Beginner, Intermediate, or Advanced."
      };
    }

    const duration = Number(payload.duration);
    if (!Data.DURATIONS.includes(duration)) {
      return {
        ok: false,
        error: "Session duration must be either 30 or 60 minutes."
      };
    }

    const creditCost = Number(payload.creditCost);
    if (!Number.isInteger(creditCost) || creditCost < 1 || creditCost > 5) {
      return {
        ok: false,
        error: "Credit cost must be a whole number between 1 and 5."
      };
    }

    const rawSlots = Array.isArray(payload.slots) ? payload.slots : [];
    if (rawSlots.length === 0) {
      return {
        ok: false,
        error: "At least one valid future time slot is required."
      };
    }

    const now = Storage.getNow();
    const seenKeys = new Set();
    const validatedSlots = [];

    for (const s of rawSlots) {
      const dateStr = String(s.date || "").trim();
      const timeStr = String(s.time || "").trim();
      if (!dateStr || !timeStr) {
        return {
          ok: false,
          error: "Every time slot must include both a date and a time."
        };
      }
      const dt = Data.parseDateTime(dateStr, timeStr);
      if (Number.isNaN(dt.getTime()) || dt.getTime() <= now.getTime()) {
        return {
          ok: false,
          error: "All offer time slots must be in the future."
        };
      }
      const key = `${dateStr}|${timeStr}`;
      if (!seenKeys.has(key)) {
        seenKeys.add(key);
        validatedSlots.push({ date: dateStr, time: timeStr });
      }
    }

    if (validatedSlots.length === 0) {
      return {
        ok: false,
        error: "At least one valid future time slot is required."
      };
    }

    return {
      ok: true,
      cleaned: {
        title,
        category,
        difficulty,
        duration,
        creditCost,
        description:
          String(payload.description || "").trim() ||
          `Peer mentoring session covering ${title} (${difficulty} level).`,
        slots: validatedSlots
      }
    };
  }

  function createOffer(payload) {
    const Storage = getStorage();
    const state = Storage.getState();

    const mentorId = payload.mentorId || Storage.getCurrentMember().id;
    const mentor = Storage.getMemberById(mentorId);
    if (!mentor) {
      return { ok: false, error: "Mentor account not found." };
    }

    const check = validateOfferInput(payload);
    if (!check.ok) {
      return check;
    }

    const offerId = Storage.generateUniqueId(
      "OFF",
      "nextOfferNumber",
      state.offers
    );

    const slots = check.cleaned.slots.map((s, idx) => ({
      id: `SLT-${offerId}-${idx + 1}`,
      date: s.date,
      time: s.time,
      isBooked: false,
      bookingId: null
    }));

    const newOffer = {
      id: offerId,
      mentorId: mentor.id,
      title: check.cleaned.title,
      category: check.cleaned.category,
      difficulty: check.cleaned.difficulty,
      duration: check.cleaned.duration,
      creditCost: check.cleaned.creditCost,
      description: check.cleaned.description,
      slots,
      ratings: [],
      createdAt: Storage.getNow().toISOString()
    };

    state.offers.unshift(newOffer);
    if (!mentor.skillsToTeach.includes(newOffer.title)) {
      mentor.skillsToTeach.push(newOffer.title);
    }
    Storage.saveState(state);

    return {
      ok: true,
      offer: newOffer,
      message: "Skill offer created successfully!"
    };
  }

  function completeSession(bookingId, mentorId) {
    const Storage = getStorage();
    const Data = getData();
    const Wallet = getWallet();
    const state = Storage.getState();

    const targetMentorId = mentorId || Storage.getCurrentMember().id;
    const booking = state.bookings.find((b) => b.id === bookingId);

    if (!booking) {
      return { ok: false, error: "Booking not found." };
    }
    if (booking.mentorId !== targetMentorId) {
      return { ok: false, error: "Only the assigned mentor can complete this session." };
    }
    if (booking.status === "Cancelled") {
      return { ok: false, error: "Cannot complete a cancelled session." };
    }
    if (booking.status === "Completed") {
      return { ok: false, error: "This session has already been completed." };
    }
    if (booking.status !== "Booked") {
      return { ok: false, error: "Only booked sessions can be marked completed." };
    }

    const startDt = Data.parseDateTime(booking.date, booking.time);
    const now = Storage.getNow();
    if (now.getTime() < startDt.getTime()) {
      return {
        ok: false,
        error: "You cannot complete a session before its starting time."
      };
    }

    const alreadyPaid = state.transactions.some(
      (t) =>
        t.memberId === booking.mentorId &&
        t.bookingId === booking.id &&
        t.type === "Teaching earnings"
    );
    if (alreadyPaid) {
      return {
        ok: false,
        error: "Teaching credits have already been released for this booking."
      };
    }

    booking.status = "Completed";
    booking.completedAt = now.toISOString();

    const txnResult = Wallet.recordTransaction({
      memberId: booking.mentorId,
      type: "Teaching earnings",
      amount: Number(booking.creditCost),
      bookingId: booking.id,
      description: `Taught session: ${booking.skillTitle}`
    });

    if (!txnResult.ok) {
      return { ok: false, error: txnResult.error };
    }

    Storage.saveState(state);

    return {
      ok: true,
      booking,
      earned: Number(booking.creditCost),
      newBalance: txnResult.balance,
      message: "Session marked as completed!"
    };
  }

  function renderMentorView(container, hooks) {
    const Storage = getStorage();
    const Data = getData();
    const member = Storage.getCurrentMember();
    const state = Storage.getState();

    const myOffers = state.offers.filter((o) => o.mentorId === member.id);
    const mentorBookings = getMentorBookings(member.id);

    const tomorrowStr = Data.toLocalDateStr(Data.addDays(Storage.getNow(), 1));

    const bookingsHtml = mentorBookings.length
      ? `
        <div class="table-responsive">
          <table class="table table-hover ss-table align-middle mb-0">
            <thead>
              <tr>
                <th>Booking ID</th>
                <th>Student</th>
                <th>Skill</th>
                <th>Date</th>
                <th>Time</th>
                <th>Duration</th>
                <th>Earn</th>
                <th>Status</th>
                <th class="text-end">Action</th>
              </tr>
            </thead>
            <tbody>
              ${mentorBookings
                .map((b) => {
                  const learner = Storage.getMemberById(b.learnerId);
                  const startDt = Data.parseDateTime(b.date, b.time);
                  const hasStarted = Storage.getNow().getTime() >= startDt.getTime();
                  const statusBadgeMap = {
                    Booked: "text-bg-primary-soft",
                    Completed: "text-bg-success-soft",
                    Cancelled: "text-bg-danger-soft"
                  };

                  let actionHtml = "";
                  if (b.status === "Booked") {
                    actionHtml = `
                      <div class="d-flex flex-column align-items-end gap-1">
                        <button type="button" class="btn btn-sm ${
                          hasStarted ? "btn-success" : "btn-outline-primary"
                        } fw-semibold" data-action="complete-session" data-booking-id="${Data.escapeHtml(b.id)}">
                          <i class="bi bi-check2-circle me-1"></i>Mark Completed
                        </button>
                        ${
                          hasStarted
                            ? '<span class="text-success" style="font-size: 0.7rem;">Ready to complete</span>'
                            : '<span class="text-muted" style="font-size: 0.7rem;">Starts later</span>'
                        }
                      </div>
                    `;
                  } else if (b.status === "Completed") {
                    actionHtml = `<span class="badge rounded-pill text-bg-success-soft">+${b.creditCost} cr earned</span>`;
                  } else {
                    actionHtml = `<span class="text-muted small">Cancelled</span>`;
                  }

                  return `
                    <tr>
                      <td class="fw-semibold font-monospace">${Data.escapeHtml(b.id)}</td>
                      <td>
                        <div class="d-flex align-items-center gap-2">
                          <span class="avatar-circle avatar-circle-xs" style="background:${learner ? learner.avatarColor : "#64748b"}">${learner ? Data.escapeHtml(learner.initials) : "?"}</span>
                          <span>${learner ? Data.escapeHtml(learner.name) : "Student"}</span>
                        </div>
                      </td>
                      <td class="fw-semibold">${Data.escapeHtml(b.skillTitle)}</td>
                      <td>${Data.escapeHtml(Data.formatDisplayDate(b.date))}</td>
                      <td>${Data.escapeHtml(Data.formatDisplayTime(b.time))}</td>
                      <td>${b.duration} min</td>
                      <td class="fw-bold text-success">+${b.creditCost} cr</td>
                      <td><span class="badge rounded-pill ${statusBadgeMap[b.status] || "text-bg-light"}">${Data.escapeHtml(b.status)}</span></td>
                      <td class="text-end">${actionHtml}</td>
                    </tr>
                  `;
                })
                .join("")}
            </tbody>
          </table>
        </div>
      `
      : `
        <div class="empty-state-box">
          <div class="empty-state-icon"><i class="bi bi-people"></i></div>
          <p class="fw-semibold mb-1">No student bookings on your offers yet</p>
          <p class="text-muted small mb-0">Switch to another demo member and book one of ${Data.escapeHtml(member.name)}'s skills to manage it here.</p>
        </div>
      `;

    const stagedSlotsHtml = stagedSlots.length
      ? stagedSlots
          .map(
            (s, i) => `
            <span class="badge rounded-pill text-bg-primary-soft d-inline-flex align-items-center gap-2 px-3 py-2">
              ${Data.escapeHtml(Data.formatDisplayDate(s.date))} • ${Data.escapeHtml(Data.formatDisplayTime(s.time))}
              <button type="button" class="btn-close" style="font-size:0.55rem;" data-action="remove-staged-slot" data-slot-index="${i}" aria-label="Remove slot"></button>
            </span>
          `
          )
          .join("")
      : '<span class="text-muted small">Optional: add extra slots above, or simply fill Date &amp; Time and submit.</span>';

    container.innerHTML = `
      <div class="row g-4">
        <div class="col-12 col-xl-5">
          <div class="ss-card p-3 p-md-4 h-100">
            <div class="d-flex align-items-center gap-2 mb-3">
              <div class="stat-icon stat-icon-purple"><i class="bi bi-plus-circle-fill"></i></div>
              <div>
                <h2 class="h5 fw-bold mb-0">Create Skill Offer</h2>
                <p class="text-muted small mb-0">Publishing as ${Data.escapeHtml(member.fullName)}</p>
              </div>
            </div>

            <div id="createOfferAlert" class="alert alert-danger d-none py-2 small" role="alert"></div>

            <form id="createOfferForm" novalidate>
              <div class="mb-3">
                <label for="offerTitleInput" class="form-label small fw-semibold">Skill Title *</label>
                <input type="text" class="form-control" id="offerTitleInput" placeholder="e.g. React Basics or Public Speaking" required />
              </div>

              <div class="row g-2 mb-3">
                <div class="col-12 col-sm-6">
                  <label for="offerCategorySelect" class="form-label small fw-semibold">Category *</label>
                  <select class="form-select" id="offerCategorySelect" required>
                    <option value="">Select category...</option>
                    ${Data.CATEGORIES.map(
                      (c) => `<option value="${Data.escapeHtml(c)}">${Data.escapeHtml(c)}</option>`
                    ).join("")}
                  </select>
                </div>
                <div class="col-12 col-sm-6">
                  <label for="offerDifficultySelect" class="form-label small fw-semibold">Difficulty Level *</label>
                  <select class="form-select" id="offerDifficultySelect" required>
                    ${Data.DIFFICULTIES.map(
                      (d) => `<option value="${Data.escapeHtml(d)}">${Data.escapeHtml(d)}</option>`
                    ).join("")}
                  </select>
                </div>
              </div>

              <div class="row g-2 mb-3">
                <div class="col-6">
                  <label for="offerDurationSelect" class="form-label small fw-semibold">Duration *</label>
                  <select class="form-select" id="offerDurationSelect" required>
                    <option value="30">30 minutes</option>
                    <option value="60" selected>60 minutes</option>
                  </select>
                </div>
                <div class="col-6">
                  <label for="offerCostInput" class="form-label small fw-semibold">Credit Cost (1–5) *</label>
                  <input type="number" class="form-control" id="offerCostInput" min="1" max="5" step="1" value="3" required />
                </div>
              </div>

              <div class="p-3 rounded-3 bg-light border mb-3">
                <div class="d-flex justify-content-between align-items-center mb-2">
                  <label class="form-label small fw-bold mb-0">Available Time Slot(s) *</label>
                  <button type="button" class="btn btn-xs btn-outline-primary" id="addStagedSlotBtn">
                    <i class="bi bi-plus-lg me-1"></i>Add Slot
                  </button>
                </div>
                <div class="row g-2 mb-2">
                  <div class="col-6">
                    <input type="date" class="form-control form-control-sm" id="offerDateInput" value="${Data.escapeHtml(tomorrowStr)}" />
                  </div>
                  <div class="col-6">
                    <input type="time" class="form-control form-control-sm" id="offerTimeInput" value="16:00" />
                  </div>
                </div>
                <div class="d-flex flex-wrap gap-1 mt-2" id="stagedSlotsContainer">
                  ${stagedSlotsHtml}
                </div>
              </div>

              <div class="mb-3">
                <label for="offerDescriptionInput" class="form-label small fw-semibold">Additional Description</label>
                <textarea class="form-control" id="offerDescriptionInput" rows="2" maxlength="300" placeholder="What will students learn in this session?"></textarea>
              </div>

              <button type="submit" class="btn btn-primary-gradient w-100 py-2">
                <i class="bi bi-rocket-takeoff me-1"></i>Publish Skill Offer
              </button>
            </form>
          </div>
        </div>

        <div class="col-12 col-xl-7 d-flex flex-column gap-4">
          <div class="ss-card p-3 p-md-4">
            <div class="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
              <div>
                <h2 class="h5 fw-bold mb-0">Manage Mentor Bookings</h2>
                <p class="text-muted small mb-0">Sorted by scheduled session start time. Mark completed after start time to earn credits.</p>
              </div>
              <span class="badge rounded-pill text-bg-primary-soft px-3 py-2">
                ${mentorBookings.filter((b) => b.status === "Booked").length} Pending
              </span>
            </div>
            ${bookingsHtml}
          </div>

          <div class="ss-card p-3 p-md-4">
            <h3 class="h6 fw-bold mb-3">Your Published Offers (${myOffers.length})</h3>
            <div class="row g-2">
              ${
                myOffers.length
                  ? myOffers
                      .map((o) => {
                        const openCount = Storage.getOpenSlots(o).length;
                        const rating = Storage.getOfferRatingSummary(o);
                        return `
                          <div class="col-12 col-md-6">
                            <div class="p-3 rounded-3 border bg-light-subtle h-100 d-flex justify-content-between align-items-center gap-2">
                              <div class="min-w-0">
                                <div class="fw-bold text-truncate">${Data.escapeHtml(o.title)}</div>
                                <div class="text-muted small">${o.duration}m • ${o.creditCost} cr • ${openCount} open slots</div>
                              </div>
                              <span class="badge rounded-pill text-bg-warning-soft flex-shrink-0">
                                <i class="bi bi-star-fill me-1"></i>${rating.display}
                              </span>
                            </div>
                          </div>
                        `;
                      })
                      .join("")
                  : '<div class="col-12 text-muted small">You have not published any offers yet.</div>'
              }
            </div>
          </div>
        </div>
      </div>
    `;

    bindMentorForm(container, hooks);
  }

  function bindMentorForm(container, hooks) {
    const form = container.querySelector("#createOfferForm");
    const addSlotBtn = container.querySelector("#addStagedSlotBtn");
    const dateInput = container.querySelector("#offerDateInput");
    const timeInput = container.querySelector("#offerTimeInput");
    const alertEl = container.querySelector("#createOfferAlert");
    const Storage = getStorage();
    const Data = getData();

    function showFormError(msg) {
      if (alertEl) {
        alertEl.textContent = msg;
        alertEl.classList.remove("d-none");
      }
      if (hooks && hooks.onToast) hooks.onToast(msg, "danger");
    }

    if (addSlotBtn) {
      addSlotBtn.addEventListener("click", () => {
        const dateVal = dateInput ? dateInput.value : "";
        const timeVal = timeInput ? timeInput.value : "";
        if (!dateVal || !timeVal) {
          showFormError("Select both a date and time before adding a slot.");
          return;
        }
        const dt = Data.parseDateTime(dateVal, timeVal);
        if (dt.getTime() <= Storage.getNow().getTime()) {
          showFormError("Slot date and time must be in the future.");
          return;
        }
        if (
          !stagedSlots.some((s) => s.date === dateVal && s.time === timeVal)
        ) {
          stagedSlots.push({ date: dateVal, time: timeVal });
        }
        if (alertEl) alertEl.classList.add("d-none");
        renderMentorView(container, hooks);
      });
    }

    container.addEventListener("click", (e) => {
      const remBtn = e.target.closest('[data-action="remove-staged-slot"]');
      if (remBtn) {
        const idx = Number(remBtn.getAttribute("data-slot-index"));
        if (!Number.isNaN(idx)) {
          stagedSlots.splice(idx, 1);
          renderMentorView(container, hooks);
        }
      }
    });

    if (form) {
      form.addEventListener("submit", (e) => {
        e.preventDefault();
        if (alertEl) alertEl.classList.add("d-none");

        const slotsToSubmit = stagedSlots.slice();
        const dateVal = dateInput ? dateInput.value.trim() : "";
        const timeVal = timeInput ? timeInput.value.trim() : "";
        if (dateVal && timeVal) {
          if (
            !slotsToSubmit.some((s) => s.date === dateVal && s.time === timeVal)
          ) {
            slotsToSubmit.push({ date: dateVal, time: timeVal });
          }
        }

        const result = createOffer({
          mentorId: Storage.getCurrentMember().id,
          title: container.querySelector("#offerTitleInput")?.value,
          category: container.querySelector("#offerCategorySelect")?.value,
          difficulty: container.querySelector("#offerDifficultySelect")?.value,
          duration: container.querySelector("#offerDurationSelect")?.value,
          creditCost: container.querySelector("#offerCostInput")?.value,
          description: container.querySelector("#offerDescriptionInput")?.value,
          slots: slotsToSubmit
        });

        if (!result.ok) {
          showFormError(result.error);
          return;
        }

        stagedSlots = [];
        if (hooks && hooks.onToast) hooks.onToast(result.message, "success");
        if (hooks && hooks.onStateChanged) hooks.onStateChanged();
      });
    }
  }

  function resetStagedSlots() {
    stagedSlots = [];
  }

  const exported = {
    getMentorBookings,
    validateOfferInput,
    createOffer,
    completeSession,
    renderMentorView,
    resetStagedSlots
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  if (root) {
    root.SkillSwapMentor = exported;
  }
})(typeof window !== "undefined" ? window : globalThis);
