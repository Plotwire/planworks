"use client";

import React, { useEffect, useRef, useState } from "react";
import * as Sentry from "@sentry/nextjs";
import { supabase, isConfigured } from "@/lib/supabase";
import TermsCheckboxes from "@/components/TermsCheckboxes";
import { LEGAL_LINKS } from "@/lib/legal";
import { signupTermsMetadata } from "@/lib/termsAcceptance";
import { authFailure, authReportExtra } from "@/lib/authMessages";
import { inAppBrowserTag, detectInAppBrowser, canOpenInChrome, chromeIntentUrl } from "@/lib/inAppBrowser";
import Turnstile, { TURNSTILE_SITE_KEY, captchaPending } from "@/components/Turnstile";
import { StatusIcon } from "@/components/StatusMark";

// Only for someone in Instagram, Facebook, Messenger or TikTok's built-in
// browser, and only where it helps: the confirmation link opens in another
// app, which is then the one that's signed in.
const IN_APP_TIP = "Tip: if the link opens in a different app, log in there instead.";

// notice: shown above the form, e.g. saves still waiting on this device after
// the account was signed out by itself (components/AppShell.jsx).
export default function LoginScreen({ recovery = false, onRecovered, notice = "" }) {
  const [mode, setMode] = useState("signin"); // "signin" | "signup" | "forgot"
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  // The refusal was "email not confirmed": offer to send the link again.
  const [canResend, setCanResend] = useState(false);
  const [resending, setResending] = useState(false);
  const [resent, setResent] = useState(false);     // confirmation email sent again
  const [sentTo, setSentTo] = useState("");        // email we just messaged
  const [sentKind, setSentKind] = useState("");    // "confirm" | "reset"
  const [resetDone, setResetDone] = useState(false);
  // An app's built-in browser (lib/inAppBrowser.js), worked out after the page
  // loads (the server has no user agent to go on). Nothing is shown up front
  // for it: just "Open in Chrome" where that works, and the tip when needed.
  const [inApp, setInApp] = useState(null);
  const [origin, setOrigin] = useState("");
  useEffect(() => {
    setInApp(detectInAppBrowser(navigator.userAgent, window.location.search));
    setOrigin(window.location.origin);
  }, []);
  // Sign-up acknowledgements: both start unticked and both are required.
  const [agreed, setAgreed] = useState(false);
  const [acknowledged, setAcknowledged] = useState(false);
  const consentGiven = agreed && acknowledged;
  // Security check (components/Turnstile.jsx). The token goes to Supabase as
  // captchaToken; with no site key it stays unset and nothing changes.
  const turnstile = useRef(null);
  const [captchaToken, setCaptchaToken] = useState(null);
  const [captchaStatus, setCaptchaStatus] = useState(TURNSTILE_SITE_KEY ? "pending" : "off");
  const waitingForCheck = captchaPending(captchaStatus);
  const captcha = captchaToken ? { captchaToken } : {};
  // Each token works once, so every attempt gets a fresh check.
  const afterAttempt = () => turnstile.current?.reset();
  const clearError = () => { setError(""); setCanResend(false); };
  // Every refusal gets a plain message (lib/authMessages.js). Supabase's error
  // code -- never the email or password -- goes into Sentry's trail, so any
  // later report from this page shows why sign-in was refused.
  // Email not confirmed, no connection and unmapped errors also send a Sentry
  // report of their own, tagged auth_reason (the code), auth_step and
  // in_app_browser; one Sentry issue per step + reason. A wrong password never
  // does: that's a typo. An unmapped error's message goes too, with any email
  // address taken out (authReportExtra); the email typed in never does.
  const fail = (err, step) => {
    const { code, message, resend, report } = authFailure(err, step);
    try {
      Sentry.addBreadcrumb({ category: "auth", level: "warning", message: `${step} refused: ${code}` });
      if (report) {
        Sentry.captureMessage(`Sign-in screen: ${step} refused (${code})`, {
          level: "warning",
          tags: { auth_reason: code, auth_step: step, in_app_browser: inAppBrowserTag(navigator.userAgent) },
          fingerprint: ["auth-refused", step, code],
          extra: authReportExtra(err),
        });
      }
    } catch { /* Sentry must never get in the way of the message */ }
    setError(message);
    setCanResend(resend);
  };

  const switchMode = (m) => {
    setMode(m);
    clearError(); setSentTo(""); setSentKind(""); setResent(false);
    setPassword(""); setConfirm("");
    setAgreed(false); setAcknowledged(false);
  };

  const signIn = async (e) => {
    e?.preventDefault();
    if (!isConfigured) { setError("This app isn't linked to the cloud yet."); return; }
    if (waitingForCheck) { setError("Wait for the security check to finish."); return; }
    setBusy(true); clearError();
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(), password, options: { ...captcha },
    });
    setBusy(false);
    if (error) { afterAttempt(); fail(error, "signin"); }
  };

  // "Resend confirmation email": from the sign-in refusal, or from the
  // "Check your email" screen after creating the account.
  const resendConfirmation = async () => {
    const to = (sentTo || email).trim();
    if (!isConfigured) { setError("This app isn't linked to the cloud yet."); return; }
    if (!to) { setError("Enter your email address above, then tap Resend."); return; }
    if (waitingForCheck) { setError("Wait for the security check to finish."); return; }
    setResending(true); clearError(); setResent(false);
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: to,
      options: {
        emailRedirectTo: typeof window !== "undefined" ? window.location.origin : undefined,
        ...captcha,
      },
    });
    setResending(false);
    afterAttempt();
    if (error) { fail(error, "resend"); return; }
    setSentTo(to); setSentKind("confirm"); setResent(true);
  };

  const signUp = async (e) => {
    e?.preventDefault();
    if (!isConfigured) { setError("This app isn't linked to the cloud yet."); return; }
    if (!name.trim()) { setError("Please tell us your name."); return; }
    if (password.length < 8) { setError("Use a password of at least 8 characters."); return; }
    if (password !== confirm) { setError("Those two passwords don't match."); return; }
    if (!consentGiven) { setError("Please tick both boxes to create your account."); return; }
    if (waitingForCheck) { setError("Wait for the security check to finish."); return; }
    setBusy(true); clearError();
    const { data, error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: {
        // The acceptance rides in the account's metadata: with email
        // confirmation on there is no session yet to record it with, so the
        // record is written on first sign-in (see lib/termsAcceptance.js).
        data: { name: name.trim(), ...signupTermsMetadata() },
        emailRedirectTo: typeof window !== "undefined" ? window.location.origin : undefined,
        ...captcha,
      },
    });
    setBusy(false);
    afterAttempt();
    if (error) { fail(error, "signup"); return; }
    if (data?.user && !data?.session) { setSentTo(email.trim()); setSentKind("confirm"); setResent(false); return; }
    // confirmation off -> session live; AppShell takes over.
  };

  const sendReset = async (e) => {
    e?.preventDefault();
    if (!isConfigured) { setError("This app isn't linked to the cloud yet."); return; }
    if (!email.trim()) { setError("Enter the email address for your account."); return; }
    if (waitingForCheck) { setError("Wait for the security check to finish."); return; }
    setBusy(true); clearError();
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: typeof window !== "undefined" ? window.location.origin : undefined,
      ...captcha,
    });
    setBusy(false);
    afterAttempt();
    if (error) { fail(error, "reset"); return; }
    setSentTo(email.trim()); setSentKind("reset");
  };

  const setNewPassword = async (e) => {
    e?.preventDefault();
    if (password.length < 8) { setError("Use a password of at least 8 characters."); return; }
    if (password !== confirm) { setError("Those two passwords don't match."); return; }
    setBusy(true); clearError();
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) { fail(error, "newpassword"); return; }
    setResetDone(true);
  };

  // ---- Recovery: user arrived via the reset link, set a new password ----
  if (recovery) {
    return (
      <AuthFrame>
        {resetDone ? (
          <div className="login-card">
            <div className="check-badge" aria-hidden>
              <svg viewBox="0 0 24 24" fill="none"><path d="M4 13l5 5L20 7" stroke="#22808F" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
            </div>
            <h1>Password updated</h1>
            <p className="sub">You're all set. Carry on into Plotwire.</p>
            <button type="button" className="submit" onClick={() => onRecovered?.()}>
              Continue to Plotwire
            </button>
          </div>
        ) : (
          <form className="login-card" onSubmit={setNewPassword}>
            <h1>Set a new password</h1>
            <p className="sub">Choose a new password for your account.</p>

            <label className="field">
              <span>New password</span>
              <input type="password" autoComplete="new-password" value={password}
                     onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required/>
            </label>
            <label className="field">
              <span>Confirm new password</span>
              <input type="password" autoComplete="new-password" value={confirm}
                     onChange={(e) => setConfirm(e.target.value)} placeholder="••••••••" required/>
            </label>

            {error && <div className="err">{error}</div>}

            <button type="submit" className="submit" disabled={busy}>
              {busy ? "Saving…" : "Save new password"}
            </button>
          </form>
        )}
      </AuthFrame>
    );
  }

  // ---- Emailed confirmation / reset-sent state ----
  if (sentTo) {
    const isReset = sentKind === "reset";
    return (
      <AuthFrame>
        <div className="login-card">
          <div className="check-badge" aria-hidden>
            <svg viewBox="0 0 24 24" fill="none"><path d="M4 13l5 5L20 7" stroke="#22808F" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"/></svg>
          </div>
          <h1>Check your email</h1>
          {isReset ? (
            <p className="sub">We've sent a password-reset link to <b>{sentTo}</b>. Open it to choose a new password.</p>
          ) : (
            <p className="sub">
              {resent ? "We've sent the confirmation email again." : "We've sent you a confirmation email."}{" "}
              Tap the link in it to finish setting up your account. If it's not in your inbox, check your junk folder.
              <span className="sent-to">Sent to <b>{sentTo}</b></span>
              {inApp && <span className="inapp-tip">{IN_APP_TIP}</span>}
            </p>
          )}
          <button type="button" className="submit" onClick={() => switchMode("signin")}>
            Back to sign in
          </button>
          {isReset && <p className="note">No email after a minute? Check your junk folder, or try again.</p>}
          {!isReset && (
            <div className="resend-box">
              <p className="resend-q">No email after a minute?</p>
              <Turnstile ref={turnstile} action="auth" onToken={setCaptchaToken} onStatus={setCaptchaStatus} />
              {error && <div className="err" role="alert">{error}</div>}
              <ResendButton busy={resending} waiting={waitingForCheck} onClick={resendConfirmation} />
            </div>
          )}
        </div>
      </AuthFrame>
    );
  }

  // ---- Normal logged-out flow: signin / signup / forgot ----
  const onSubmit = mode === "signin" ? signIn : mode === "signup" ? signUp : sendReset;

  return (
    <AuthFrame>
      <form className="login-card" onSubmit={onSubmit}>
        <h1>
          {mode === "signin" ? "Sign in" : mode === "signup" ? "Create your account" : "Reset your password"}
        </h1>
        <p className="sub">
          {mode === "signin" ? "Welcome back. Your drawings are saved to your account."
            : mode === "signup" ? "Set up Plotwire for your business — it takes a few seconds."
            : "Enter your account email and we'll send you a link to set a new password."}
        </p>
        {/* Saves still waiting on this device: amber clock (components/StatusMark.jsx). */}
        {notice && mode === "signin" && <div className="unsent-note" role="status"><StatusIcon tone="amber" size={20} /><span>{notice}</span></div>}

        {mode === "signup" && (
          <label className="field">
            <span>Your name</span>
            <input type="text" autoComplete="name" value={name}
                   onChange={(e) => setName(e.target.value)} placeholder="Jane Smith" required/>
          </label>
        )}

        <label className="field">
          <span>Email</span>
          <input type="email" autoComplete="username" value={email}
                 onChange={(e) => setEmail(e.target.value)} placeholder="you@yourcompany.co.uk" required/>
        </label>

        {mode !== "forgot" && (
          <label className="field">
            <span>Password</span>
            <input type="password"
                   autoComplete={mode === "signin" ? "current-password" : "new-password"}
                   value={password}
                   onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" required/>
          </label>
        )}

        {mode === "signin" && (
          <div className="link-row">
            <button type="button" className="linkish" onClick={() => switchMode("forgot")}>
              Forgot password?
            </button>
          </div>
        )}

        {mode === "signup" && (
          <label className="field">
            <span>Confirm password</span>
            <input type="password" autoComplete="new-password" value={confirm}
                   onChange={(e) => setConfirm(e.target.value)} placeholder="••••••••" required/>
          </label>
        )}

        {mode === "signup" && (
          <TermsCheckboxes
            agreed={agreed} onAgreedChange={setAgreed}
            acknowledged={acknowledged} onAcknowledgedChange={setAcknowledged}
            disabled={busy}
          />
        )}

        <Turnstile ref={turnstile} action="auth" onToken={setCaptchaToken} onStatus={setCaptchaStatus} />

        {/* "Email not confirmed" is waiting on the person, not broken: amber
            clock (components/StatusMark.jsx) and a way to get the link again. */}
        {error && canResend ? (
          <div className="unsent-note" role="alert">
            <StatusIcon tone="amber" size={20} />
            <div>
              <span>{error}</span>
              {inApp && <span className="inapp-tip">{IN_APP_TIP}</span>}
              <ResendButton busy={resending} waiting={waitingForCheck} onClick={resendConfirmation} />
            </div>
          </div>
        ) : error ? (
          <div className="err" role="alert">{error}</div>
        ) : null}

        <button type="submit" className="submit"
                disabled={busy || waitingForCheck || (mode === "signup" && !consentGiven)}>
          {busy
            ? (mode === "signin" ? "Signing in…" : mode === "signup" ? "Creating account…" : "Sending…")
            : waitingForCheck ? "Running security check…"
            : (mode === "signin" ? "Sign in" : mode === "signup" ? "Create account" : "Send reset link")}
        </button>

        <div className="alt">
          {mode === "signin" && (
            <>New to Plotwire?{" "}
              <button type="button" onClick={() => switchMode("signup")}>Create an account</button>
            </>
          )}
          {mode === "signup" && (
            <>Already have an account?{" "}
              <button type="button" onClick={() => switchMode("signin")}>Sign in</button>
            </>
          )}
          {mode === "forgot" && (
            <button type="button" onClick={() => switchMode("signin")}>Back to sign in</button>
          )}
        </div>

        {/* Android, in Instagram, Facebook or Messenger: this page in Chrome,
            in one tap (an intent:// link, lib/inAppBrowser.js). No text. */}
        {canOpenInChrome(inApp) && origin && (
          <div className="open-chrome-row">
            <a className="open-chrome" href={chromeIntentUrl(origin)}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/></svg>
              Open in Chrome
            </a>
          </div>
        )}

        {!isConfigured && (
          <div className="note">The cloud connection isn't set up yet — check the environment variables.</div>
        )}

        <div className="legal-foot">
          <a href={LEGAL_LINKS.terms} target="_blank" rel="noopener noreferrer">Terms of Service</a>
          <span aria-hidden> · </span>
          <a href={LEGAL_LINKS.privacy} target="_blank" rel="noopener noreferrer">Privacy Policy</a>
        </div>
      </form>
    </AuthFrame>
  );
}

// The teal "Resend confirmation email" button, under the sign-in refusal and
// on the "Check your email" screen. Waits for the security check like the
// other buttons on these forms.
function ResendButton({ busy, waiting, onClick }) {
  return (
    <button type="button" className="resend" onClick={onClick} disabled={busy || waiting}>
      {busy ? "Sending…" : waiting ? "Running security check…" : "Resend confirmation email"}
    </button>
  );
}

// The sign-in page layout (brand rail + card), shared with the terms acceptance
// page (components/TermsGate.jsx) and the email-link page (app/auth/confirm).
// The same for everyone: no banner for in-app browsers.
export function AuthFrame({ children }) {
  return (
    <div className="login-root">
      <style>{CSS}</style>
      <div className="login-rail">
        <div className="brandmark">
          <svg viewBox="0 0 24 24" fill="none"><path d="M13 2 4 13h6l-1 9 9-11h-6l1-9z" fill="#08313a"/></svg>
        </div>
        <div className="wordmark">Plot<b>wire</b></div>
        <p className="tag">Electrical layouts, quotes &amp; bills of quantities — drawn in minutes.</p>
        <div className="rail-foot">Plotwire</div>
      </div>
      <div className="login-main">
        <div className="login-stack">
          {children}
        </div>
      </div>
    </div>
  );
}

const CSS = `
.login-root{position:fixed; inset:0; display:flex; font-family:var(--font-inter),system-ui,sans-serif; color:var(--pw-ink); background:var(--pw-paper)}
.login-root *{box-sizing:border-box; margin:0; padding:0}
.login-root .login-rail{width:42%; max-width:520px; background:linear-gradient(150deg,#1A2530 0%,#233241 60%,#2C4150 100%); color:#fff; padding:48px 44px; display:flex; flex-direction:column; position:relative; overflow:hidden}
.login-root .login-rail::before{content:""; position:absolute; inset:0; background-image:linear-gradient(rgba(63,183,201,.10) 1px,transparent 1px),linear-gradient(90deg,rgba(63,183,201,.10) 1px,transparent 1px); background-size:26px 26px; -webkit-mask-image:linear-gradient(150deg,#000,transparent 75%); mask-image:linear-gradient(150deg,#000,transparent 75%)}
.login-root .login-rail .brandmark{width:48px; height:48px; border-radius:13px; background:linear-gradient(150deg,#3FB7C9,#22808F); display:grid; place-items:center; box-shadow:0 8px 20px -6px rgba(63,183,201,.55); position:relative}
.login-root .login-rail .brandmark svg{width:24px; height:24px}
.login-root .login-rail .wordmark{font-family:var(--font-space-grotesk),sans-serif; font-weight:600; font-size:24px; letter-spacing:-.01em; margin-top:22px; position:relative}
.login-root .login-rail .wordmark b{color:#3FB7C9}
.login-root .login-rail .tag{color:#aab8c6; font-size:15px; line-height:1.6; margin-top:14px; max-width:320px; position:relative}
.login-root .login-rail .rail-foot{margin-top:auto; font-family:var(--font-jetbrains-mono),monospace; font-size:11px; letter-spacing:.14em; text-transform:uppercase; color:#7e8ea0; position:relative}
.login-root .login-main{flex:1; min-width:0; display:flex; flex-direction:column; padding:32px; overflow-y:auto}
.login-root .login-stack{width:100%; max-width:380px; margin:auto}
.login-root .login-card{width:100%; max-width:380px}
.login-root .login-card h1{font-family:var(--font-space-grotesk),sans-serif; font-size:26px; font-weight:600; letter-spacing:-.02em}
.login-root .login-card .sub{color:var(--pw-muted); font-size:14px; margin-top:6px; margin-bottom:26px; line-height:1.55}
.login-root .field{display:block; margin-bottom:16px}
.login-root .field span{display:block; font-size:12.5px; font-weight:500; color:var(--pw-ink-2); margin-bottom:6px}
.login-root .field input{width:100%; height:46px; border-radius:11px; border:1px solid var(--pw-line); background:var(--pw-surface); padding:0 14px; font-size:14.5px; color:var(--pw-ink); outline:none; transition:border-color .15s, box-shadow .15s}
.login-root .field input:focus{border-color:var(--pw-teal); box-shadow:0 0 0 3px rgba(63,183,201,.18)}
.login-root .link-row{display:flex; justify-content:flex-end; margin:-6px 0 16px}
.login-root .linkish{background:none; border:none; padding:0; font:inherit; font-size:12.5px; color:#22808F; font-weight:500; cursor:pointer}
.login-root .linkish:hover{color:#3FB7C9; text-decoration:underline}
.login-root .note{background:#E8F5F7; border:1px solid #B5DEE4; color:#16596A; font-size:13px; border-radius:10px; padding:10px 12px; margin-bottom:14px}
.login-root .err{background:#FEF2F2; border:1px solid #FECACA; color:#B91C1C; font-size:13px; border-radius:10px; padding:10px 12px; margin-bottom:14px}
.login-root .unsent-note{display:flex; gap:10px; align-items:flex-start; background:#FFFBEB; border:1.5px solid #FBBF24; color:#78350F; font-size:13px; line-height:1.45; border-radius:10px; padding:10px 12px; margin-bottom:14px}
.login-root .submit{width:100%; height:48px; border:none; border-radius:12px; background:var(--action); color:var(--action-ink); font-weight:600; font-size:15px; cursor:pointer; transition:background .15s, transform .1s}
.login-root .submit:hover:not(:disabled){background:var(--action-hover)}
.login-root .submit:active:not(:disabled){transform:translateY(1px)}
.login-root .submit:disabled{opacity:.6; cursor:default}
.login-root .alt{margin-top:18px; font-size:13.5px; color:var(--pw-muted); text-align:center}
.login-root .alt button{background:none; border:none; padding:0; font:inherit; color:#22808F; font-weight:600; cursor:pointer}
.login-root .alt button:hover{color:#3FB7C9; text-decoration:underline}
.login-root .note{margin-top:16px; font-size:12.5px; color:var(--pw-muted-2); text-align:center; line-height:1.5}
.login-root .consent{display:flex; flex-direction:column; gap:12px; margin:4px 0 18px}
.login-root .consent-row{display:flex; gap:10px; align-items:flex-start; font-size:13px; line-height:1.5; color:var(--pw-ink-2); cursor:pointer}
.login-root .consent-row input{flex:none; width:18px; height:18px; margin-top:1px; accent-color:#22808F; cursor:pointer}
.login-root .consent-row a,.login-root .inline-link{color:#22808F; font-weight:500; text-decoration:underline}
.login-root .consent-row a:hover,.login-root .inline-link:hover{color:#3FB7C9}
.login-root .sent-to{display:block; margin-top:10px; font-size:13px; color:var(--pw-muted)}
.login-root .resend{display:block; margin-top:10px; height:40px; padding:0 16px; border:none; border-radius:10px; background:var(--action); color:var(--action-ink); font:inherit; font-weight:600; font-size:14px; cursor:pointer}
.login-root .resend:hover:not(:disabled){background:var(--action-hover)}
.login-root .resend:disabled{opacity:.6; cursor:default}
.login-root .resend-box{margin-top:26px; padding-top:18px; border-top:1px solid var(--pw-line)}
.login-root .resend-q{font-size:13.5px; color:var(--pw-ink-2); font-weight:500; margin-bottom:10px}
.login-root .resend-box .resend{margin-top:0}
.login-root .inapp-tip{display:block; margin-top:6px; font-size:12.5px; line-height:1.45}
.login-root .sub .inapp-tip{margin-top:10px; color:var(--pw-ink-2)}
.login-root .open-chrome-row{display:flex; justify-content:center; margin-top:16px}
.login-root .open-chrome{display:inline-flex; align-items:center; gap:7px; height:38px; padding:0 14px; border-radius:10px; background:var(--action); color:var(--action-ink); font-size:13px; font-weight:600; text-decoration:none}
.login-root .open-chrome:hover{background:var(--action-hover)}
.login-root .open-chrome svg{width:15px; height:15px}
.login-root .legal-foot{margin-top:22px; text-align:center; font-size:12px; color:var(--pw-muted-2)}
.login-root .legal-foot a{color:var(--pw-muted); text-decoration:none}
.login-root .legal-foot a:hover{color:#22808F; text-decoration:underline}
.login-root .check-badge{width:52px; height:52px; border-radius:14px; background:#ECF8FA; display:grid; place-items:center; margin-bottom:18px}
.login-root .check-badge svg{width:28px; height:28px}
@media (max-width:760px){.login-root .login-rail{display:none}}
/* Dark mode (the app's light/dark setting, kept when signed out): the
   shared colours above change by themselves; the tinted boxes and the teal
   links get dark versions here. The navy brand panel is the same in both. */
html.dark .login-root .note{background:rgba(63,183,201,.12); border-color:rgba(63,183,201,.35)}
html.dark .login-root .err{background:#3A1E22; border-color:#7F2A2A; color:#F0A2A2}
html.dark .login-root .unsent-note{background:#3A2A10; border-color:#B7791F; color:#F5C26B}
html.dark .login-root .linkish, html.dark .login-root .alt button, html.dark .login-root .consent-row a, html.dark .login-root .inline-link, html.dark .login-root .legal-foot a:hover{color:var(--pw-teal)}
html.dark .login-root .check-badge{background:rgba(63,183,201,.14)}
html.dark .login-root .field input{color-scheme:dark}
`;
