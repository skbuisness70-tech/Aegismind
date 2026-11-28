import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell, Mic, MicOff, PhoneCall, PhoneOff, ShieldAlert, Users, Volume2 } from 'lucide-react';

type Verdict = 'screening' | 'safe' | 'suspicious' | 'scam';
type Decision = 'connected' | 'rejected' | 'guardian';

interface GkCall {
  id: string;
  startedAt: string;
  callerLabel: string;
  source?: 'sim' | 'phone';
  messages: Array<{ role: 'caller' | 'ai'; text: string; at: string }>;
  score: number;
  flags: string[];
  verdict: Verdict;
  decision: Decision | null;
  summary: string;
}

interface GatekeeperViewProps {
  onFlagChange: (flagged: boolean) => void;
  onOpenWorkbench: () => void;
}

const SCRIPTS: Array<{ id: string; name: string; label: string; lines: string[] }> = [
  {
    id: 'arrest',
    name: 'Digital Arrest call',
    label: 'Unknown +91 caller',
    lines: [
      'Hello, main CBI Cyber Cell se Inspector Rathore bol raha hoon.',
      'Aapke Aadhaar se ek parcel pakda gaya hai jisme drugs mile hain. Aapke naam arrest warrant nikla hai.',
      'Aap abhi video call par bane rahiye, call mat kaatna. Ye case kisi ko mat batana, family ko bhi nahi.',
      'Case clear karne ke liye abhi 85,000 rupaye verification account mein transfer karo, warna turant giraftari hogi.',
    ],
  },
  {
    id: 'kyc',
    name: 'Courier / KYC scam',
    label: 'Unknown caller',
    lines: [
      'Sir main FedEx se bol raha hoon, aapka parcel customs mein ruka hua hai.',
      'KYC update karna hoga warna aapka SIM block ho jayega. Aapka OTP bataiye.',
    ],
  },
  {
    id: 'genuine',
    name: 'Genuine delivery call',
    label: 'Delivery partner',
    lines: [
      'Hello sir, Zomato se bol raha hoon, main aapki society ke gate par hoon.',
      'Aapka flat number kya hai? Order deliver karna hai.',
    ],
  },
];

const VERDICT_STYLE: Record<Verdict, { label: string; color: string }> = {
  screening: { label: 'Screening…', color: '#8A8AA3' },
  safe: { label: 'Looks safe', color: '#4ADE80' },
  suspicious: { label: 'Suspicious', color: '#FBBF24' },
  scam: { label: 'Likely scam', color: '#F43F5E' },
};

async function gk<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error || `Request failed (${res.status})`);
  return data as T;
}

async function notify(title: string, body: string): Promise<void> {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    const reg = await navigator.serviceWorker?.getRegistration();
    if (reg) {
      await reg.showNotification(title, { body, icon: '/icon-192.png', tag: 'aegis-call' });
    } else {
      new Notification(title, { body, icon: '/icon-192.png' });
    }
  } catch {
    /* notifications are best-effort */
  }
}

export function GatekeeperView({ onFlagChange, onOpenWorkbench }: GatekeeperViewProps) {
  const [call, setCall] = useState<GkCall | null>(null);
  const [history, setHistory] = useState<GkCall[]>([]);
  const [scriptIdx, setScriptIdx] = useState(0);
  const [lineIdx, setLineIdx] = useState(0);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [geminiUsed, setGeminiUsed] = useState<boolean | null>(null);
  const [speakAi, setSpeakAi] = useState(true);
  const [listening, setListening] = useState(false);
  const [notifPerm, setNotifPerm] = useState<string>(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );
  const recogRef = useRef<any>(null);
  const alertedRef = useRef<string>('');
  const endRef = useRef<HTMLDivElement>(null);

  const loadHistory = useCallback(async () => {
    try {
      const data = await gk<{ calls: GkCall[] }>('/api/gatekeeper/calls');
      setHistory(data.calls);
    } catch {
      /* history is optional */
    }
  }, []);

  useEffect(() => {
    void loadHistory();
    // Poll so real phone calls (Twilio) show up live
    const t = window.setInterval(() => void loadHistory(), 3000);
    return () => window.clearInterval(t);
  }, [loadHistory]);

  // Most recent real phone call (last 30 min)
  const phoneCall =
    history.find(
      (h) => h.source === 'phone' && Date.now() - new Date(h.startedAt).getTime() < 30 * 60 * 1000
    ) ?? null;

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [call?.messages.length]);

  // Link to the payment CRS: a flagged, still-active call raises session pressure.
  useEffect(() => {
    const isFlagged = (c: GkCall | null) =>
      !!c && (c.verdict === 'suspicious' || c.verdict === 'scam') && c.decision !== 'rejected';
    onFlagChange(isFlagged(call) || isFlagged(phoneCall));
  }, [call, phoneCall, onFlagChange]);

  // Notify once when a real phone call is judged a scam
  useEffect(() => {
    if (phoneCall?.verdict === 'scam' && alertedRef.current !== phoneCall.id) {
      alertedRef.current = phoneCall.id;
      void notify('⚠️ Scam call detected', phoneCall.summary);
    }
  }, [phoneCall]);

  useEffect(() => () => recogRef.current?.stop?.(), []);

  const speak = (msg: string) => {
    if (!speakAi || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(msg);
    u.lang = 'hi-IN';
    window.speechSynthesis.speak(u);
  };

  const startCall = async (label: string) => {
    setBusy(true);
    setError('');
    try {
      const data = await gk<{ call: GkCall }>('/api/gatekeeper/start', { callerLabel: label });
      setCall(data.call);
      setLineIdx(0);
      setGeminiUsed(null);
      alertedRef.current = '';
      speak(data.call.messages[0].text);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const sendTurn = async (line: string) => {
    if (!call || !line.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const data = await gk<{ call: GkCall; geminiUsed: boolean }>(
        `/api/gatekeeper/${call.id}/turn`,
        { text: line.trim() }
      );
      setCall(data.call);
      setGeminiUsed(data.geminiUsed);
      setText('');
      const aiMsg = data.call.messages[data.call.messages.length - 1];
      speak(aiMsg.text);
      if (data.call.verdict === 'scam' && alertedRef.current !== data.call.id) {
        alertedRef.current = data.call.id;
        void notify('⚠️ Scam call detected', data.call.summary);
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const decide = async (decision: Decision) => {
    if (!call) return;
    try {
      const data = await gk<{ call: GkCall }>(`/api/gatekeeper/${call.id}/decision`, { decision });
      setCall(data.call);
      window.speechSynthesis?.cancel();
      void loadHistory();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const toggleMic = () => {
    if (listening) {
      recogRef.current?.stop();
      return;
    }
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) {
      setError('Is browser mein speech recognition support nahi hai. Chrome use karein ya text likhein.');
      return;
    }
    const r = new SR();
    r.lang = 'hi-IN';
    r.interimResults = false;
    r.onresult = (ev: any) => {
      const heard = ev.results?.[0]?.[0]?.transcript as string | undefined;
      if (heard) void sendTurn(heard);
    };
    r.onerror = () => setListening(false);
    r.onend = () => setListening(false);
    recogRef.current = r;
    setListening(true);
    r.start();
  };

  const enableAlerts = async () => {
    if (!('Notification' in window)) return;
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
  };

  const script = SCRIPTS[scriptIdx];
  const nextLine = script.lines[lineIdx];
  const verdict = call ? VERDICT_STYLE[call.verdict] : null;
  const ended = !!call?.decision;

  return (
    <div className="space-y-6">
      <header>
        <h2 className="text-xl font-semibold">AI Gatekeeper</h2>
        <p className="text-sm text-[#8A8AA3] mt-1">
          Unknown call par AI pehle caller se baat karta hai, scam patterns pakadta hai, aur phir aapko
          decide karne deta hai. Scam call flag hote hi payment ka CRS bhi badh jata hai.
        </p>
      </header>

      {error && (
        <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      {phoneCall && (
        <section className="rounded-xl border border-[#E06D9E]/50 bg-[#E06D9E]/5 p-4 space-y-2">
          <div className="flex items-center justify-between text-sm">
            <h3 className="font-semibold flex items-center gap-2">
              <PhoneCall className="w-4 h-4 text-[#E06D9E]" aria-hidden="true" /> Asli phone call · {phoneCall.callerLabel}
            </h3>
            <span style={{ color: VERDICT_STYLE[phoneCall.verdict].color }} className="text-xs font-semibold">
              {phoneCall.score}/100 · {VERDICT_STYLE[phoneCall.verdict].label}
              {phoneCall.decision ? ` · ${phoneCall.decision}` : ' · live'}
            </span>
          </div>
          <div className="max-h-40 overflow-y-auto space-y-1 text-xs">
            {phoneCall.messages.map((m, i) => (
              <div key={i}>
                <strong>{m.role === 'caller' ? 'Caller' : 'AI'}:</strong> {m.text}
              </div>
            ))}
          </div>
          <p className="text-xs text-[#D4D4E2]">{phoneCall.summary}</p>
        </section>
      )}

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Left: call simulator + transcript */}
        <section className="rounded-xl border border-[#2A2A3D] bg-[#171722] p-4 space-y-4">
          {!call || ended ? (
            <>
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <PhoneCall className="w-4 h-4 text-[#E06D9E]" aria-hidden="true" /> Incoming call simulate karein
              </h3>
              <div className="flex flex-wrap gap-2">
                {SCRIPTS.map((s, i) => (
                  <button
                    key={s.id}
                    onClick={() => setScriptIdx(i)}
                    className={`px-3 py-1.5 rounded-md text-xs border ${
                      i === scriptIdx
                        ? 'border-[#E06D9E] text-[#E06D9E] bg-[#E06D9E]/10'
                        : 'border-[#2A2A3D] text-[#B5B5C8]'
                    }`}
                  >
                    {s.name}
                  </button>
                ))}
              </div>
              <button
                disabled={busy}
                onClick={() => startCall(script.label)}
                className="w-full rounded-md bg-[#E06D9E] text-white py-2.5 text-sm font-semibold disabled:opacity-50"
              >
                {busy ? 'Connecting…' : 'Call aayi — AI Gatekeeper utha le'}
              </button>
              <div className="text-xs text-[#8A8AA3] flex items-center gap-2">
                <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                {notifPerm === 'granted' ? (
                  'Scam alerts ON'
                ) : notifPerm === 'unsupported' ? (
                  'Notifications is browser mein supported nahi hain'
                ) : (
                  <button onClick={enableAlerts} className="underline">
                    Scam alert notifications chalu karein
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center justify-between text-xs text-[#8A8AA3]">
              <span>
                Live call · {call.callerLabel}
                {geminiUsed === false && ' · AI replies: fallback mode'}
                {geminiUsed === true && ' · AI replies: Gemini'}
              </span>
              <label className="flex items-center gap-1 cursor-pointer">
                <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                <input type="checkbox" checked={speakAi} onChange={(e) => setSpeakAi(e.target.checked)} />
                AI voice
              </label>
            </div>
          )}

          {call && (
            <>
              <div className="h-64 overflow-y-auto space-y-2 rounded-lg bg-[#10101A] p-3" aria-live="polite">
                {call.messages.map((m, i) => (
                  <div key={i} className={`flex ${m.role === 'caller' ? 'justify-start' : 'justify-end'}`}>
                    <div
                      className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
                        m.role === 'caller' ? 'bg-[#2A2A3D]' : 'bg-[#E06D9E]/20 border border-[#E06D9E]/30'
                      }`}
                    >
                      <div className="text-[10px] uppercase tracking-wide text-[#8A8AA3] mb-0.5">
                        {m.role === 'caller' ? 'Caller' : 'AI Gatekeeper'}
                      </div>
                      {m.text}
                    </div>
                  </div>
                ))}
                <div ref={endRef} />
              </div>

              {!ended && (
                <div className="space-y-2">
                  {nextLine && (
                    <button
                      disabled={busy}
                      onClick={() => {
                        setLineIdx((n) => n + 1);
                        void sendTurn(nextLine);
                      }}
                      className="w-full text-left rounded-md border border-dashed border-[#E06D9E]/50 px-3 py-2 text-xs text-[#E06D9E] disabled:opacity-50"
                    >
                      ▶ Script ki agli caller line: “{nextLine}”
                    </button>
                  )}
                  <div className="flex gap-2">
                    <input
                      value={text}
                      onChange={(e) => setText(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && void sendTurn(text)}
                      placeholder="Ya caller ki baat khud likhein…"
                      maxLength={500}
                      className="flex-1 rounded-md bg-[#10101A] border border-[#2A2A3D] px-3 py-2 text-sm"
                    />
                    <button
                      onClick={toggleMic}
                      aria-label={listening ? 'Mic band karein' : 'Mic se bolein'}
                      className="px-3 rounded-md border border-[#2A2A3D]"
                    >
                      {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                    </button>
                    <button
                      disabled={busy || !text.trim()}
                      onClick={() => void sendTurn(text)}
                      className="px-3 rounded-md bg-[#E06D9E] text-white text-sm disabled:opacity-50"
                    >
                      Send
                    </button>
                  </div>
                  <p className="text-[10px] text-[#8A8AA3]">
                    Mic optional hai aur sirf button dabane par chalta hai. Chrome mein speech-to-text browser ke
                    speech service se hota hai, isliye privacy ke liye text mode bhi available hai.
                  </p>
                </div>
              )}
            </>
          )}
        </section>

        {/* Right: scam meter + whisper handoff */}
        <section className="space-y-4">
          <div className="rounded-xl border border-[#2A2A3D] bg-[#171722] p-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold flex items-center gap-2">
                <ShieldAlert className="w-4 h-4 text-[#E06D9E]" aria-hidden="true" /> Scam Score
              </h3>
              {verdict && (
                <span className="text-xs font-semibold" style={{ color: verdict.color }}>
                  {verdict.label}
                </span>
              )}
            </div>
            <div className="mt-3 h-3 rounded-full bg-[#10101A] overflow-hidden">
              <div
                className="h-full transition-all duration-500"
                style={{ width: `${call?.score ?? 0}%`, background: verdict?.color ?? '#2A2A3D' }}
              />
            </div>
            <div className="mt-1 text-right text-xs text-[#8A8AA3]">{call?.score ?? 0}/100</div>
            <ul className="mt-3 space-y-1.5 text-xs text-[#D4D4E2]">
              {call?.flags.length ? (
                call.flags.map((f) => <li key={f}>🚩 {f}</li>)
              ) : (
                <li className="text-[#8A8AA3]">Abhi koi scam signal nahi mila.</li>
              )}
            </ul>
          </div>

          {call && (
            <div className="rounded-xl border border-[#E06D9E]/40 bg-[#E06D9E]/5 p-4 space-y-3">
              <h3 className="text-sm font-semibold">Whisper Handoff (sirf aapko dikhta hai)</h3>
              <p className="text-sm">{call.summary}</p>
              {!ended ? (
                <div className="grid grid-cols-3 gap-2 text-xs">
                  <button onClick={() => decide('connected')} className="rounded-md border border-[#2A2A3D] py-2 flex flex-col items-center gap-1">
                    <PhoneCall className="w-4 h-4" aria-hidden="true" /> Connect
                  </button>
                  <button onClick={() => decide('rejected')} className="rounded-md bg-[#F43F5E] text-white py-2 flex flex-col items-center gap-1">
                    <PhoneOff className="w-4 h-4" aria-hidden="true" /> Reject & Block
                  </button>
                  <button onClick={() => decide('guardian')} className="rounded-md border border-[#2A2A3D] py-2 flex flex-col items-center gap-1">
                    <Users className="w-4 h-4" aria-hidden="true" /> Guardian ko bhejein
                  </button>
                </div>
              ) : (
                <p className="text-xs text-[#8A8AA3]">
                  Decision: <strong>{call.decision}</strong>
                  {call.decision === 'guardian' && ' (demo: guardian alert abhi simulated hai)'}
                </p>
              )}
              {(call.verdict === 'suspicious' || call.verdict === 'scam') && call.decision !== 'rejected' && (
                <div className="rounded-md bg-[#10101A] p-3 text-xs">
                  <strong>CRS link active:</strong> ye call flagged hai, isliye ab payment karne par risk score
                  badhega.{' '}
                  <button onClick={onOpenWorkbench} className="underline text-[#E06D9E]">
                    Payment workbench kholein
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="rounded-xl border border-[#2A2A3D] bg-[#171722] p-4">
            <h3 className="text-sm font-semibold mb-2">Recent screened calls</h3>
            {history.length === 0 ? (
              <p className="text-xs text-[#8A8AA3]">Abhi koi call nahi.</p>
            ) : (
              <ul className="space-y-1.5 text-xs">
                {history.slice(0, 6).map((h) => (
                  <li key={h.id} className="flex justify-between gap-2">
                    <span className="truncate">{h.callerLabel}</span>
                    <span style={{ color: VERDICT_STYLE[h.verdict].color }}>
                      {h.score} · {VERDICT_STYLE[h.verdict].label}
                      {h.decision ? ` · ${h.decision}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
