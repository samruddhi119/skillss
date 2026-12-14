/* ==========================================================================
   SkillSwap – Centralized State & LocalStorage Persistence Manager
   ========================================================================== */
(function (root) {
  "use strict";

  const STORAGE_KEY = "skillswap_app_state_v1";

  function getDataLib() {
    if (typeof SkillSwapData !== "undefined") return SkillSwapData;
    if (typeof require === "function") return require("./data.js");
    throw new Error("SkillSwapData is not loaded.");
  }

  function getStorageBackend() {
    if (typeof window !== "undefined" && window.localStorage) {
      return window.localStorage;
    }
    if (root && root.__memoryStorage) {
      return root.__memoryStorage;
    }
    const mem = new Map();
    const adapter = {
      getItem: (k) => (mem.has(k) ? mem.get(k) : null),
      setItem: (k, v) => mem.set(k, String(v)),
      removeItem: (k) => mem.delete(k)
    };
    if (root) root.__memoryStorage = adapter;
    return adapter;
  }

  let cachedState = null;

  function loadState() {
    const Data = getDataLib();
    const backend = getStorageBackend();
    const raw = backend.getItem(STORAGE_KEY);
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (
          parsed &&
          Array.isArray(parsed.members) &&
          Array.isArray(parsed.offers) &&
          Array.isArray(parsed.bookings) &&
          Array.isArray(parsed.transactions)
        ) {
          // Ensure enrollment number defaults cleanly if previously placeholder
          if (!parsed.rollNumber || parsed.rollNumber === "[YOUR ROLL NUMBER]") {
            parsed.rollNumber = Data.ROLL_NUMBER_DEFAULT;
          }
          cachedState = parsed;
          return cachedState;
        }
      } catch (_err) {
        // Fall through to fresh seed if corrupted
      }
    }
    cachedState = Data.createInitialSeedData(new Date());
    saveState(cachedState);
    return cachedState;
  }

  function getState() {
    if (!cachedState) {
      return loadState();
    }
    return cachedState;
  }

  function saveState(nextState) {
    const backend = getStorageBackend();
    if (nextState) {
      cachedState = nextState;
    }
    backend.setItem(STORAGE_KEY, JSON.stringify(cachedState));
    return cachedState;
  }

  function resetDemoData() {
    const Data = getDataLib();
    const fresh = Data.createInitialSeedData(new Date());
    cachedState = fresh;
    saveState(fresh);
    return fresh;
  }

  function getNow() {
    const state = getState();
    const offset = Number(state.timeOffsetMs) || 0;
    return new Date(Date.now() + offset);
  }

  function advanceTimeHours(hours) {
    const state = getState();
    state.timeOffsetMs = (Number(state.timeOffsetMs) || 0) + hours * 3600000;
    saveState(state);
    return getNow();
  }

  function resetTimeOffset() {
    const state = getState();
    state.timeOffsetMs = 0;
    saveState(state);
    return getNow();
  }

  function getCurrentMember() {
    const state = getState();
    return (
      state.members.find((m) => m.id === state.currentMemberId) ||
      state.members[0]
    );
  }

  function setCurrentMember(memberId) {
    const state = getState();
    const found = state.members.find((m) => m.id === memberId);
    if (!found) {
      return { ok: false, error: "Selected member does not exist." };
    }
    state.currentMemberId = found.id;
    saveState(state);
    return { ok: true, member: found };
  }

  function getMemberById(memberId) {
    return getState().members.find((m) => m.id === memberId) || null;
  }

  function getOfferById(offerId) {
    return getState().offers.find((o) => o.id === offerId) || null;
  }

  function setRollNumber(rollStr) {
    const cleaned = String(rollStr || "").trim();
    if (!cleaned) {
      return { ok: false, error: "Enrollment number cannot be empty." };
    }
    const state = getState();
    state.rollNumber = cleaned;
    saveState(state);
    return { ok: true, rollNumber: cleaned };
  }

  function isSlotPast(dateStr, timeStr) {
    const Data = getDataLib();
    const slotDt = Data.parseDateTime(dateStr, timeStr);
    return slotDt.getTime() <= getNow().getTime();
  }

  function getOpenSlots(offer) {
    const Data = getDataLib();
    if (!offer || !Array.isArray(offer.slots)) return [];
    return offer.slots
      .filter((s) => !s.isBooked && !isSlotPast(s.date, s.time))
      .sort(
        (a, b) =>
          Data.parseDateTime(a.date, a.time).getTime() -
          Data.parseDateTime(b.date, b.time).getTime()
      );
  }

  function getOfferRatingSummary(offer) {
    const ratings = Array.isArray(offer && offer.ratings) ? offer.ratings : [];
    if (ratings.length === 0) {
      return { average: 0, count: 0, display: "New" };
    }
    const sum = ratings.reduce((acc, r) => acc + Number(r.stars || 0), 0);
    const avg = Math.round((sum / ratings.length) * 10) / 10;
    return {
      average: avg,
      count: ratings.length,
      display: avg.toFixed(1)
    };
  }

  function generateUniqueId(prefix, counterField, existingList) {
    const state = getState();
    const existingSet = new Set((existingList || []).map((item) => item.id));
    let num = Number(state[counterField]) || 1001;
    let candidate = `${prefix}-${num}`;
    while (existingSet.has(candidate)) {
      num += 1;
      candidate = `${prefix}-${num}`;
    }
    state[counterField] = num + 1;
    return candidate;
  }

  function clearCacheForTests() {
    cachedState = null;
  }

  const exported = {
    STORAGE_KEY,
    loadState,
    getState,
    saveState,
    resetDemoData,
    getNow,
    advanceTimeHours,
    resetTimeOffset,
    getCurrentMember,
    setCurrentMember,
    getMemberById,
    getOfferById,
    setRollNumber,
    isSlotPast,
    getOpenSlots,
    getOfferRatingSummary,
    generateUniqueId,
    clearCacheForTests
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  if (root) {
    root.SkillSwapStorage = exported;
  }
})(typeof window !== "undefined" ? window : globalThis);
