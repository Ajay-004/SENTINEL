import React, { useState } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpenCheck,
  Building2,
  Eye,
  EyeOff,
  KeyRound,
  LockKeyhole,
  Mail,
  Phone,
  ShieldCheck,
  UserRound,
} from "lucide-react";
import { useAuth } from "../context/AuthContext";
import ThemeToggle from "../components/ThemeToggle";
import { Badge, Button, Field, FullScreenLoader, Input, cn } from "../components/ui";

function friendlyAuthError(error) {
  const code = error?.code || "";
  const map = {
    "auth/invalid-credential": "Username or password is incorrect.",
    "auth/user-not-found": "Username or password is incorrect.",
    "auth/wrong-password": "Username or password is incorrect.",
    "auth/invalid-email": "Enter your work email as the username.",
    "auth/email-already-in-use": "An account with this email already exists.",
    "auth/weak-password": "Use a password with at least 8 characters.",
    "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
    "auth/operation-not-allowed": "This sign-in method is not enabled in Firebase.",
    "auth/network-request-failed": "Network error. Check your connection and try again.",
  };
  return map[code] || error?.message || "Authentication failed. Please try again.";
}

function PasswordToggle({ show, onToggle }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-md hover:bg-[var(--surface-3)]"
      aria-label={show ? "Hide password" : "Show password"}
    >
      {show ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  );
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const NAME_RE = /^[A-Za-z][A-Za-z .'-]{1,58}[A-Za-z.]$/;

function isValidEmail(value) {
  return EMAIL_RE.test(String(value || "").trim());
}

function normalizePhone(value) {
  return String(value || "").replace(/\D/g, "");
}

function passwordIssues(password) {
  const value = String(password || "");
  const issues = [];
  if (value.length < 8) issues.push("at least 8 characters");
  if (!/[A-Za-z]/.test(value)) issues.push("a letter");
  if (!/\d/.test(value)) issues.push("a number");
  return issues;
}

export default function AuthPage({ mode = "login" }) {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { profile, loading, verifying, login, signup, logout } = useAuth();

  const [employeeMode, setEmployeeMode] = useState(mode === "signup" ? "signup" : "login");
  const [loginForm, setLoginForm] = useState({ username: "", password: "" });
  const [signupForm, setSignupForm] = useState({ name: "", email: "", phone: "", password: "", confirm: "" });
  const [adminForm, setAdminForm] = useState({ username: "", password: "" });
  const [showEmployeePassword, setShowEmployeePassword] = useState(false);
  const [showAdminPassword, setShowAdminPassword] = useState(false);
  const [employeeBusy, setEmployeeBusy] = useState(false);
  const [adminBusy, setAdminBusy] = useState(false);
  const [employeeError, setEmployeeError] = useState("");
  const [adminError, setAdminError] = useState("");
  const [employeeSuccess, setEmployeeSuccess] = useState("");
  const [adminSuccess, setAdminSuccess] = useState("");

  const adminHighlight = searchParams.get("tab") === "admin";

  if (loading || verifying) return <FullScreenLoader label="Checking secure session…" />;
  if (profile) {
    return <Navigate to={profile.role === "admin" ? "/admin/documents" : "/app/assistant"} replace />;
  }

  function updateLogin(field, value) {
    setLoginForm((current) => ({ ...current, [field]: value }));
  }
  function updateSignup(field, value) {
    setSignupForm((current) => ({ ...current, [field]: value }));
  }
  function updateAdmin(field, value) {
    setAdminForm((current) => ({ ...current, [field]: value }));
  }

  function goLater(path) {
    window.setTimeout(() => navigate(path, { replace: true }), 900);
  }

  async function handleEmployeeLogin(event) {
    event.preventDefault();
    setEmployeeError("");
    setEmployeeSuccess("");
    const email = loginForm.username.trim().toLowerCase();
    if (!email || !loginForm.password) {
      setEmployeeError("Enter your username and password.");
      return;
    }
    if (!isValidEmail(email)) {
      setEmployeeError("Enter a valid email address (example: you@company.com).");
      return;
    }
    if (loginForm.password.length < 8) {
      setEmployeeError("Password must be at least 8 characters.");
      return;
    }
    setEmployeeBusy(true);
    try {
      const nextProfile = await login(email, loginForm.password);
      if (nextProfile?.role === "admin") {
        await logout();
        setEmployeeError("This is an administrator account. Please sign in from the Administrator section.");
        return;
      }
      setEmployeeSuccess(`Welcome, ${nextProfile?.name || "employee"}! Redirecting to your workspace…`);
      goLater("/app/assistant");
    } catch (caught) {
      setEmployeeError(friendlyAuthError(caught));
    } finally {
      setEmployeeBusy(false);
    }
  }

  async function handleSignup(event) {
    event.preventDefault();
    setEmployeeError("");
    setEmployeeSuccess("");
    const name = signupForm.name.trim().replace(/\s+/g, " ");
    const email = signupForm.email.trim().toLowerCase();
    const phone = signupForm.phone.trim();
    const phoneDigits = normalizePhone(phone);

    if (!name) return setEmployeeError("Enter your full name.");
    if (name.length < 2 || name.length > 60 || !NAME_RE.test(name)) {
      return setEmployeeError("Enter a valid full name (letters only, at least 2 characters).");
    }
    if (!email) return setEmployeeError("Enter your email address.");
    if (!isValidEmail(email)) return setEmployeeError("Enter a valid email address (example: you@company.com).");
    if (!phoneDigits) return setEmployeeError("Enter your phone number.");
    if (phoneDigits.length !== 10) return setEmployeeError("Enter a valid 10-digit phone number.");
    const pwIssues = passwordIssues(signupForm.password);
    if (pwIssues.length) {
      return setEmployeeError(`Password must contain ${pwIssues.join(", ")}.`);
    }
    if (signupForm.password !== signupForm.confirm) return setEmployeeError("Passwords do not match. Please re-enter.");
    setEmployeeBusy(true);
    try {
      const nextProfile = await signup({
        name,
        email,
        phone: phoneDigits,
        password: signupForm.password,
      });
      if (nextProfile?.role === "admin") {
        await logout();
        setEmployeeError("This email is reserved for an administrator. Please sign in from the Administrator section.");
        return;
      }
      setEmployeeSuccess(`Account created for ${nextProfile?.name || "you"}! Redirecting to your workspace…`);
      goLater("/app/assistant");
    } catch (caught) {
      setEmployeeError(friendlyAuthError(caught));
    } finally {
      setEmployeeBusy(false);
    }
  }

  async function handleAdminLogin(event) {
    event.preventDefault();
    setAdminError("");
    setAdminSuccess("");
    const email = adminForm.username.trim().toLowerCase();
    if (!email || !adminForm.password) {
      setAdminError("Enter your admin username and password.");
      return;
    }
    if (!isValidEmail(email)) {
      setAdminError("Enter a valid admin email address (example: admin@company.com).");
      return;
    }
    if (adminForm.password.length < 8) {
      setAdminError("Password must be at least 8 characters.");
      return;
    }
    setAdminBusy(true);
    try {
      const nextProfile = await login(email, adminForm.password);
      if (nextProfile?.role !== "admin") {
        await logout();
        setAdminError("This account does not have administrator access. Please use the Employee section.");
        return;
      }
      setAdminSuccess(`Welcome, ${nextProfile?.name || "administrator"}! Redirecting to the admin console…`);
      goLater("/admin/documents");
    } catch (caught) {
      setAdminError(friendlyAuthError(caught));
    } finally {
      setAdminBusy(false);
    }
  }

  const employeePasswordType = showEmployeePassword ? "text" : "password";
  const adminPasswordType = showAdminPassword ? "text" : "password";

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[var(--bg)]">
      <div className="relative shrink-0 overflow-hidden border-b-[3px] border-[var(--border)] bg-[var(--surface)]">
        <div className="nb-grid-bg absolute inset-0 opacity-40" />
        <div className="relative mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/" className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] nb-muted hover:text-[var(--ink)]">
            <ArrowLeft size={14} /> Back to home
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            
          </div>
        </div>
      </div>

      <main className="nb-scroll mx-auto min-h-0 w-full max-w-6xl flex-1 overflow-y-auto px-4 py-6 sm:py-10">
        
        <div className="grid gap-5 lg:grid-cols-2">
          <section className="nb-card flex flex-col overflow-hidden">
            <div className="border-b-[3px] border-[var(--border)] bg-[var(--surface-2)] px-5 py-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="grid h-10 w-10 place-items-center rounded-xl border-[3px] border-[var(--border)] bg-[var(--cyan)] text-[#111]">
                    <UserRound size={18} />
                  </div>
                  <div>
                    <p className="text-[0.58rem] font-black uppercase tracking-[0.2em] nb-muted">Section one</p>
                    <h2 className="display text-xl font-black">Employee</h2>
                  </div>
                </div>
                <Badge tone="cyan">Employee access</Badge>
              </div>
              <div className="mt-4 grid grid-cols-2 gap-1.5 rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] p-1">
                {[
                  { key: "login", label: "Login" },
                  { key: "signup", label: "Sign up" },
                ].map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => {
                      setEmployeeMode(item.key);
                      setEmployeeError("");
                    }}
                    className={cn(
                      "rounded-lg px-3 py-2 text-xs font-black uppercase tracking-wide transition-all",
                      employeeMode === item.key
                        ? "bg-[var(--violet)] text-white shadow-[2px_2px_0_var(--shadow-color)]"
                        : "text-[var(--ink-soft)] hover:bg-[var(--surface-2)]",
                    )}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 p-5">
              {employeeMode === "login" ? (
                <form onSubmit={handleEmployeeLogin} className="space-y-3.5">
                  <Field label="Username" required hint="Use your registered work email address.">
                    <div className="relative">
                      <UserRound size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
                      <Input
                        type="email"
                        value={loginForm.username}
                        onChange={(event) => updateLogin("username", event.target.value.trimStart())}
                        placeholder="you@company.com"
                        autoComplete="username"
                        className="!pl-10"
                        maxLength={120}
                        required
                      />
                    </div>
                  </Field>
                  <Field label="Password" required hint="Minimum 8 characters.">
                    <div className="relative">
                      <KeyRound size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
                      <Input
                        type={employeePasswordType}
                        value={loginForm.password}
                        onChange={(event) => updateLogin("password", event.target.value)}
                        placeholder="Your password"
                        autoComplete="current-password"
                        className="!pl-10 !pr-11"
                        minLength={8}
                        maxLength={128}
                        required
                      />
                      <PasswordToggle
                        show={showEmployeePassword}
                        onToggle={() => setShowEmployeePassword((value) => !value)}
                      />
                    </div>
                  </Field>

                  {employeeError ? (
                    <div className="rounded-xl border-2 border-[var(--danger)] bg-[var(--danger)]/10 px-3 py-2 text-xs font-bold text-[var(--danger)]">
                      {employeeError}
                    </div>
                  ) : null}
                  {employeeSuccess ? (
                    <div className="rounded-xl border-2 border-[var(--lime)] bg-[var(--lime)]/25 px-3 py-2 text-xs font-bold">
                      {employeeSuccess}
                    </div>
                  ) : null}

                  <Button type="submit" variant="primary" size="lg" loading={employeeBusy} className="w-full">
                    Employee sign in <ArrowRight size={16} />
                  </Button>
                  <p className="text-center text-xs font-semibold nb-muted">
                    New employee?{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setEmployeeMode("signup");
                        setEmployeeError("");
                      }}
                      className="font-black text-[var(--violet)] hover:underline"
                    >
                      Create an account
                    </button>
                  </p>
                </form>
              ) : (
                <form onSubmit={handleSignup} className="space-y-3.5">
                  <Field label="Full name" required hint="Use your real name (letters, spaces, . ' -).">
                    <div className="relative">
                      <UserRound size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
                      <Input
                        value={signupForm.name}
                        onChange={(event) => updateSignup("name", event.target.value.replace(/[^A-Za-z .'-]/g, "").slice(0, 60))}
                        placeholder="Aditi Sharma"
                        autoComplete="name"
                        className="!pl-10"
                        minLength={2}
                        maxLength={60}
                        required
                      />
                    </div>
                  </Field>
                  <Field label="Email" required hint="Enter a valid work email address.">
                    <div className="relative">
                      <Mail size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
                      <Input
                        type="email"
                        value={signupForm.email}
                        onChange={(event) => updateSignup("email", event.target.value.trimStart())}
                        placeholder="you@company.com"
                        autoComplete="email"
                        className="!pl-10"
                        maxLength={120}
                        required
                      />
                    </div>
                  </Field>
                  <Field label="Phone number" required hint="Enter 10 digits.">
                    <div className="relative">
                      <Phone size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
                      <Input
                        type="tel"
                        inputMode="numeric"
                        value={signupForm.phone}
                        onChange={(event) => updateSignup("phone", event.target.value.replace(/\D/g, "").slice(0, 10))}
                        placeholder="9876543210"
                        autoComplete="tel"
                        className="!pl-10"
                        minLength={10}
                        maxLength={10}
                        pattern="[0-9]{10}"
                        required
                      />
                    </div>
                  </Field>
                  <div className="grid gap-3.5 sm:grid-cols-2">
                    <Field label="Password" required hint="8+ chars, include a letter and a number.">
                      <div className="relative">
                        <KeyRound size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
                        <Input
                          type={employeePasswordType}
                          value={signupForm.password}
                          onChange={(event) => updateSignup("password", event.target.value)}
                          placeholder="8+ characters"
                          autoComplete="new-password"
                          className="!pl-10 !pr-11"
                          minLength={8}
                          maxLength={128}
                          required
                        />
                        <PasswordToggle
                          show={showEmployeePassword}
                          onToggle={() => setShowEmployeePassword((value) => !value)}
                        />
                      </div>
                    </Field>
                    <Field label="Confirm password" required hint="Re-enter the same password.">
                      <div className="relative">
                        <LockKeyhole size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
                        <Input
                          type={employeePasswordType}
                          value={signupForm.confirm}
                          onChange={(event) => updateSignup("confirm", event.target.value)}
                          placeholder="Repeat password"
                          autoComplete="new-password"
                          className="!pl-10"
                          minLength={8}
                          maxLength={128}
                          required
                        />
                      </div>
                    </Field>
                  </div>

                  {employeeError ? (
                    <div className="rounded-xl border-2 border-[var(--danger)] bg-[var(--danger)]/10 px-3 py-2 text-xs font-bold text-[var(--danger)]">
                      {employeeError}
                    </div>
                  ) : null}
                  {employeeSuccess ? (
                    <div className="rounded-xl border-2 border-[var(--lime)] bg-[var(--lime)]/25 px-3 py-2 text-xs font-bold">
                      {employeeSuccess}
                    </div>
                  ) : null}

                  <Button type="submit" variant="primary" size="lg" loading={employeeBusy} className="w-full">
                    Create employee account <ArrowRight size={16} />
                  </Button>
                  <p className="text-center text-xs font-semibold nb-muted">
                    Already registered?{" "}
                    <button
                      type="button"
                      onClick={() => {
                        setEmployeeMode("login");
                        setEmployeeError("");
                      }}
                      className="font-black text-[var(--violet)] hover:underline"
                    >
                      Sign in
                    </button>
                  </p>
                </form>
              )}
            </div>
          </section>

          <section
            className={cn(
              "nb-card flex flex-col overflow-hidden transition-shadow",
              adminHighlight && "ring-4 ring-[var(--violet)]",
            )}
          >
            <div className="border-b-[3px] border-[var(--border)] bg-[var(--violet)] px-5 py-4 text-white">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="grid h-10 w-10 place-items-center rounded-xl border-[3px] border-white/80 bg-white/15">
                    <ShieldCheck size={18} />
                  </div>
                  <div>
                    <p className="text-[0.58rem] font-black uppercase tracking-[0.2em] text-white/70">Section two</p>
                    <h2 className="display text-xl font-black">Administrator</h2>
                  </div>
                </div>
                <span className="nb-chip !border-white/70 !bg-white/15 !text-white">Admin only</span>
              </div>
              <p className="mt-3 text-xs font-semibold text-white/80">
                Admin accounts are provisioned by the organisation. This section is login only.
              </p>
            </div>

            <div className="flex flex-1 flex-col justify-center p-5">
              <form onSubmit={handleAdminLogin} className="space-y-3.5">
                <Field label="Username" required hint="Admin username / work email.">
                  <div className="relative">
                    <ShieldCheck size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
                    <Input
                      type="email"
                      value={adminForm.username}
                      onChange={(event) => updateAdmin("username", event.target.value.trimStart())}
                      placeholder="admin@company.com"
                      autoComplete="username"
                      className="!pl-10"
                      maxLength={120}
                      required
                    />
                  </div>
                </Field>
                <Field label="Password" required hint="Minimum 8 characters.">
                  <div className="relative">
                    <KeyRound size={16} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 nb-muted" />
                    <Input
                      type={adminPasswordType}
                      value={adminForm.password}
                      onChange={(event) => updateAdmin("password", event.target.value)}
                      placeholder="Admin password"
                      autoComplete="current-password"
                      className="!pl-10 !pr-11"
                      minLength={8}
                      maxLength={128}
                      required
                    />
                    <PasswordToggle
                      show={showAdminPassword}
                      onToggle={() => setShowAdminPassword((value) => !value)}
                    />
                  </div>
                </Field>

                {adminError ? (
                  <div className="rounded-xl border-2 border-[var(--danger)] bg-[var(--danger)]/10 px-3 py-2 text-xs font-bold text-[var(--danger)]">
                    {adminError}
                  </div>
                ) : null}
                {adminSuccess ? (
                  <div className="rounded-xl border-2 border-[var(--lime)] bg-[var(--lime)]/25 px-3 py-2 text-xs font-bold">
                    {adminSuccess}
                  </div>
                ) : null}

                <Button type="submit" variant="primary" size="lg" loading={adminBusy} className="w-full">
                  Admin sign in <ArrowRight size={16} />
                </Button>
                <div className="flex items-start gap-2 rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] px-3 py-2.5">
                  <LockKeyhole size={14} className="mt-0.5 shrink-0" />
                  <p className="text-[0.68rem] font-semibold leading-relaxed nb-muted">
                    Administrator roles are verified server-side from MongoDB. They can never be self-selected on this
                    form.
                  </p>
                </div>
              </form>
            </div>

            <div className="border-t-2 border-[var(--border-soft)] bg-[var(--surface-2)] px-5 py-3">
              <div className="flex flex-wrap items-center gap-3 text-[0.62rem] font-bold uppercase tracking-wide nb-muted">
                <span className="inline-flex items-center gap-1"><BookOpenCheck size={12} /> Document ingestion</span>
                <span className="inline-flex items-center gap-1"><Building2 size={12} /> User management</span>
                <span className="inline-flex items-center gap-1"><BadgeCheck size={12} /> Gap analytics</span>
              </div>
            </div>
          </section>
        </div>

        <div className="mx-auto mt-6 flex max-w-2xl items-start gap-2 rounded-xl border-2 border-[var(--border-soft)] bg-[var(--surface-2)] px-3 py-2.5">
          <LockKeyhole size={14} className="mt-0.5 shrink-0" />
          <p className="text-[0.68rem] font-semibold leading-relaxed nb-muted">
            All accounts and sign-up details are stored securely in MongoDB. Identity is handled by Firebase
            Authentication and roles are loaded from the server on every request.
          </p>
        </div>
      </main>
    </div>
  );
}
