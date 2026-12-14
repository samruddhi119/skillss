# SkillSwap – Peer Skill Exchange & Time-Credit Platform

**Enrollment Number:** `2601040026`

SkillSwap is a responsive, client-side student web application where students teach skills to peers and learn new skills using **time credits** instead of money. Every credit movement is recorded in an immutable ledger backed by browser `localStorage`.

---

## 1. Technologies Used

- **HTML5** – Semantic structure and accessible layout (`index.html`)
- **CSS3** – Custom SaaS/fintech-inspired design system (`css/styles.css`)
- **Bootstrap 5 (5.3.3)** – Responsive grid, modals, toasts, offcanvas sidebar, and tables
- **Bootstrap Icons (1.11.3)** – Crisp vector iconography
- **Vanilla JavaScript (ES6+)** – Modular application logic with zero frontend frameworks
- **Browser `localStorage`** – Persistent client-side storage for members, wallet ledgers, offers, bookings, and ratings

---

## 2. Folder Structure

```text
skillswap/
├── index.html             # App shell, navigation, modals, and toast container
├── css/
│   └── styles.css         # Custom blue/purple/white design system & responsive styles
├── js/
│   ├── data.js            # Demo members, 13 skill offers, slot generator & date helpers
│   ├── storage.js         # Centralized state & LocalStorage persistence manager
│   ├── wallet.js          # Ledger writer, balance verification & Wallet view
│   ├── booking.js         # 6-rule booking validation engine & booking creation
│   ├── marketplace.js     # Live search, category/difficulty filters, sorting & booking modal
│   ├── sessions.js        # Learner sessions, cancellation refunds & 1–5 star ratings
│   ├── mentor.js          # Create Skill Offer form & Mentor booking completion
│   └── app.js             # Main controller, Dashboard view, member switcher & UI events
├── tests/
│   └── verify_logic.js    # Automated Node verification suite for all 20 scenarios
└── README.md              # Project documentation & deployment guide
```

---

## 3. How to Run Locally

```bash
cd /Users/samruddhi/Downloads/skillswap
python3 -m http.server 5500 --bind 127.0.0.1
```
Open `http://127.0.0.1:5500` or `http://localhost:5500` in your browser.

### Running Automated Logic Tests
```bash
node tests/verify_logic.js
```

---

## 4. How the Time-Credit System Works

1. **Starting Balance:** Every demo student starts with **10 credits** (`Initial credit: +10`).
2. **Booking Escrow:** Credits (`1–5`) are deducted immediately upon booking (`Booking deduction`) and held until completion.
3. **Teaching Earnings:** Once the session's scheduled start time arrives, the mentor marks the session **Completed** in **Mentor Desk** to receive `+cost` (`Teaching earnings`).
4. **Cancellation & Refund Policy:**
   - **Cancelled ≥ 2 hours before start:** **100% refund** (`creditCost`).
   - **Cancelled < 2 hours before start:** **50% refund rounded down** (`Math.floor(creditCost / 2)`).
   - Cancelled slots immediately reopen in the Marketplace.
5. **Booking Validations:** Blocks booking your own skill, booked slots, past slots, >3 active bookings, overlapping durations, and insufficient credits before mutating any state.

---

## 5. Deployment Instructions (Free Static Hosting)

- **Vercel:** Run `vercel` inside `/Users/samruddhi/Downloads/skillswap` (static site, output directory `.`).
- **Netlify:** Drag and drop the `skillswap` folder into [app.netlify.com/drop](https://app.netlify.com/drop).
- **GitHub Pages:** Push to GitHub and enable **Settings → Pages → Deploy from branch (`main`, `/ (root)`)**.
