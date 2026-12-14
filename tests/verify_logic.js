/* ==========================================================================
   SkillSwap – Automated Verification Suite for All 20 Business Rule Scenarios
   ========================================================================== */
"use strict";

const assert = require("assert");
const path = require("path");

const Data = require(path.join(__dirname, "../js/data.js"));
const Storage = require(path.join(__dirname, "../js/storage.js"));
const Wallet = require(path.join(__dirname, "../js/wallet.js"));
const Booking = require(path.join(__dirname, "../js/booking.js"));
const Marketplace = require(path.join(__dirname, "../js/marketplace.js"));
const Sessions = require(path.join(__dirname, "../js/sessions.js"));
const Mentor = require(path.join(__dirname, "../js/mentor.js"));

globalThis.SkillSwapData = Data;
globalThis.SkillSwapStorage = Storage;
globalThis.SkillSwapWallet = Wallet;
globalThis.SkillSwapBooking = Booking;
globalThis.SkillSwapMarketplace = Marketplace;
globalThis.SkillSwapSessions = Sessions;
globalThis.SkillSwapMentor = Mentor;

function runTests() {
  let passed = 0;

  function test(name, fn) {
    Storage.resetDemoData();
    fn();
    const state = Storage.getState();
    for (const m of state.members) {
      const summary = Wallet.getWalletSummary(m.id);
      assert.strictEqual(
        m.balance,
        summary.currentBalance,
        `Ledger mismatch for ${m.name}: member.balance=${m.balance}, ledger=${summary.currentBalance}`
      );
    }
    passed += 1;
    console.log(`PASS [${passed}]: ${name}`);
  }

  test("1. New member starts with 10 credits & enrollment number 2601040026", () => {
    const state = Storage.getState();
    assert.strictEqual(state.rollNumber, "2601040026");
    assert.ok(state.members.length >= 5);
    for (const m of state.members) {
      assert.strictEqual(m.balance, 10);
      assert.strictEqual(Wallet.getLedgerBalance(m.id), 10);
    }
  });

  test("2. Booking a 3-credit session with 10 credits changes balance to 7", () => {
    const offer = Storage.getOfferById("OFF-101");
    const openSlot = Storage.getOpenSlots(offer)[0];
    const res = Booking.createBooking({
      offerId: offer.id,
      slotId: openSlot.id,
      learnerId: "MEM-102"
    });
    assert.strictEqual(res.ok, true);
    assert.strictEqual(res.newBalance, 7);
    assert.strictEqual(Storage.getMemberById("MEM-102").balance, 7);
    assert.strictEqual(Storage.getMemberById("MEM-101").balance, 10);
  });

  test("3. Booking a 5-credit session with 4 credits is rejected", () => {
    const offJava = Storage.getOfferById("OFF-102");
    const offHtml = Storage.getOfferById("OFF-103");
    const offData = Storage.getOfferById("OFF-111");

    assert.strictEqual(
      Booking.createBooking({
        offerId: offJava.id,
        slotId: Storage.getOpenSlots(offJava)[2].id,
        learnerId: "MEM-102"
      }).ok,
      true
    );
    assert.strictEqual(
      Booking.createBooking({
        offerId: offHtml.id,
        slotId: Storage.getOpenSlots(offHtml)[3].id,
        learnerId: "MEM-102"
      }).ok,
      true
    );
    assert.strictEqual(Storage.getMemberById("MEM-102").balance, 4);

    const txnCountBefore = Storage.getState().transactions.length;
    const slot5 = Storage.getOpenSlots(offData)[4];
    const failRes = Booking.createBooking({
      offerId: offData.id,
      slotId: slot5.id,
      learnerId: "MEM-102"
    });
    assert.strictEqual(failRes.ok, false);
    assert.match(failRes.error, /Insufficient credits/i);
    assert.strictEqual(Storage.getMemberById("MEM-102").balance, 4);
    assert.strictEqual(slot5.isBooked, false);
    assert.strictEqual(Storage.getState().transactions.length, txnCountBefore);
  });

  test("4. Booking your own offer is rejected", () => {
    const offPython = Storage.getOfferById("OFF-101");
    const slot = Storage.getOpenSlots(offPython)[0];
    const res = Booking.createBooking({
      offerId: offPython.id,
      slotId: slot.id,
      learnerId: "MEM-101"
    });
    assert.strictEqual(res.ok, false);
    assert.match(res.error, /own skill/i);
    assert.strictEqual(slot.isBooked, false);
  });

  test("5. Booking an already-booked slot is rejected", () => {
    const offPython = Storage.getOfferById("OFF-101");
    const slot = Storage.getOpenSlots(offPython)[0];
    assert.strictEqual(
      Booking.createBooking({
        offerId: offPython.id,
        slotId: slot.id,
        learnerId: "MEM-102"
      }).ok,
      true
    );

    const r2 = Booking.createBooking({
      offerId: offPython.id,
      slotId: slot.id,
      learnerId: "MEM-103"
    });
    assert.strictEqual(r2.ok, false);
    assert.match(r2.error, /no longer available/i);
    assert.strictEqual(Storage.getMemberById("MEM-103").balance, 10);
  });

  test("6. Booking a fourth active session is rejected", () => {
    const offBootstrap = Storage.getOfferById("OFF-105");
    const offFigma = Storage.getOfferById("OFF-109");
    const offExcel = Storage.getOfferById("OFF-110");
    const offEnglish = Storage.getOfferById("OFF-112");

    assert.strictEqual(
      Booking.createBooking({
        offerId: offBootstrap.id,
        slotId: Storage.getOpenSlots(offBootstrap)[2].id,
        learnerId: "MEM-102"
      }).ok,
      true
    );
    assert.strictEqual(
      Booking.createBooking({
        offerId: offFigma.id,
        slotId: Storage.getOpenSlots(offFigma)[3].id,
        learnerId: "MEM-102"
      }).ok,
      true
    );
    assert.strictEqual(
      Booking.createBooking({
        offerId: offExcel.id,
        slotId: Storage.getOpenSlots(offExcel)[4].id,
        learnerId: "MEM-102"
      }).ok,
      true
    );

    const fourth = Booking.createBooking({
      offerId: offEnglish.id,
      slotId: Storage.getOpenSlots(offEnglish)[5].id,
      learnerId: "MEM-102"
    });
    assert.strictEqual(fourth.ok, false);
    assert.match(fourth.error, /Maximum 3 active bookings/i);
  });

  test("7. Booking an overlapping session is rejected considering duration", () => {
    const tomorrow = Data.toLocalDateStr(Data.addDays(Storage.getNow(), 1));
    const oA = Mentor.createOffer({
      mentorId: "MEM-102",
      title: "Overlap Test A",
      category: "Design",
      difficulty: "Beginner",
      duration: 60,
      creditCost: 2,
      slots: [{ date: tomorrow, time: "10:00" }]
    });
    const oB = Mentor.createOffer({
      mentorId: "MEM-103",
      title: "Overlap Test B",
      category: "Communication",
      difficulty: "Beginner",
      duration: 30,
      creditCost: 2,
      slots: [
        { date: tomorrow, time: "10:30" },
        { date: tomorrow, time: "11:00" }
      ]
    });
    assert.strictEqual(oA.ok, true);
    assert.strictEqual(oB.ok, true);

    assert.strictEqual(
      Booking.createBooking({
        offerId: oA.offer.id,
        slotId: oA.offer.slots[0].id,
        learnerId: "MEM-101"
      }).ok,
      true
    );

    const overlapRes = Booking.createBooking({
      offerId: oB.offer.id,
      slotId: oB.offer.slots[0].id,
      learnerId: "MEM-101"
    });
    assert.strictEqual(overlapRes.ok, false);
    assert.match(overlapRes.error, /overlaps/i);

    const backToBackRes = Booking.createBooking({
      offerId: oB.offer.id,
      slotId: oB.offer.slots[1].id,
      learnerId: "MEM-101"
    });
    assert.strictEqual(backToBackRes.ok, true);
  });

  test("8. Booking a past slot is rejected", () => {
    const offPython = Storage.getOfferById("OFF-101");
    const pastSlot = offPython.slots.find((s) =>
      Storage.isSlotPast(s.date, s.time)
    );
    assert.ok(pastSlot, "Expected a seeded past slot");
    const res = Booking.createBooking({
      offerId: offPython.id,
      slotId: pastSlot.id,
      learnerId: "MEM-102"
    });
    assert.strictEqual(res.ok, false);
    assert.match(res.error, /past/i);
  });

  test("9. Cancelling 5 hours before a 3-credit session refunds 3 credits", () => {
    const offPython = Storage.getOfferById("OFF-101");
    const booked = Booking.createBooking({
      offerId: offPython.id,
      slotId: offPython.slots[1].id,
      learnerId: "MEM-102"
    });
    assert.strictEqual(booked.ok, true);
    assert.strictEqual(Storage.getMemberById("MEM-102").balance, 7);

    const cancelled = Sessions.cancelSession(booked.booking.id, "MEM-102");
    assert.strictEqual(cancelled.ok, true);
    assert.strictEqual(cancelled.refundAmount, 3);
    assert.strictEqual(Storage.getMemberById("MEM-102").balance, 10);
  });

  test("10. Cancelling 1 hour before a 3-credit session refunds 1 credit", () => {
    const offPython = Storage.getOfferById("OFF-101");
    const booked = Booking.createBooking({
      offerId: offPython.id,
      slotId: offPython.slots[0].id,
      learnerId: "MEM-102"
    });
    assert.strictEqual(booked.ok, true);
    assert.strictEqual(Storage.getMemberById("MEM-102").balance, 7);

    const cancelled = Sessions.cancelSession(booked.booking.id, "MEM-102");
    assert.strictEqual(cancelled.ok, true);
    assert.strictEqual(cancelled.refundAmount, 1);
    assert.strictEqual(Storage.getMemberById("MEM-102").balance, 8);
  });

  test("11. Cancelled slot becomes available again", () => {
    const offPython = Storage.getOfferById("OFF-101");
    const slot = Storage.getOpenSlots(offPython)[1];
    const openBefore = Storage.getOpenSlots(offPython).length;

    const booked = Booking.createBooking({
      offerId: offPython.id,
      slotId: slot.id,
      learnerId: "MEM-102"
    });
    assert.strictEqual(booked.ok, true);
    assert.strictEqual(slot.isBooked, true);
    assert.strictEqual(Storage.getOpenSlots(offPython).length, openBefore - 1);

    const cancelled = Sessions.cancelSession(booked.booking.id, "MEM-102");
    assert.strictEqual(cancelled.ok, true);
    assert.strictEqual(slot.isBooked, false);
    assert.strictEqual(slot.bookingId, null);
    assert.strictEqual(Storage.getOpenSlots(offPython).length, openBefore);

    const reCancel = Sessions.cancelSession(booked.booking.id, "MEM-102");
    assert.strictEqual(reCancel.ok, false);
  });

  test("12. Completed sessions cannot be cancelled", () => {
    const res = Sessions.cancelSession("SKL-1001", "MEM-103");
    assert.strictEqual(res.ok, false);
    assert.match(res.error, /completed/i);
  });

  test("13. Mentor cannot complete a session before it starts", () => {
    const offPython = Storage.getOfferById("OFF-101");
    const booked = Booking.createBooking({
      offerId: offPython.id,
      slotId: offPython.slots[1].id,
      learnerId: "MEM-102"
    });
    assert.strictEqual(booked.ok, true);

    const comp = Mentor.completeSession(booked.booking.id, "MEM-101");
    assert.strictEqual(comp.ok, false);
    assert.match(comp.error, /before its starting time/i);
    assert.strictEqual(Storage.getMemberById("MEM-101").balance, 10);
  });

  test("14. Mentor receives credits after completing a session", () => {
    const offPython = Storage.getOfferById("OFF-101");
    const booked = Booking.createBooking({
      offerId: offPython.id,
      slotId: offPython.slots[0].id,
      learnerId: "MEM-102"
    });
    assert.strictEqual(booked.ok, true);

    Storage.advanceTimeHours(2);
    const comp = Mentor.completeSession(booked.booking.id, "MEM-101");
    assert.strictEqual(comp.ok, true);
    assert.strictEqual(comp.earned, 3);
    assert.strictEqual(Storage.getMemberById("MEM-101").balance, 13);

    const compAgain = Mentor.completeSession(booked.booking.id, "MEM-101");
    assert.strictEqual(compAgain.ok, false);
    assert.strictEqual(Storage.getMemberById("MEM-101").balance, 13);
  });

  test("15. Cancelled sessions cannot be completed", () => {
    const offPython = Storage.getOfferById("OFF-101");
    const booked = Booking.createBooking({
      offerId: offPython.id,
      slotId: offPython.slots[0].id,
      learnerId: "MEM-102"
    });
    Sessions.cancelSession(booked.booking.id, "MEM-102");
    Storage.advanceTimeHours(2);

    const comp = Mentor.completeSession(booked.booking.id, "MEM-101");
    assert.strictEqual(comp.ok, false);
    assert.match(comp.error, /cancelled/i);
  });

  test("16. Rating a completed session twice is rejected", () => {
    const offPython = Storage.getOfferById("OFF-101");
    const booked = Booking.createBooking({
      offerId: offPython.id,
      slotId: offPython.slots[0].id,
      learnerId: "MEM-102"
    });
    Storage.advanceTimeHours(2);
    Mentor.completeSession(booked.booking.id, "MEM-101");

    const r1 = Sessions.rateSession({
      bookingId: booked.booking.id,
      learnerId: "MEM-102",
      stars: 4,
      comment: "Great session"
    });
    assert.strictEqual(r1.ok, true);

    const r2 = Sessions.rateSession({
      bookingId: booked.booking.id,
      learnerId: "MEM-102",
      stars: 5,
      comment: "Trying again"
    });
    assert.strictEqual(r2.ok, false);
    assert.match(r2.error, /already rated/i);
  });

  test("17. Average rating updates correctly", () => {
    const offPython = Storage.getOfferById("OFF-101");
    const b1 = Booking.createBooking({
      offerId: offPython.id,
      slotId: offPython.slots[0].id,
      learnerId: "MEM-102"
    });
    const b2 = Booking.createBooking({
      offerId: offPython.id,
      slotId: offPython.slots[1].id,
      learnerId: "MEM-103"
    });
    Storage.advanceTimeHours(6);
    Mentor.completeSession(b1.booking.id, "MEM-101");
    Mentor.completeSession(b2.booking.id, "MEM-101");

    Sessions.rateSession({
      bookingId: b1.booking.id,
      learnerId: "MEM-102",
      stars: 5
    });
    Sessions.rateSession({
      bookingId: b2.booking.id,
      learnerId: "MEM-103",
      stars: 4
    });

    const summary = Storage.getOfferRatingSummary(offPython);
    assert.strictEqual(summary.count, 2);
    assert.strictEqual(summary.average, 4.5);
  });

  test("18. Creating an offer without a time slot is rejected", () => {
    const res = Mentor.createOffer({
      mentorId: "MEM-101",
      title: "Rust Basics",
      category: "Programming",
      difficulty: "Intermediate",
      duration: 60,
      creditCost: 4,
      slots: []
    });
    assert.strictEqual(res.ok, false);
    assert.match(res.error, /time slot/i);
  });

  test("19. Marketplace search, filters and sorting work together", () => {
    const list = Marketplace.getFilteredOffers({
      query: "Sam",
      category: "Web Development",
      difficulty: "Beginner",
      sortBy: "cost_asc"
    });
    assert.strictEqual(list.length, 2);
    assert.strictEqual(list[0].title, "Bootstrap");
    assert.strictEqual(list[1].title, "HTML and CSS");

    const desc = Marketplace.getFilteredOffers({
      query: "",
      category: "all",
      difficulty: "all",
      sortBy: "cost_desc"
    });
    assert.strictEqual(desc[0].creditCost, 5);
  });

  test("20. Refreshing the page preserves all saved data", () => {
    const offPython = Storage.getOfferById("OFF-101");
    const booked = Booking.createBooking({
      offerId: offPython.id,
      slotId: offPython.slots[2].id,
      learnerId: "MEM-102"
    });
    assert.strictEqual(booked.ok, true);
    Storage.setCurrentMember("MEM-102");
    Storage.setRollNumber("2601040026");

    Storage.clearCacheForTests();
    const reloaded = Storage.loadState();

    assert.strictEqual(reloaded.currentMemberId, "MEM-102");
    assert.strictEqual(reloaded.rollNumber, "2601040026");
    assert.strictEqual(Storage.getMemberById("MEM-102").balance, 7);
    assert.ok(reloaded.bookings.some((b) => b.id === booked.booking.id));
  });

  console.log(`\nAll ${passed}/20 verification tests passed!`);
}

runTests();
