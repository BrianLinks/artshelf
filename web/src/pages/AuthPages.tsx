import { useState, type FormEvent } from "react";
import { api } from "../api";
import { useAuth } from "../auth";
import { ErrorNotice } from "../components/Notice";
import { navigate } from "../hooks";
import { href } from "../lib/router";

function destination(query: URLSearchParams): string {
  const next = query.get("next") ?? "";
  // Only in-app paths; the hash router cannot leave the site, but keep the check explicit.
  return next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

export function LoginPage({ query }: { query: URLSearchParams }) {
  const { login } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<unknown>(undefined);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await login(email, password);
      navigate(destination(query));
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel narrow" onSubmit={(event) => void submit(event)}>
      <h1>Log in</h1>
      <ErrorNotice error={error} />
      <label>
        Email
        <input type="email" value={email} autoComplete="email" required onChange={(event) => setEmail(event.target.value)} />
      </label>
      <label>
        Password
        <input type="password" value={password} autoComplete="current-password" required onChange={(event) => setPassword(event.target.value)} />
      </label>
      <button type="submit" disabled={busy}>
        Log in
      </button>
      <p className="muted">
        New here? <a href={href("/register")}>Create an account</a>
      </p>
      <p className="muted">Forgot your password? Ask an administrator for a one-time reset link.</p>
    </form>
  );
}

export function ResetPage({ query }: { query: URLSearchParams }) {
  const token = query.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<unknown>(undefined);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    if (password !== confirm) {
      setError(new Error("The two passwords do not match."));
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await api.post("/auth/reset-password", { token, password });
      setDone(true);
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <section className="panel narrow">
        <h1>Password changed</h1>
        <p>
          You can now <a href={href("/login")}>log in</a> with your new password. You were signed out everywhere else.
        </p>
      </section>
    );
  }
  if (token === "") {
    return (
      <section className="panel narrow">
        <h1>Reset your password</h1>
        <ErrorNotice error={new Error("This link is missing its code. Ask an administrator for a new reset link.")} />
      </section>
    );
  }
  return (
    <form className="panel narrow" onSubmit={(event) => void submit(event)}>
      <h1>Choose a new password</h1>
      <ErrorNotice error={error} />
      <label>
        New password (at least 12 characters)
        <input type="password" value={password} minLength={12} autoComplete="new-password" required onChange={(event) => setPassword(event.target.value)} />
      </label>
      <label>
        Repeat it
        <input type="password" value={confirm} minLength={12} autoComplete="new-password" required onChange={(event) => setConfirm(event.target.value)} />
      </label>
      <button type="submit" disabled={busy}>
        Change password
      </button>
    </form>
  );
}

export function RegisterPage() {
  const { register } = useAuth();
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<"client" | "artist">("client");
  const [error, setError] = useState<unknown>(undefined);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent): Promise<void> => {
    event.preventDefault();
    setBusy(true);
    setError(undefined);
    try {
      await register({ email, password, displayName, role });
      navigate("/");
    } catch (failure) {
      setError(failure);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="panel narrow" onSubmit={(event) => void submit(event)}>
      <h1>Create an account</h1>
      <ErrorNotice error={error} />
      <label>
        Display name
        <input value={displayName} maxLength={80} required onChange={(event) => setDisplayName(event.target.value)} />
      </label>
      <label>
        Email
        <input type="email" value={email} autoComplete="email" required onChange={(event) => setEmail(event.target.value)} />
      </label>
      <label>
        Password (at least 12 characters)
        <input type="password" value={password} minLength={12} autoComplete="new-password" required onChange={(event) => setPassword(event.target.value)} />
      </label>
      <fieldset>
        <legend>I want to</legend>
        <label className="inline">
          <input type="radio" name="role" checked={role === "client"} onChange={() => setRole("client")} /> Buy artwork and commission artists
        </label>
        <label className="inline">
          <input type="radio" name="role" checked={role === "artist"} onChange={() => setRole("artist")} /> Sell my art and take commissions
        </label>
      </fieldset>
      <button type="submit" disabled={busy}>
        Register
      </button>
      <p className="muted">
        Already registered? <a href={href("/login")}>Log in</a>
      </p>
    </form>
  );
}
