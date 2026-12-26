import { useState, type FormEvent } from "react";
import { ArrowLeft, Clapperboard, LoaderCircle, Mail, ShieldCheck } from "lucide-react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { authApi } from "../services/auth";

type AuthMode = "login" | "signup" | "forgot" | "reset";

const modeContent: Record<AuthMode, { title: string; subtitle: string; eyebrow: string }> = {
  login: { title: "Welcome back", subtitle: "Your next favorite is waiting.", eyebrow: "SIGN IN" },
  signup: { title: "Join the conversation", subtitle: "A world of film, seen your way.", eyebrow: "CREATE YOUR ACCOUNT" },
  forgot: { title: "Reset your password", subtitle: "We’ll send a secure link to your inbox.", eyebrow: "ACCOUNT HELP" },
  reset: { title: "Choose a new password", subtitle: "Make it strong, then get back to the stories.", eyebrow: "SECURE YOUR ACCOUNT" },
};

export default function AuthPage({ mode }: { mode: AuthMode }) {
  const { signIn, signUp, error: serviceError } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const activeMode = mode === "forgot" && token ? "reset" : mode;
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const content = modeContent[activeMode];

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setMessage("");
    if (activeMode === "signup" && password !== confirmPassword) {
      setError("Your passwords don’t match.");
      return;
    }
    if (activeMode === "reset" && !token) {
      setError("This reset link is missing its token. Request a new link.");
      return;
    }

    setBusy(true);
    try {
      if (activeMode === "signup") {
        await signUp({ username, email, password });
        navigate("/profile", { replace: true });
      } else if (activeMode === "login") {
        await signIn({ email, password });
        const from = (location.state as { from?: { pathname?: string } } | null)?.from?.pathname;
        navigate(from || "/profile", { replace: true });
      } else if (activeMode === "forgot") {
        await authApi.requestPasswordReset(email);
        setMessage("If an account exists for that email, reset instructions will arrive shortly.");
      } else {
        await authApi.resetPassword(token, password);
        setMessage("Your password has been updated. Sign in with your new password.");
      }
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="page-width auth-page">
      <Link to="/" className="back-link"><ArrowLeft size={15} /> Back to CineScope</Link>
      <section className="auth-card" aria-labelledby="auth-title">
        <div className="auth-card-visual" aria-hidden="true">
          <div className="auth-visual-mark"><Clapperboard size={28} /></div>
          <span>DISCOVER STORIES<br />WORTH SHARING</span>
          <div className="auth-orbit auth-orbit-one" />
          <div className="auth-orbit auth-orbit-two" />
        </div>
        <div className="auth-card-content">
          <span className="eyebrow">{content.eyebrow}</span>
          <h1 id="auth-title">{content.title}</h1>
          <p className="auth-subtitle">{content.subtitle}</p>

          <form className="auth-form" onSubmit={submit}>
            {activeMode === "signup" && (
              <label className="auth-field">
                <span>Username</span>
                <input
                  required
                  minLength={2}
                  maxLength={30}
                  autoComplete="username"
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  placeholder="Your film-loving name"
                />
              </label>
            )}
            {activeMode !== "reset" && (
              <label className="auth-field">
                <span>Email address</span>
                <input
                  required
                  type="email"
                  maxLength={254}
                  autoComplete="email"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  placeholder="you@example.com"
                />
              </label>
            )}
            {(activeMode === "login" || activeMode === "signup" || activeMode === "reset") && (
              <label className="auth-field">
                <span>Password</span>
                <input
                  required
                  type="password"
                  minLength={8}
                  maxLength={128}
                  autoComplete={activeMode === "login" ? "current-password" : "new-password"}
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder={activeMode === "login" ? "Your password" : "At least 8 characters"}
                />
              </label>
            )}
            {activeMode === "signup" && (
              <label className="auth-field">
                <span>Confirm password</span>
                <input
                  required
                  type="password"
                  minLength={8}
                  maxLength={128}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(event) => setConfirmPassword(event.target.value)}
                  placeholder="Enter your password again"
                />
              </label>
            )}
            {activeMode === "login" && (
              <div className="auth-form-row">
                <span className="auth-safe"><ShieldCheck size={14} /> Secure sign-in</span>
                <Link to="/forgot-password">Forgot password?</Link>
              </div>
            )}
            {activeMode === "signup" && <p className="auth-hint">Use at least 8 characters. Your password is stored as a secure hash.</p>}
            {error && <p className="auth-alert auth-alert-error" role="alert">{error}</p>}
            {!error && serviceError && <p className="auth-alert auth-alert-error" role="alert">{serviceError}</p>}
            {message && <p className="auth-alert auth-alert-success" role="status">{message}</p>}
            <button className="button button-primary auth-submit" type="submit" disabled={busy}>
              {busy ? <LoaderCircle size={16} className="auth-spinner" /> : activeMode === "forgot" ? <Mail size={16} /> : null}
              {busy ? "Please wait…" : activeMode === "login" ? "Sign in" : activeMode === "signup" ? "Create account" : activeMode === "forgot" ? "Send reset link" : "Update password"}
            </button>
          </form>

          {activeMode === "login" && <p className="auth-switch">New to CineScope? <Link to="/signup">Create an account</Link></p>}
          {activeMode === "signup" && <p className="auth-switch">Already have an account? <Link to="/login">Sign in</Link></p>}
          {activeMode === "forgot" && <p className="auth-switch">Remembered it? <Link to="/login">Back to sign in</Link></p>}
          {activeMode === "reset" && <p className="auth-switch">Need a new link? <Link to="/forgot-password">Request another</Link></p>}
        </div>
      </section>
    </div>
  );
}
