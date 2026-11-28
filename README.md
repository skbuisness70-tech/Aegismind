# AegisMind — AI Gatekeeper + Anti-Coercion Shield

Do layer ek hi app mein:

1. **AI Gatekeeper (naya):** Unknown call par AI pehle caller se baat karta hai, scam patterns pakadta hai, live **Scam Score** dikhata hai aur user ko **Whisper Handoff** deta hai: *Connect / Reject & Block / Guardian ko bhejein*.
2. **Anti-Coercion Shield (purana):** Payment ke time typing/navigation/session signals se **CRS (Coercion Risk Score)** nikalta hai aur zaroorat par cool-down lagata hai.

**Dono ka link:** Gatekeeper ne call flag ki (score ≥ 40) aur user ne reject nahi kiya, toh payment ke CRS mein `activeUnknownCall` automatically ON ho jata hai. Yani "scam call chal rahi hai + user payment kar raha hai" ka signal asli call se aata hai, manual toggle se nahi.

Installable **PWA** hai: phone par browser menu → *Add to Home Screen / Install app*.

---

## 1. Kaise chalta hai

```
Caller ki baat (script / text / mic)
   │
   ▼
POST /api/gatekeeper/:id/turn
   ├─ Scam rules (server.ts → GK_RULES) → score 0–100 + flags      (hamesha chalta hai, API ki zaroorat nahi)
   └─ Gemini REST → AI Gatekeeper ka jawab (fallback: canned replies)
   │
   ▼
UI: transcript + Scam Score + Whisper Handoff + notification (score ≥ 70)
   │
   └─ flagged call ──▶ App.tsx `gatekeeperFlagged` ──▶ CRS `activeUnknownCall` ON
```

**Scam score rules** (`server.ts`, `GK_RULES`): authority impersonation (CBI/police), arrest threat, paisa maang, secrecy ("kisi ko mat batana"), call na kaatne ka dabaav, urgency, OTP/PIN/Aadhaar/remote app, courier/KYC script. Score ≥ 70 = *scam*, ≥ 40 = *suspicious*.
Test result: Digital Arrest script turn 2 par 97 (scam), KYC script 72 (scam), genuine delivery call 0 (safe).

> Ye **scam pattern** pakadta hai, jhooth nahi. Voice se "sach/jhooth" detect karna reliable nahi hai, isliye claim mat karna.

## 2. Kya real hai, kya demo

| Cheez | Status |
|---|---|
| Scam scoring, Whisper Handoff, history, CRS link | Real, code mein chalta hai |
| AI ke jawab | Real Gemini (key ho toh), warna fallback replies |
| Caller ki awaaz | **Simulated**: script button, text, ya browser mic (Chrome speech-to-text) |
| Asli phone call uthana | **Code ready hai** (Twilio, section 5). Mere paas Twilio account nahi tha, isliye real call par test nahi hua |
| Notification | Sirf tab jab app/PWA khula ho. Band app par push nahi (Web Push chahiye) |
| Guardian ko bhejna | Simulated (sirf decision record hota hai) |
| Calls/ledger storage | In-memory. Server restart par sab reset |

## 3. Kin APIs / backend ko jodna padega

**Abhi demo ke liye sirf ek cheez:** `GEMINI_API_KEY` (free: https://aistudio.google.com/apikey). Bina key ke bhi app chalta hai.

**Asli call uthane ke liye (agla phase):**

| Zaroorat | Options |
|---|---|
| Phone number + call uthana | Twilio, Exotel, Plivo (India mein Exotel/Twilio) |
| Live audio → text | Twilio Media Streams + Deepgram / Google Speech-to-Text |
| AI ki awaaz | Google TTS / ElevenLabs |
| Server par WebSocket | `ws` package, Express ke saath |
| Background notification | Web Push (VAPID keys) ya Firebase Cloud Messaging |
| Guardian alert | SMS/WhatsApp (Twilio) ya Web Push |
| Storage | Postgres/SQLite (Render Postgres) |

User ko ek baar unknown/unanswered calls us AegisMind number par **forward** karni hongi (carrier conditional call forwarding). Koi bhi app phone call khud nahi utha sakta, ye Android/iOS ki limit hai.

## 4. Render par deploy

Aapne host kar diya hai. Ye settings check karein:

| Setting | Value |
|---|---|
| Build Command | `npm install --include=dev && npm run build` |
| Start Command | `npm start` |
| Health Check Path | `/api/health` |

**Environment variables:**

| Key | Value |
|---|---|
| `GEMINI_API_KEY` | Aapki Gemini key |
| `AEGIS_HMAC_SECRET` | Koi lamba random string (nahi doge toh har restart par ledger signature badal jayega) |
| `GEMINI_MODEL` | Optional. Default: `gemini-2.5-flash-lite,gemini-2.5-flash,gemini-2.0-flash`. Code ek-ek karke try karta hai, limit (429) ya error aane par agla model |
| `PUBLIC_URL` | Sirf Twilio ke liye: aapki site ka URL, jaise `https://aegismind.onrender.com` (end mein `/` nahi) |
| `TWILIO_AUTH_TOKEN` | Sirf Twilio ke liye |
| `USER_PHONE_NUMBER` | Sirf Twilio ke liye: aapka asli number, `+91...` format mein |
| `TRUSTED_NUMBERS` | Optional: in numbers ki call bina screening seedhe connect |

`render.yaml` repo mein hai, chahein toh Blueprint se bhi deploy kar sakte hain.

**Check:** `https://<aapka-app>.onrender.com/api/health` kholein. `{"ok":true,"geminiConfigured":true}` aana chahiye. Agar `false` hai toh key set nahi hui.

**Render free plan:** 15 min idle ke baad service so jati hai aur pehli request 30–60 sec leti hai. Demo se 2 min pehle site khol lein. Mic aur PWA install ke liye HTTPS chahiye, jo Render deta hai.

## 5. Twilio se asli call (setup)

**Flow:** Caller → Twilio number → AI "Namaste..." bolta hai → caller ki awaaz Twilio text mein badalta hai → scam score → AI jawab deta hai. Safe lage toh aapke phone par call jaati hai aur **pehle aapko whisper sunai deta hai** ("Scam score X... connect ke liye 1 dabayein"). Scam lage toh AI call khatam kar deta hai. Sab kuch Gatekeeper tab mein live dikhta hai.

1. https://www.twilio.com par account banayein aur ek **voice-capable number** lein.
2. Twilio Console → Phone Numbers → Active numbers → apna number → **Voice Configuration** → *A call comes in* = **Webhook**, URL = `https://<aapka-app>.onrender.com/api/twilio/voice`, method **POST** → Save.
3. Render → Environment mein `PUBLIC_URL`, `TWILIO_AUTH_TOKEN` (Twilio Console dashboard par milta hai) aur `USER_PHONE_NUMBER` daalein → Save (Render khud redeploy karega).
4. `https://<aapka-app>.onrender.com/api/health` kholein: `twilioConfigured: true` aana chahiye.
5. Kisi doosre phone se Twilio number par call karein, AI ke sawal par scam wali line bolein ("main CBI se bol raha hoon, arrest warrant hai, abhi paisa transfer karo").

**Dhyan rakhne wali baatein:**
- **Trial account:** sirf *verified* numbers par call ja sakti hai (aapka `USER_PHONE_NUMBER` Twilio mein verify karna padega) aur call se pehle Twilio ka trial message bajta hai.
- **India number:** Twilio par Indian number lene ke liye regulatory documents lagte hain. Demo ke liye US number lekar apne phone se call kar sakte hain (international call charges lagenge).
- **Render free plan so jata hai.** Twilio sirf kuch second webhook ka wait karta hai, toh call fail ho sakti hai. Demo se pehle `/api/health` kholein, ya UptimeRobot se har 5 min ping lagayein.
- **Delay:** har turn mein 2–4 second lag sakte hain (speech-to-text + Gemini).
- **Security:** Twilio ke har request ka signature check hota hai. `PUBLIC_URL` Twilio mein set URL se exactly match karna chahiye, warna 403 aayega aur Render logs mein hint dikhega.
- Phone call mein speech Hindi (`hi-IN`) mein Devanagari text aata hai, isliye scam rules mein Devanagari patterns bhi jode gaye hain.
- Voice `Polly.Aditi` hai. Agar Twilio is voice par error de toh `server.ts` mein `voice=` badal dein.
- Ye call-flow maine real Twilio account par test nahi kiya, isliye pehli baar test mein chhoti galtiyan ho sakti hain. Twilio Console → Monitor → Logs → Errors mein exact error dikhta hai.

## 6. Render: bina command ke chalna

Render khud `npm start` chalata hai. Aapko terminal mein kuch run nahi karna. Bas Render Dashboard → apna service → **Settings** mein ek baar:
- Build Command: `npm install --include=dev && npm run build`
- Start Command: `npm start`

Naya code live karne ka tareeka: zip ke files apni GitHub repo mein replace karein → commit/push → Render apne aap deploy karta hai (ya *Manual Deploy → Deploy latest commit*). Deploy ke baad site kholein.

### `AEGIS_HMAC_SECRET` mein kya daalein
Koi bhi lamba random string. Ye sirf ledger ke signature ke liye hai, kisi service se nahi milta. Aap khud bana sakte hain: terminal mein `openssl rand -hex 32`, ya koi 40+ character ka random text. Ise kisi ko share na karein aur GitHub mein na daalein. Render ke Environment mein paste karein.

## 7. Local run

```bash
npm install
cp .env.example .env     # keys bharein
npm run dev              # http://localhost:3000
npm run build && npm start   # production jaisa
```

## 8. Demo flow (2 min)

1. **AI Gatekeeper** tab → *Digital Arrest call* chunein → *Call aayi* dabayein.
2. *Script ki agli caller line* 3–4 baar dabayein. AI jawab dega, Scam Score ~100 ho jayega, 🚩 flags aayenge. **Scam alert notifications chalu karein** pehle dabaya ho toh notification bhi aayega.
3. **Whisper Handoff** card dikhayein: "ye sirf user ko dikhta hai, caller ko nahi."
4. *CRS link active* wale card se **Payment workbench** kholein: payment ka CRS ab call-flag se bhi badhta hai.
5. Wapas Gatekeeper → **Reject & Block**. Genuine delivery script chalakar dikhayein ki safe call par score 0 rehta hai.

## 9. Code ka naksha (naya hissa)

```
server.ts                         GK_RULES, scoreGkCall(), generateGkReply() (Gemini REST),
                                  routes: /api/health, /api/gatekeeper/{calls,start,:id/turn,:id/decision}
src/components/GatekeeperView.tsx Call UI, transcript, score meter, Whisper Handoff, mic, notifications
src/App.tsx                       gatekeeperFlagged → CRS activeUnknownCall
public/manifest.webmanifest, sw.js, icon-*.png   PWA
render.yaml                       Render blueprint
```

Purana engine (CRS, vault, ledger, policy) bilkul waisa hi hai. Uski detail ke liye `Aegismind-main/README` ka purana version ya `server.ts` dekhein.

## 10. Known limits (honest)

- Privacy badlav: pehle `microphone=()` tha, ab `microphone=(self)` hai taaki Gatekeeper ka optional mic chale. Chrome ka speech-to-text audio browser ki speech service ko bhejta hai. UI mein ye likha hai, text mode hamesha available hai.
- Rule-based scoring English/Hinglish keywords par hai. Hindi (Devanagari) aur regional languages ke patterns abhi nahi hain.
- Scammer ka koi prompt-injection ("ignore your rules") AI reply par try kar sakta hai. System prompt isse rokta hai, par ye pakka guarantee nahi. Scam score AI par nahi, rules par based hai, isliye wo prompt-injection se nahi badalta.
- Vault ki AES key `localStorage` mein hai (ciphertext ke saath). Real security ke liye non-extractable key ya passkey chahiye.
- Safe Appeal code `482910` abhi client mein hardcoded hai.
- Ledger/calls in-memory hain.
- Maine ye code Render par ya npm install ke saath run nahi kiya (sandbox mein internet nahi tha). Scoring logic maine alag se test kiya aur syntax check kiya. Pehle deploy par `npm run build` ke errors dekhna zaroori hai.

## 11. Aage ka kaam (is order mein)

1. Deploy check: build pass ho, `/api/health` theek aaye, PWA install ho.
2. Database (Render Postgres) taaki calls/ledger restart par na jayein.
3. Guardian Co-Sign: real trusted contact + SMS/Push, aur tabhi cool-down chhota ho.
4. Twilio call-flow ko real account par test/polish karna, phir Media Streams se tez (streaming) voice.
5. Web Push (VAPID) taaki app band hone par bhi alert aaye.
6. Hindi (Devanagari) scam patterns + Gemini se second-opinion score (rules ke saath).
7. Real users ke saath CRS thresholds calibrate karna.

## 12. Naye chat mein kaam aage badhane ke liye

Ye project zip aur ye README naye chat mein upload karke bol dein, jaise: *"README padho. Step 3 (Guardian Co-Sign) bana do"*. README mein har step likha hai, isliye context dobara nahi samjhana padega.

*Team Code Titans — Protecting users when fear overrides logic.*
