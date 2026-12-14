/* ==========================================================================
   SkillSwap – Session Booking & Validation Engine
   ========================================================================== */
(function (root) {
  "use strict";

  const MAX_ACTIVE_BOOKINGS = 3;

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

  function intervalsOverlap(startA, durationAMin, startB, durationBMin) {
    const endA = startA.getTime() + durationAMin * 60000;
    const endB = startB.getTime() + durationBMin * 60000;
    return startA.getTime() < endB && startB.getTime() < endA;
  }

  function validateBooking({ offerId, slotId, learnerId }) {
    const Storage = getStorage();
    const Data = getData();
    const state = Storage.getState();

    const learner = Storage.getMemberById(learnerId);
    if (!learner) {
      return { ok: false, error: "Learner account not found." };
    }

    const offer = Storage.getOfferById(offerId);
    if (!offer) {
      return { ok: false, error: "Selected skill offer was not found." };
    }

    if (offer.mentorId === learner.id) {
      return { ok: false, error: "You cannot book your own skill." };
    }

    const slot = (offer.slots || []).find((s) => s.id === slotId);
    if (!slot) {
      return { ok: false, error: "Please select a valid available time slot." };
    }

    if (slot.isBooked) {
      return { ok: false, error: "This time slot is no longer available." };
    }

    const slotStart = Data.parseDateTime(slot.date, slot.time);
    const now = Storage.getNow();
    if (slotStart.getTime() <= now.getTime()) {
      return {
        ok: false,
        error: "You cannot book a past date or time slot."
      };
    }

    const activeBookings = state.bookings.filter(
      (b) => b.learnerId === learner.id && b.status === "Booked"
    );

    if (activeBookings.length >= MAX_ACTIVE_BOOKINGS) {
      return {
        ok: false,
        error: "Maximum 3 active bookings reached. Complete or cancel an existing session first."
      };
    }

    for (const existing of activeBookings) {
      const existingStart = Data.parseDateTime(existing.date, existing.time);
      if (
        intervalsOverlap(
          slotStart,
          offer.duration,
          existingStart,
          existing.duration
        )
      ) {
        return {
          ok: false,
          error: `This session overlaps with another booking (${existing.skillTitle} at ${Data.formatDisplayTime(existing.time)} on ${Data.formatDisplayDate(existing.date)}).`
        };
      }
    }

    if (Number(learner.balance) < Number(offer.creditCost)) {
      return {
        ok: false,
        error: `Insufficient credits. This session costs ${offer.creditCost} credits, but you have ${learner.balance}.`
      };
    }

    return { ok: true, learner, offer, slot };
  }

  function createBooking({ offerId, slotId, learnerId }) {
    const Storage = getStorage();
    const Wallet = getWallet();
    const state = Storage.getState();

    const targetLearnerId = learnerId || Storage.getCurrentMember().id;
    const validation = validateBooking({
      offerId,
      slotId,
      learnerId: targetLearnerId
    });

    if (!validation.ok) {
      return validation;
    }

    const { learner, offer, slot } = validation;

    const bookingId = Storage.generateUniqueId(
      "SKL",
      "nextBookingNumber",
      state.bookings
    );

    const txnResult = Wallet.recordTransaction({
      memberId: learner.id,
      type: "Booking deduction",
      amount: -Number(offer.creditCost),
      bookingId,
      description: `Booked session: ${offer.title}`
    });

    if (!txnResult.ok) {
      return { ok: false, error: txnResult.error };
    }

    slot.isBooked = true;
    slot.bookingId = bookingId;

    const booking = {
      id: bookingId,
      offerId: offer.id,
      slotId: slot.id,
      learnerId: learner.id,
      mentorId: offer.mentorId,
      skillTitle: offer.title,
      date: slot.date,
      time: slot.time,
      duration: offer.duration,
      creditCost: offer.creditCost,
      status: "Booked",
      createdAt: Storage.getNow().toISOString(),
      cancelledAt: null,
      refundAmount: 0,
      completedAt: null,
      ratingId: null
    };

    state.bookings.push(booking);
    Storage.saveState(state);

    return {
      ok: true,
      booking,
      transaction: txnResult.transaction,
      newBalance: txnResult.balance,
      message: `Booking confirmed successfully! (${booking.id})`
    };
  }

  const exported = {
    MAX_ACTIVE_BOOKINGS,
    intervalsOverlap,
    validateBooking,
    createBooking
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  if (root) {
    root.SkillSwapBooking = exported;
  }
})(typeof window !== "undefined" ? window : globalThis);
