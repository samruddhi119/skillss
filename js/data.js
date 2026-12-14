/* ==========================================================================
   SkillSwap – Seed Data, Constants & Date/Format Helpers
   ========================================================================== */
(function (root) {
  "use strict";

  const ROLL_NUMBER_DEFAULT = "2601040026";

  const CATEGORIES = [
    "Programming",
    "Web Development",
    "Design",
    "UI/UX",
    "Data & Analytics",
    "Communication"
  ];

  const DIFFICULTIES = ["Beginner", "Intermediate", "Advanced"];

  const DURATIONS = [30, 60];

  function pad2(n) {
    return String(n).padStart(2, "0");
  }

  function toLocalDateStr(dateObj) {
    return (
      dateObj.getFullYear() +
      "-" +
      pad2(dateObj.getMonth() + 1) +
      "-" +
      pad2(dateObj.getDate())
    );
  }

  function toLocalTimeStr(dateObj) {
    return pad2(dateObj.getHours()) + ":" + pad2(dateObj.getMinutes());
  }

  function addDays(dateObj, days) {
    const copy = new Date(dateObj.getTime());
    copy.setDate(copy.getDate() + days);
    return copy;
  }

  function addMinutes(dateObj, minutes) {
    return new Date(dateObj.getTime() + minutes * 60000);
  }

  function parseDateTime(dateStr, timeStr) {
    const [y, m, d] = String(dateStr).split("-").map(Number);
    const [hh, mm] = String(timeStr).split(":").map(Number);
    return new Date(y, (m || 1) - 1, d || 1, hh || 0, mm || 0, 0, 0);
  }

  function formatDisplayDate(dateStr) {
    const dt = parseDateTime(dateStr, "12:00");
    return dt.toLocaleDateString(undefined, {
      weekday: "short",
      month: "short",
      day: "numeric"
    });
  }

  function formatDisplayTime(timeStr) {
    const [hh, mm] = String(timeStr).split(":").map(Number);
    const dt = new Date(2026, 0, 1, hh || 0, mm || 0);
    return dt.toLocaleTimeString(undefined, {
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function formatDateTimeStamp(isoStr) {
    const dt = new Date(isoStr);
    if (Number.isNaN(dt.getTime())) return isoStr;
    return dt.toLocaleString(undefined, {
      month: "short",
      day: "numeric",
      hour: "numeric",
      minute: "2-digit"
    });
  }

  function escapeHtml(str) {
    return String(str == null ? "" : str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function buildDynamicSlots(offerId, nowDate, includeSampleSlots = true) {
    if (!includeSampleSlots) {
      const yesterday = addDays(nowDate, -1);
      return [
        {
          id: `SLT-${offerId}-PAST`,
          date: toLocalDateStr(yesterday),
          time: "10:00",
          isBooked: false,
          bookingId: null
        }
      ];
    }

    const soon75 = addMinutes(nowDate, 75);
    const later5h = addMinutes(nowDate, 300);
    const day1 = addDays(nowDate, 1);
    const day2 = addDays(nowDate, 2);
    const day4 = addDays(nowDate, 4);
    const day6 = addDays(nowDate, 6);
    const yesterday = addDays(nowDate, -1);

    return [
      {
        id: `SLT-${offerId}-1`,
        date: toLocalDateStr(soon75),
        time: toLocalTimeStr(soon75),
        isBooked: false,
        bookingId: null
      },
      {
        id: `SLT-${offerId}-2`,
        date: toLocalDateStr(later5h),
        time: toLocalTimeStr(later5h),
        isBooked: false,
        bookingId: null
      },
      {
        id: `SLT-${offerId}-3`,
        date: toLocalDateStr(day1),
        time: "11:00",
        isBooked: false,
        bookingId: null
      },
      {
        id: `SLT-${offerId}-4`,
        date: toLocalDateStr(day2),
        time: "15:30",
        isBooked: false,
        bookingId: null
      },
      {
        id: `SLT-${offerId}-5`,
        date: toLocalDateStr(day4),
        time: "18:00",
        isBooked: false,
        bookingId: null
      },
      {
        id: `SLT-${offerId}-6`,
        date: toLocalDateStr(day6),
        time: "10:30",
        isBooked: false,
        bookingId: null
      },
      {
        id: `SLT-${offerId}-PAST`,
        date: toLocalDateStr(yesterday),
        time: "09:30",
        isBooked: false,
        bookingId: null
      }
    ];
  }

  function createInitialSeedData(referenceNow) {
    const now = referenceNow ? new Date(referenceNow.getTime()) : new Date();
    const yesterday = addDays(now, -1);
    const twoDaysAgo = addDays(now, -2);

    const members = [
      {
        id: "MEM-101",
        name: "Sam",
        fullName: "Sam Verma",
        department: "Computer Science & Engineering",
        year: "3rd Year",
        bio: "Full-stack student developer who loves teaching Python, Java OOP, and responsive frontends.",
        avatarColor: "#2563eb",
        initials: "SV",
        skillsToTeach: [
          "Python Programming",
          "Java Programming",
          "HTML and CSS",
          "JavaScript",
          "Bootstrap"
        ],
        startingCredits: 10,
        balance: 10
      },
      {
        id: "MEM-102",
        name: "Rahul",
        fullName: "Rahul Mehta",
        department: "Visual Communication",
        year: "3rd Year",
        bio: "Visual designer focusing on brand systems, poster composition, and Adobe Photoshop workflows.",
        avatarColor: "#7c3aed",
        initials: "RM",
        skillsToTeach: ["Graphic Design", "Photoshop"],
        startingCredits: 10,
        balance: 10
      },
      {
        id: "MEM-103",
        name: "Priya",
        fullName: "Priya Nair",
        department: "English & Liberal Studies",
        year: "2nd Year",
        bio: "Debate society captain helping peers sharpen spoken English, clarity, and presentation confidence.",
        avatarColor: "#db2777",
        initials: "PN",
        skillsToTeach: ["English Communication", "Academic Presentation & Pitching"],
        startingCredits: 10,
        balance: 10
      },
      {
        id: "MEM-104",
        name: "Arjun",
        fullName: "Arjun Patel",
        department: "Business Analytics",
        year: "4th Year",
        bio: "Spreadsheet power-user teaching Excel formulas, pivot tables, and exploratory data analysis.",
        avatarColor: "#059669",
        initials: "AP",
        skillsToTeach: ["Microsoft Excel", "Data Analysis"],
        startingCredits: 10,
        balance: 10
      },
      {
        id: "MEM-105",
        name: "Neha",
        fullName: "Neha Kapoor",
        department: "Human-Centered Design",
        year: "3rd Year",
        bio: "Product design lead mentoring students in wireframing, design systems, and Figma prototyping.",
        avatarColor: "#4f46e5",
        initials: "NK",
        skillsToTeach: ["UI/UX Design", "Figma"],
        startingCredits: 10,
        balance: 10
      }
    ];

    const offerDefinitions = [
      {
        id: "OFF-101",
        mentorId: "MEM-101",
        title: "Python Programming",
        category: "Programming",
        difficulty: "Beginner",
        duration: 60,
        creditCost: 3,
        description:
          "Master Python fundamentals: variables, loops, functions, lists, dictionaries, and hands-on problem solving.",
        bookable: true
      },
      {
        id: "OFF-102",
        mentorId: "MEM-101",
        title: "Java Programming",
        category: "Programming",
        difficulty: "Intermediate",
        duration: 60,
        creditCost: 4,
        description:
          "Deep dive into object-oriented programming in Java, collections, exception handling, and clean class design.",
        bookable: true
      },
      {
        id: "OFF-103",
        mentorId: "MEM-101",
        title: "HTML and CSS",
        category: "Web Development",
        difficulty: "Beginner",
        duration: 30,
        creditCost: 2,
        description:
          "Build semantic HTML5 page layouts and modern Flexbox/Grid CSS styling from scratch.",
        bookable: true
      },
      {
        id: "OFF-104",
        mentorId: "MEM-101",
        title: "JavaScript",
        category: "Web Development",
        difficulty: "Intermediate",
        duration: 60,
        creditCost: 4,
        description:
          "Learn ES6+ syntax, DOM manipulation, events, fetch API basics, and clean modular JavaScript.",
        bookable: true
      },
      {
        id: "OFF-105",
        mentorId: "MEM-101",
        title: "Bootstrap",
        category: "Web Development",
        difficulty: "Beginner",
        duration: 30,
        creditCost: 1,
        description:
          "Quickly assemble responsive grids, cards, navbars, and modals using Bootstrap 5 utility classes.",
        bookable: true
      },
      {
        id: "OFF-106",
        mentorId: "MEM-102",
        title: "Graphic Design",
        category: "Design",
        difficulty: "Beginner",
        duration: 60,
        creditCost: 3,
        description:
          "Understand color theory, typography pairing, visual hierarchy, and layout balance for student projects.",
        bookable: true
      },
      {
        id: "OFF-107",
        mentorId: "MEM-102",
        title: "Photoshop",
        category: "Design",
        difficulty: "Intermediate",
        duration: 60,
        creditCost: 4,
        description:
          "Hands-on layer masking, retouching, blending modes, and exporting crisp social/portfolio visuals.",
        bookable: true
      },
      {
        id: "OFF-108",
        mentorId: "MEM-105",
        title: "UI/UX Design",
        category: "UI/UX",
        difficulty: "Intermediate",
        duration: 60,
        creditCost: 4,
        description:
          "Learn user flows, wireframing, usability heuristics, and designing accessible interfaces.",
        bookable: true
      },
      {
        id: "OFF-109",
        mentorId: "MEM-105",
        title: "Figma",
        category: "UI/UX",
        difficulty: "Beginner",
        duration: 30,
        creditCost: 2,
        description:
          "Start using Auto Layout, reusable components, variants, and clickable prototypes in Figma.",
        bookable: true
      },
      {
        id: "OFF-110",
        mentorId: "MEM-104",
        title: "Microsoft Excel",
        category: "Data & Analytics",
        difficulty: "Beginner",
        duration: 30,
        creditCost: 2,
        description:
          "Essential Excel shortcuts, XLOOKUP/VLOOKUP, conditional formatting, and summary pivot tables.",
        bookable: true
      },
      {
        id: "OFF-111",
        mentorId: "MEM-104",
        title: "Data Analysis",
        category: "Data & Analytics",
        difficulty: "Advanced",
        duration: 60,
        creditCost: 5,
        description:
          "Clean messy datasets, uncover trends, and build decision-ready analytical charts and insights.",
        bookable: true
      },
      {
        id: "OFF-112",
        mentorId: "MEM-103",
        title: "English Communication",
        category: "Communication",
        difficulty: "Beginner",
        duration: 30,
        creditCost: 2,
        description:
          "Improve spoken fluency, confidence in group discussions, and clear academic email writing.",
        bookable: true
      },
      {
        id: "OFF-113",
        mentorId: "MEM-103",
        title: "Academic Presentation & Pitching",
        category: "Communication",
        difficulty: "Advanced",
        duration: 60,
        creditCost: 3,
        description:
          "Structure persuasive project demos, handle Q&A calmly, and polish your slide storytelling.",
        bookable: false
      }
    ];

    const offers = offerDefinitions.map((def, idx) => ({
      id: def.id,
      mentorId: def.mentorId,
      title: def.title,
      category: def.category,
      difficulty: def.difficulty,
      duration: def.duration,
      creditCost: def.creditCost,
      description: def.description,
      slots: buildDynamicSlots(def.id, now, def.bookable),
      ratings: [],
      createdAt: addDays(now, -(14 - idx)).toISOString()
    }));

    const bookings = [
      {
        id: "SKL-1001",
        offerId: "OFF-110",
        slotId: "SLT-SEED-1001",
        learnerId: "MEM-103",
        mentorId: "MEM-104",
        skillTitle: "Microsoft Excel",
        date: toLocalDateStr(twoDaysAgo),
        time: "14:00",
        duration: 30,
        creditCost: 2,
        status: "Completed",
        createdAt: addDays(now, -3).toISOString(),
        cancelledAt: null,
        refundAmount: 0,
        completedAt: twoDaysAgo.toISOString(),
        ratingId: "RAT-301"
      },
      {
        id: "SKL-1002",
        offerId: "OFF-112",
        slotId: "SLT-SEED-1002",
        learnerId: "MEM-104",
        mentorId: "MEM-103",
        skillTitle: "English Communication",
        date: toLocalDateStr(yesterday),
        time: "16:00",
        duration: 30,
        creditCost: 2,
        status: "Completed",
        createdAt: addDays(now, -2).toISOString(),
        cancelledAt: null,
        refundAmount: 0,
        completedAt: yesterday.toISOString(),
        ratingId: "RAT-302"
      }
    ];

    const excelOffer = offers.find((o) => o.id === "OFF-110");
    if (excelOffer) {
      excelOffer.ratings.push({
        id: "RAT-301",
        bookingId: "SKL-1001",
        learnerId: "MEM-103",
        stars: 5,
        comment: "Super clear walkthrough of XLOOKUP and pivot tables!",
        createdAt: twoDaysAgo.toISOString()
      });
    }
    const engOffer = offers.find((o) => o.id === "OFF-112");
    if (engOffer) {
      engOffer.ratings.push({
        id: "RAT-302",
        bookingId: "SKL-1002",
        learnerId: "MEM-104",
        stars: 5,
        comment: "Very encouraging practice session with practical speaking tips.",
        createdAt: yesterday.toISOString()
      });
    }

    const transactions = [
      {
        id: "TXN-5001",
        memberId: "MEM-101",
        type: "Initial credit",
        description: "Starting time-credit allocation for Sam",
        bookingId: null,
        amount: 10,
        balanceAfter: 10,
        createdAt: addDays(now, -7).toISOString()
      },
      {
        id: "TXN-5002",
        memberId: "MEM-102",
        type: "Initial credit",
        description: "Starting time-credit allocation for Rahul",
        bookingId: null,
        amount: 10,
        balanceAfter: 10,
        createdAt: addDays(now, -7).toISOString()
      },
      {
        id: "TXN-5003",
        memberId: "MEM-103",
        type: "Initial credit",
        description: "Starting time-credit allocation for Priya",
        bookingId: null,
        amount: 10,
        balanceAfter: 10,
        createdAt: addDays(now, -7).toISOString()
      },
      {
        id: "TXN-5004",
        memberId: "MEM-104",
        type: "Initial credit",
        description: "Starting time-credit allocation for Arjun",
        bookingId: null,
        amount: 10,
        balanceAfter: 10,
        createdAt: addDays(now, -7).toISOString()
      },
      {
        id: "TXN-5005",
        memberId: "MEM-105",
        type: "Initial credit",
        description: "Starting time-credit allocation for Neha",
        bookingId: null,
        amount: 10,
        balanceAfter: 10,
        createdAt: addDays(now, -7).toISOString()
      },
      {
        id: "TXN-5006",
        memberId: "MEM-103",
        type: "Booking deduction",
        description: "Booked session: Microsoft Excel",
        bookingId: "SKL-1001",
        amount: -2,
        balanceAfter: 8,
        createdAt: addDays(now, -3).toISOString()
      },
      {
        id: "TXN-5007",
        memberId: "MEM-104",
        type: "Teaching earnings",
        description: "Taught session: Microsoft Excel",
        bookingId: "SKL-1001",
        amount: 2,
        balanceAfter: 12,
        createdAt: twoDaysAgo.toISOString()
      },
      {
        id: "TXN-5008",
        memberId: "MEM-104",
        type: "Booking deduction",
        description: "Booked session: English Communication",
        bookingId: "SKL-1002",
        amount: -2,
        balanceAfter: 10,
        createdAt: addDays(now, -2).toISOString()
      },
      {
        id: "TXN-5009",
        memberId: "MEM-103",
        type: "Teaching earnings",
        description: "Taught session: English Communication",
        bookingId: "SKL-1002",
        amount: 2,
        balanceAfter: 10,
        createdAt: yesterday.toISOString()
      }
    ];

    return {
      version: 1,
      rollNumber: ROLL_NUMBER_DEFAULT,
      currentMemberId: "MEM-101",
      timeOffsetMs: 0,
      nextBookingNumber: 1003,
      nextTransactionNumber: 5010,
      nextOfferNumber: 114,
      nextRatingNumber: 303,
      members,
      offers,
      bookings,
      transactions
    };
  }

  const exported = {
    ROLL_NUMBER_DEFAULT,
    CATEGORIES,
    DIFFICULTIES,
    DURATIONS,
    toLocalDateStr,
    toLocalTimeStr,
    addDays,
    addMinutes,
    parseDateTime,
    formatDisplayDate,
    formatDisplayTime,
    formatDateTimeStamp,
    escapeHtml,
    createInitialSeedData
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = exported;
  }
  if (root) {
    root.SkillSwapData = exported;
  }
})(typeof window !== "undefined" ? window : globalThis);
