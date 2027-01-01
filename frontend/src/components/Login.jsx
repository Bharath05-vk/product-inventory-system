
import { useState } from "react";

import {
  ArrowRight,
  Box,
  Eye,
  EyeOff,
  KeyRound,
  Layers3,
  PackageCheck,
  UserRound,
  ShieldCheck,
  Users
} from "lucide-react";

import { apiRequest } from "../api.js";

// Brand component
export function Brand() {
  return (
    <div className="brand">

      <div className="brand-icon">
        <Box size={24} strokeWidth={2.3} />
      </div>

      <div>
        <span className="brand-name">
          StockFlow
        </span>

        <span className="brand-caption">
          Inventory management
        </span>
      </div>

    </div>
  );
}

export default function Login({ onLogin }) {

  const [mode, setMode] = useState("login");

  const [role, setRole] = useState("admin");

  const [username, setUsername] = useState("");

  const [password, setPassword] = useState("");

  const [confirmPassword, setConfirmPassword] =
    useState("");

  const [inviteCode, setInviteCode] = useState("");

  const [showPassword, setShowPassword] =
    useState(false);

  const [error, setError] = useState("");

  const [success, setSuccess] = useState("");

  const [busy, setBusy] = useState(false);

  // Change login or signup mode
  function changeMode(newMode) {

    setMode(newMode);
    setError("");
    setSuccess("");
    setPassword("");
    setConfirmPassword("");
    setInviteCode("");

  }

  // Handle login and signup
  async function handleSubmit(event) {

    event.preventDefault();

    setError("");
    setSuccess("");

    // Signup validation
    if (mode === "signup") {

      if (password.length < 12) {

        setError(
          "Password must contain at least 12 characters"
        );

        return;
      }

      if (password !== confirmPassword) {

        setError("Passwords do not match");

        return;
      }
    }

    setBusy(true);

    try {

      // LOGIN
      if (mode === "login") {

        const result = await apiRequest(
          "/api/login",
          "POST",
          {
            username: username.trim(),
            password,
            role
          }
        );

        if (!result.user) {
          throw new Error("Login failed");
        }

        onLogin(result.user);

      }

      // SIGNUP
      else {

        await apiRequest(
          "/api/signup",
          "POST",
          {
            username: username.trim(),
            password,
            role,
            inviteCode
          }
        );

        changeMode("login");

        setSuccess(
          "Account created successfully. Please login."
        );

      }

    } catch (error) {

      setError(error.message);

    } finally {

      setBusy(false);

    }
  }

  return (

    <main className="login-page">

      {/* LEFT SIDE */}
      <section className="login-hero">

        <Brand />

        <div className="hero-content">

          <div
            className="hero-symbol"
            aria-hidden="true"
          >

            <div className="orbit orbit-outer" />

            <div className="orbit orbit-inner" />

            <span className="hero-tile hero-tile-main">
              <Layers3 size={70} strokeWidth={1.4} />
            </span>

            <span className="hero-tile hero-tile-left">
              <Box size={27} />
            </span>

            <span className="hero-tile hero-tile-right">
              <PackageCheck size={31} />
            </span>

          </div>

          <h1>
            Know your stock.
            <br />
            <span>Stay in control.</span>
          </h1>

          <p>
            Manage your inventory, monitor stock levels
            and keep product records organized in one
            workspace.
          </p>

        </div>

        <span className="hero-footer">
          Product Inventory System
        </span>

      </section>

      {/* RIGHT SIDE */}
      <section className="login-form-panel">

        <div className="login-mobile-brand">
          <Brand />
        </div>

        <div className="login-card">

          <div className="login-heading">

            <div className="login-chip">
              <KeyRound size={20} />
            </div>

            <h2>
              {mode === "login"
                ? "Welcome back"
                : "Create account"}
            </h2>

            <p>
              {mode === "login"
                ? "Sign in to your inventory workspace."
                : "Register your inventory account."}
            </p>

          </div>

          {/* Login / Signup switch */}
          <div className="auth-tabs">

            <button
              type="button"
              className={mode === "login" ? "active" : ""}
              disabled={busy}
              onClick={() => changeMode("login")}
            >
              Login
            </button>

            <button
              type="button"
              className={mode === "signup" ? "active" : ""}
              disabled={busy}
              onClick={() => changeMode("signup")}
            >
              Signup
            </button>

          </div>

          {/* Role selection */}
          <div className="role-options">

            <button
              type="button"
              className={
                role === "admin"
                  ? "role-card selected"
                  : "role-card"
              }
              aria-pressed={role === "admin"}
              disabled={busy}
              onClick={() => setRole("admin")}
            >

              <ShieldCheck size={24} />
              <strong>Admin</strong>
              <span>Full access</span>

            </button>

            <button
              type="button"
              className={
                role === "staff"
                  ? "role-card selected"
                  : "role-card"
              }
              aria-pressed={role === "staff"}
              disabled={busy}
              onClick={() => setRole("staff")}
            >

              <Users size={24} />
              <strong>Staff</strong>
              <span>Restricted access</span>

            </button>

          </div>

          <form
            className="login-form"
            onSubmit={handleSubmit}
          >

            {/* Username */}
            <label htmlFor="username">
              Username
            </label>

            <div className="input-icon">

              <UserRound size={18} />

              <input
                id="username"
                value={username}
                autoComplete="username"
                onChange={e =>
                  setUsername(e.target.value)
                }
                placeholder="Enter username"
                maxLength={50}
                required
              />

            </div>

            {/* Password */}
            <label htmlFor="password">
              Password
            </label>

            <div className="input-icon">

              <KeyRound size={18} />

              <input
                id="password"
                type={showPassword ? "text" : "password"}
                autoComplete={
                  mode === "login"
                    ? "current-password"
                    : "new-password"
                }
                value={password}
                onChange={e =>
                  setPassword(e.target.value)
                }
                placeholder="Enter password"
                required
              />

              <button
                type="button"
                className="icon-button eye-button"
                aria-label={
                  showPassword
                    ? "Hide password"
                    : "Show password"
                }
                onClick={() =>
                  setShowPassword(!showPassword)
                }
              >
                {showPassword
                  ? <EyeOff size={19} />
                  : <Eye size={19} />}
              </button>

            </div>

            {/* Additional signup fields */}
            {mode === "signup" && (

              <>

                <label htmlFor="confirmPassword">
                  Confirm password
                </label>

                <div className="input-icon">

                  <KeyRound size={18} />

                  <input
                    id="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={e =>
                      setConfirmPassword(e.target.value)
                    }
                    placeholder="Re-enter password"
                    required
                  />

                </div>

                <label htmlFor="inviteCode">
                  Invitation code
                </label>

                <div className="input-icon">

                  <ShieldCheck size={18} />

                  <input
                    id="inviteCode"
                    type="password"
                    value={inviteCode}
                    onChange={e =>
                      setInviteCode(e.target.value)
                    }
                    placeholder="Enter signup code"
                    autoComplete="off"
                    required
                  />

                </div>

              </>

            )}

            {/* Error message */}
            {error && (
              <p className="form-error" role="alert">
                {error}
              </p>
            )}

            {/* Success message */}
            {success && (
              <p className="form-success" role="status">
                {success}
              </p>
            )}

            {/* Submit button */}
            <button
              type="submit"
              className="button button-primary login-submit"
              disabled={busy}
            >

              {busy
                ? "Please wait..."
                : mode === "login"
                  ? "Sign in"
                  : "Create account"}

              <ArrowRight size={18} />

            </button>

          </form>

        </div>

      </section>

    </main>

  );
}
