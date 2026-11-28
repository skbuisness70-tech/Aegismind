# AegisMind — Cognitive-Behavioral Anti-Coercion Shield

> **"Jab fear logic ko override kar de, tab security ko sochne ka space dena chahiye."**
> **Team:** Code Titans · **Domain:** Digital Trust, FinTech Security & Privacy-by-Design

AegisMind ek **consent-first cognitive-behavioral security layer** hai jo UPI aur banking transactions ke exact point par human stress aur coercion (jabardasti / dhamki) ke signals detect karta hai. Traditional fraud systems sirf *identity* (password, OTP, trusted device) verify karte hain—par AegisMind **user ke intent aur mental state** ka real-time human-risk signal add karta hai taaki Digital Arrest, Sextortion aur urgent extortion scams mein paisa move hone se pehle hi safety net active ho sake.

---

## 1. Concept — AegisMind Kya Hai aur Kaise Kaam Karta Hai?

### Psychological Security Gap (Real Problem)
Aaj ke sabse dangerous financial scams (**Digital Arrest**, **Sextortion**, **Urgent CEO Wire Fraud**) mein attacker password crack nahi karta—woh **real user aur uske trusted phone** ko hi apna weapon bana leta hai:

- **Valid Auth, Coerced Intent:** Victim khud apna device unlock karta hai, genuine OTP aur UPI PIN enter karta hai, aur apna bank app use karta hai—isliye normal bank fraud filters ko lagta hai ki sab kuch normal hai.
- **Urgency & Panic Trap:** Scammer live call par extreme fear create karta hai (*"Abhi transfer karo warna arrest warrant issue ho jayega"*), jisse user bina soche high-value transfer kar deta hai.
- **Core Insight:** *Ek transaction technically 100% authenticated ho sakta hai, jabki uske peeche baitha insaan severe psychological pressure mein ho.*

### 3-Step Working Loop: Observe → Assess → Intervene

```
┌──────────────────────────────────────────────────────────────────────────┐
│                      Browser Client (React + Vite)                       │
│                                                                          │
│  [1. OBSERVE: Opt-In Sensors] ──(Numeric Deltas Only)──▶ [Live Workbench]│
│   • Typing rhythm & backspace ratio                      • Payment Sim   │
│   • Pointer jitter & hesitation loops                    • CRS Waveform  │
│   • Tab switches & call metadata flag                    • Danger Pulse  │
│                                                          • 10-Session    │
│  [Web Crypto AES-256-GCM Vault]                            Sparkline     │
│   • Encrypts Personal Baseline locally (256-bit + 96-bit IV)             │
└──────────────────────────────────┬───────────────────────────────────────┘
                                   │ POST /api/risk/assess (Zod Strict)
                                   ▼
┌──────────────────────────────────────────────────────────────────────────┐
│                 Backend Risk Engine (Express + Node Crypto)              │
│                                                                          │
│  [2. ASSESS: Multi-Signal CRS Engine (0–100) + Partner Policy Weights]   │
│       │                                                                  │
│       ▼                                                                  │
│  [3. INTERVENE + Tamper-Evident Ledger (SHA-256 Chain + HMAC-SHA256)]    │
└──────────────────────────────────────────────────────────────────────────┘
```

1. **Observe (Consent-First Signals):** User ki permission se 3 lightweight channels track hote hain—**Touch & Typing Dynamics** (keystroke flight time, hold duration, backspace rate), **Navigation Patterns** (hesitation loops, cursor velocity jitter, field hopping), aur **Permissioned Session Context** (tab switching, active unknown call boolean flag, new payee & amount anomaly).
2. **Assess (Coercion Risk Score — CRS):** Backend Risk Engine live numeric telemetry ko user ke **encrypted personal baseline** se compare karke **0–100 CRS** aur **Confidence %** compute karta hai. **Multi-Signal Safeguard** ensure karta hai ki koi single metric akele lock trigger na kare—kam se kam 2 independent signal groups elevated hone chahiye.
3. **Intervene (Protective, Non-Punitive Action):** *"High-risk response ek signal hai, verdict nahi."*

| CRS Range (Configurable) | Risk Tier | Automated Action | User Experience |
| :--- | :--- | :--- | :--- |
| **0 – 34** | **Low** | **Silent Monitor** | Payment smoothly authorize hota hai aur signed audit ledger mein record hota hai. |
| **35 – 69** | **Medium** | **Soft Warning** | 10-second ka calm-check prompt exact stress reasons dikhata hai; user cancel ya consciously proceed kar sakta hai. |
| **70 – 100** | **High** | **Cool-Down Shield** | Configurable cool-down timer (default **15 minutes**) urgency todne ke liye pause lagata hai, saath mein **Cancel & Protect Funds** aur transparent **Safe Appeal** milta hai. |

---

## 2. Live Hackathon Demo Script (Step-by-Step Walkthrough)

Presentation ke dauran ye exact 3-minute walkthrough follow karein taaki teachers aur judges simulator, real-time analytics, aur security proofs sab live dekh sakein:

### Step 1 (0:00 – 0:45) | Live Telemetry & Baseline Calibration
1. **Start on Live Workbench:** Explain karein ki left pane ek realistic **UPI/IMPS/NEFT Payment Simulator** hai aur right pane **Real-Time CRS Analytics Console** hai jo har **850ms** mein update hota hai.
2. **Test Live Sensors:** **Live Sensors** preset active rakhein aur *Transfer Note* box mein calmly type karein—right side par CRS Low (green) zone mein steady dikhega. Ab fast, erratic typing + multiple `Backspace` press karke dikhayein ki **Typing Cadence Deviation** aur **Error & Backspace Surge** bars live jump karte hain.
3. **Calibrate Personal Baseline:** Top bar par **Calibrate Baseline** click karke dikhayein ki koi bhi judge 10 seconds mein apna normal sentence type karke apna personal AES-256 encrypted baseline bana sakta hai.

### Step 2 (0:45 – 1:45) | Scam Scenario, Danger Pulse & Cool-Down Shield
1. **Inject Coercion Scenario:** Scenario bar mein **Digital Arrest** par click karein.
2. **Show Visual Feedback:** Turant point out karein:
   - Right panel mein **CRS score High threshold (≥ 70)** cross kar gaya aur streaming waveform red zone mein spike ho gaya.
   - Main workbench container par **crimson danger pulse animation** aur **High-Risk Coercion Threshold Exceeded** banner active ho gaya jo CRS badhne ke saath intensify hota hai.
3. **Authorize & Trigger Shield:** Demo UPI PIN mein koi bhi 4–6 digits daalein (note: kabhi store nahi hota) aur **Authorize ₹85,000** click karein.
4. **Walk Through Cool-Down & Agency:**
   - **15-Minute Cool-Down Shield** dikhayein aur **Demo Fast-Forward** toggle karke timer speed dikhayein.
   - **Safe Appeal / Verify** open karke batayein ki genuine urgency mein user Trusted Contact code (**`482910`**) se apni agency rakh sakta hai.
   - Phir **Cancel & Protect Funds** click karein aur neeche **Prevented Coercion Loss (₹)**, **Sessions Assessed Sparkline**, aur **Trend Indicator Icon** (hover karke stabilization explanation) ko live update hote dikhayein.

### Step 3 (1:45 – 2:30) | Privacy & AES-256-GCM Vault Proof
1. Sidebar se **Privacy & Vault** kholein.
2. Live **AES-256-GCM ciphertext**, random **96-bit IV**, aur **Key Fingerprint** dikhayein.
3. **Rotate 256-Bit Key** click karke live naya ciphertext generate hote dikhayein, aur **Inspect Decrypted Vector** click karke dikhayein ki stored data sirf numeric rhythm numbers hain—zero text ya PIN.
4. Kisi ek sensor permission ko `PAUSED` toggle karke user-controlled consent demonstrate karein.

### Step 4 (2:30 – 3:00) | Tamper-Evident Ledger Attack & Policy Tuning
1. Sidebar se **Audit Ledger** kholein aur kisi bhi row par **Inspect** click karke `Previous Hash`, `Current Entry SHA-256`, aur `Server HMAC-SHA256` dikhayein.
2. **Simulate Tamper Attack** button click karein (ek entry ka CRS aur amount secretly alter hota hai) → red **Tampering Detected** banner turant **Expected vs Stored SHA-256 mismatch** highlight karega!
3. **Restore Clean Chain** click karke chain ko wapas verified intact state mein laayein.
4. *(Optional Bonus)* **Partner Policy** tab mein High threshold ya signal weights adjust karke historical impact preview dikhayein, ya Workbench ke `Sessions Assessed` card mein inline **`Reset Stats` → `Confirm`** use karke agle judge ke liye fresh demo start karein.

### Quick Demo Cheat Sheet
- **Trusted Contact Safe Appeal Code:** `482910`
- **Demo UPI PIN:** Koi bhi 4–6 digits (sirf timing capture hoti hai, digits kabhi read/store nahi hote)
- **Fresh Demo Without Page Refresh:** `Sessions Assessed` card → `Reset Stats` → `Confirm` (aur wapas laane ke liye `Restore Demo`)

---

## 3. Security Proof — Data Safe Kaise Rehta Hai?

AegisMind sirf UI mockup nahi hai—isme real cryptographic aur API-level safeguards built-in hain jinhe judges live verify kar sakte hain:

### A. On-Device AES-256-GCM Privacy Vault
- **Real Web Crypto API:** Behavioral baseline browser ke native `window.crypto.subtle` engine se **256-bit `AES-GCM`** key aur har encryption par fresh random **96-bit Initialization Vector (IV)** ke saath encrypt hota hai.
- **Key Lifecycle Controls:** User kisi bhi waqt **Rotate 256-Bit Key** (fresh key + new IV se re-encrypt) ya **Cryptographic Erase** (key aur ciphertext overwrite + delete — *Right to be Forgotten*) execute kar sakta hai.
- **Zero Raw Data Retention:** Decrypted baseline aur network payload mein sirf statistical numbers (`avgFlightTimeMs`, `avgHoldTimeMs`, `backspaceRatio`, `pointerJitterIndex`, boolean flags) hote hain. Raw keystrokes, UPI PIN, aur call audio structurally excluded hain.

### B. Tamper-Evident Audit Ledger (SHA-256 Chain + Server HMAC-SHA256)
- **Hash Chaining:** Har transaction audit entry apna canonical payload + pichle block ka `prevHash` combine karke **SHA-256** se hash karti hai (genesis block `0000...` se start hokar).
- **Server-Only HMAC Signing:** Har entry hash server-only secret key (`process.env.AEGIS_HMAC_SECRET` with ephemeral `crypto.randomBytes(32)` fallback—kabhi client bundle mein expose nahi hota) se **HMAC-SHA256** sign hota hai aur constant-time `crypto.timingSafeEqual` se verify hota hai.
- **Live Proof:** **Simulate Tamper Attack** feature judges ko real time mein dikhata hai ki ek single value badalne par chain verification turant broken record ID aur hash mismatch pakad leta hai.

### C. Privacy-Preserving Behavioral Analytics & API Hardening
- **Strict Zero-Raw-Data Validator:** Backend `/api/*` routes par **Zod `.strict()` schemas** lage hain—agar koi client ya attacker extra raw text/PIN fields bhejta hai toh server turant `HTTP 400` se reject karta hai.
- **Abuse & Browser Protection:** In-memory sliding-window **rate limiter (240 req/min)**, `32kb` JSON payload cap, aur strict security headers (`X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`, `Permissions-Policy: microphone=(), camera=(), geolocation=()`) active hain.
- **Stabilization Analytics:** Live streaming CRS waveform, last-10-sessions sparkline, aur automated trend indicator (earlier vs. recent CRS average delta) judges ko measurable shield impact aur false-positive appeal metrics clearly dikhate hain.

---

## 4. Viva Q&A — Judges & Teachers Ke Tough Questions Ke Answers

**Q1. Kya ye app ek keylogger ki tarah user ke passwords ya UPI PIN record kar raha hai?**
> **Answer:** Bilkul nahi Sir/Ma'am. Keylogger typed characters capture karta hai, jabki AegisMind `event.key` text ko kabhi store ya transmit nahi karta—sirf `performance.now()` se millisecond timing gaps (flight time, hold time) aur Backspace count ratio calculate hota hai. Upar se backend par Zod `.strict()` schema laga hai jo kisi bhi unexpected ya raw text field ko `HTTP 400` par turant block kar deta hai.

**Q2. Agar koi user genuinely jaldi mein ho ya anxious ho, toh kya false positive se uska urgent payment atak jayega?**
> **Answer:** False positives control karne ke liye humne 3 layers rakhi hain: (1) **Personal Baseline Comparison** — har user apni khud ki encrypted typing cadence se compare hota hai, (2) **Multi-Signal Rule** — koi ek signal akele High cool-down trigger nahi kar sakta, aur (3) **Transparent Safe Appeal** — High risk par bhi permanent block nahi hota; user Trusted Contact code (`482910`) ya calm verification se transfer release kar sakta hai.

**Q3. 15-minute ka Cool-Down timer Digital Arrest jaise scams ko kaise rokta hai?**
> **Answer:** Digital Arrest aur sextortion scams psychology par chalte hain—scammer continuous panic aur urgency banakar victim ko sochne ka mauka nahi deta. 15-minute ka cool-down us psychological momentum ko break karta hai, user ko call cut karke family ya bank se verify karne ka space deta hai, aur irreversible financial loss bacha leta hai.

**Q4. Client-side AES-256-GCM encryption kyun use ki gayi hai, plain localStorage kyun nahi?**
> **Answer:** Behavioral baseline vectors sensitive biometric-style patterns hote hain. Plain localStorage mein koi bhi local inspection ya script unhe read kar sakta hai. Browser-native Web Crypto `AES-GCM` (256-bit key + har write par unique 96-bit IV) ensure karta hai ki baseline at rest encrypted rahe, aur user ko **Key Rotation** aur **Cryptographic Erase** ka full control mile.

**Q5. Audit Ledger mein SHA-256 Hash Chain aur HMAC-SHA256 dono kyun lagaye hain?**
> **Answer:** **SHA-256 Hash Chain** ensure karta hai ki agar kisi ne purane record mein ₹1 ya CRS score change kiya toh aage ki poori chain ka link toot jaye. Aur **Server HMAC-SHA256** ensure karta hai ki koi attacker poore chain ko khud se recompute bhi na kar sake kyunki signing key sirf backend server memory mein rehti hai.

**Q6. Kya demo mein real behavioral telemetry chal rahi hai ya sirf simulated presets?**
> **Answer:** Dono seamlessly work karte hain. **Live Sensors** mode mein real keystroke flight time, hold time, backspace surge, cursor jitter, aur tab switches live measure hote hain. Saath hi hackathon ke 3-minute demo window ke liye **Scenario Presets** (Digital Arrest, Extortion Rush, CEO Wire) diye hain taaki repeatable high-risk triggers instantly dikhaye ja sakein.

**Q7. Existing Bank Fraud Engines aur Spam Call Filters ke hote hue AegisMind ki kya zaroorat hai?**
> **Answer:** Spam filters sirf known scam numbers pakadte hain aur bank fraud rules transaction anomalies (jaise unknown IP ya unusual location) check karte hain. Par jab victim khud apne ghar se, apne trusted phone aur valid OTP se paisa bhejta hai toh dono fail ho jate hain. AegisMind unhe replace nahi karta—unme missing **human behavioral intent signal** add karta hai.

**Q8. Call context detect karne ke liye kya AegisMind user ki phone call record ya sunta hai?**
> **Answer:** Nahi, kabhi nahi. AegisMind strict privacy-by-design follow karta hai—microphone/audio access `Permissions-Policy` header se explicitly blocked hai. Call context sirf OS-level permissioned boolean metadata (kya unknown call active hai ya nahi) par based hai, raw audio ya conversation content par nahi.

**Q9. Real-world banking/UPI ecosystem (GPay, PhonePe, HDFC) mein ye kaise deploy hoga?**
> **Answer:** AegisMind ek lightweight **B2B Client SDK + Partner Risk Engine API** architecture par bana hai. Banks aur UPI apps SDK embed karke anonymized numeric telemetry bhej sakti hain aur **Partner Policy** console ke through apne risk appetite ke hisaab se thresholds, signal weights, aur cool-down duration configure kar sakti hain.

**Q10. Agar user telemetry share nahi karna chahta toh kya app force karta hai?**
> **Answer:** Bilkul nahi—AegisMind **consent-first** hai. **Privacy & Vault** mein teeno sensor channels ke independent opt-in switches hain. Kisi bhi channel ko pause karne par uski telemetry immediately zero ho jati hai aur engine remaining consented channels ke hisaab se confidence recalibrate kar leta hai.

---

## Quick Local Run Guide

```bash
# 1. Dependencies install karein
npm install

# 2. Full-stack Risk Engine + Live UI start karein (Port 3000)
npm run dev

# 3. Production build verify karein
npm run build
```

*Built by **Team Code Titans** — Protecting users when fear overrides logic.*
