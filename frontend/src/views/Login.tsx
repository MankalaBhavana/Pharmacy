import React, { useState } from "react";
import hospaiLogo from "../assets/hospai_login_logo_clean.jpg";
import kalpraLogo from "../assets/kalpra_logo_clean.png";

interface LoginProps {
  onLogin: () => void;
}

interface PharmacyPlusMotifProps {
  className: string;
  size?: number;
}

/** Subtle architectural pharmacy plus symbol used in the login background. */
function PharmacyPlusMotif({ className, size = 48 }: PharmacyPlusMotifProps) {
  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
    >
      <path
        d="M19 8H29V19H40V29H29V40H19V29H8V19H19V8Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export default function Login({ onLogin }: LoginProps) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [forgotModal, setForgotModal] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const userVal = username.trim();
    const passVal = password;

    if (!userVal || !passVal) {
      setError("Please enter both your username and password.");
      return;
    }

    setError(null);
    setIsSubmitting(true);

    if (rememberMe) {
      localStorage.setItem("hospai_remember_user", userVal);
    } else {
      localStorage.removeItem("hospai_remember_user");
    }

    setTimeout(() => {
      setIsSubmitting(false);
      localStorage.setItem("hospai_authenticated", "true");
      onLogin();
    }, 600);
  };

  return (
    <div className="ps-login-page">
      {/* Subtle Architectural Pharmacy Background Motifs */}
      <div className="ps-bg-motifs" aria-hidden="true">
        {/* Top-right Clean Medical Cross */}
        <PharmacyPlusMotif className="animate-plus-blink-1 ps-cross-svg" size={48} />

        {/* Top-left Pharmacy Plus */}
        <PharmacyPlusMotif className="animate-plus-blink-2 ps-cross-top-left" size={36} />

        {/* Mid-left Pharmacy Plus */}
        <PharmacyPlusMotif className="animate-plus-blink-3 ps-cross-mid-left" size={28} />

        {/* Mid-right Pharmacy Plus */}
        <PharmacyPlusMotif className="animate-plus-blink-2 ps-cross-mid-right" size={40} />

        {/* Upper-right Subtle Crimson Plus */}
        <PharmacyPlusMotif className="animate-plus-blink-1 ps-cross-upper-accent" size={24} />

        {/* Bottom-right Pharmacy Plus */}
        <PharmacyPlusMotif className="animate-plus-blink-3 ps-cross-bottom-right" size={34} />

        {/* Bottom-left Clean Pharmacy Capsule */}
        <svg
          className="animate-subtle-float-delayed ps-capsule-svg"
          width="44"
          height="44"
          viewBox="0 0 44 44"
          fill="none"
        >
          <rect
            x="14"
            y="6"
            width="16"
            height="32"
            rx="8"
            transform="rotate(35 22 22)"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <line
            x1="14"
            y1="22"
            x2="30"
            y2="22"
            transform="rotate(35 22 22)"
            stroke="currentColor"
            strokeWidth="1.5"
          />
        </svg>
      </div>

      {/* Main Authentication Card Wrapper */}
      <div className="ps-card-wrapper">
        <article
          data-component-id="card-elevated"
          data-component-type="card"
          data-component-variant="elevated"
          className="animate-card-settle ps-login-card"
        >
          {/* Crisp Clinical Top Accent Bar */}
          <div className="ps-top-accent-bar" />

          <div className="ps-card-inner">
            {/* Brand Header */}
            <header className="ps-brand-header">
              {/* Exact HospAI Logo */}
              <div className="animate-logo-settle ps-logo-box">
                <img
                  src={hospaiLogo}
                  alt="HospAI — AI-Driven Healthcare Optimization"
                  className="ps-hospai-logo"
                />
              </div>

              {/* Pharmacy Store Pill & Screen Title */}
              <div className="ps-portal-pill-section">
                <div className="ps-portal-pill">
                  <span className="material-symbols-outlined ps-pill-ico animate-pulse-breath">
                    local_pharmacy
                  </span>
                  <span className="ps-pill-text">Pharmacy Store Portal</span>
                  <svg
                    width="18"
                    height="12"
                    viewBox="0 0 18 12"
                    fill="none"
                    aria-hidden="true"
                    className="ps-ecg-svg"
                  >
                    <path
                      d="M1 6H4.5L6.5 2L9.5 10L11.5 6H17"
                      stroke="currentColor"
                      strokeOpacity="0.25"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                    <path
                      className="animate-pulse-glide"
                      d="M1 6H4.5L6.5 2L9.5 10L11.5 6H17"
                      stroke="currentColor"
                      strokeWidth="1.4"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </div>

                <h1 className="ps-screen-title">Pharmacy Store Login</h1>
                <p className="ps-screen-subtitle">Enter your credentials to continue</p>
              </div>
            </header>

            {/* Login Form */}
            <form id="pharmacy-login-form" onSubmit={handleSubmit} className="ps-form" noValidate>
              {/* Username or Email ID */}
              <label
                data-component-id="input-field-icon"
                data-component-type="input-field"
                data-component-variant="with-icon"
                className="animate-field-1 ps-field-group"
              >
                <span className="ps-field-label">Username or Email ID</span>
                <div className="ps-input-wrap">
                  <span aria-hidden="true" className="material-symbols-outlined ps-input-icon">
                    person
                  </span>
                  <input
                    id="username-input"
                    data-testid="login-username"
                    type="text"
                    name="username"
                    autoComplete="username"
                    placeholder="Enter username or email"
                    value={username}
                    onChange={(e) => {
                      setUsername(e.target.value);
                      if (error) setError(null);
                    }}
                    required
                    className="ps-input"
                  />
                </div>
              </label>

              {/* Password */}
              <label
                data-component-id="input-field-password"
                data-component-type="input-field"
                data-component-variant="with-icon"
                className="animate-field-2 ps-field-group"
              >
                <span className="ps-field-label">Password</span>
                <div className="ps-input-wrap">
                  <span aria-hidden="true" className="material-symbols-outlined ps-input-icon">
                    lock
                  </span>
                  <input
                    id="password-input"
                    data-testid="login-password"
                    type={showPassword ? "text" : "password"}
                    name="password"
                    autoComplete="current-password"
                    placeholder="Enter password"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    required
                    className="ps-input has-toggle"
                  />
                  <button
                    id="toggle-password-btn"
                    data-testid="toggle-password"
                    data-component-id="button-icon"
                    data-component-type="button"
                    data-component-variant="icon"
                    type="button"
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    aria-pressed={showPassword}
                    onClick={() => setShowPassword(!showPassword)}
                    className="ps-toggle-btn"
                  >
                    <span id="toggle-password-icon" className="material-symbols-outlined ps-toggle-icon">
                      {showPassword ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                </div>
              </label>

              {/* Inline Validation Feedback */}
              {error && (
                <p
                  id="form-feedback"
                  role="alert"
                  className="ps-form-feedback animate-gentle-shake"
                >
                  {error}
                </p>
              )}

              {/* Remember Me & Forgot Password Row */}
              <div className="animate-field-3 ps-row-options">
                <label
                  data-component-id="checkbox-standard"
                  data-component-type="checkbox"
                  data-component-variant="standard"
                  className="ps-checkbox-label"
                >
                  <input
                    type="checkbox"
                    data-testid="login-remember"
                    name="remember"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="ps-checkbox"
                  />
                  <span className="ps-checkbox-text">Remember me</span>
                </label>

                <button
                  type="button"
                  data-testid="forgot-password-link"
                  onClick={() => setForgotModal(true)}
                  className="ps-forgot-link"
                >
                  Forgot password?
                </button>
              </div>

              {/* Primary Sign In Action */}
              <button
                id="signin-btn"
                data-testid="login-submit"
                data-component-id="button-primary"
                data-component-type="button"
                data-component-variant="primary"
                type="submit"
                disabled={isSubmitting}
                className="animate-field-3 ps-submit-btn"
              >
                {isSubmitting && (
                  <span
                    id="signin-spinner"
                    className="ps-spinner animate-subtle-spin"
                    aria-hidden="true"
                  />
                )}
                <span id="signin-label">
                  {isSubmitting ? "Signing In..." : "Sign In"}
                </span>
              </button>
            </form>
          </div>
        </article>
      </div>

      {/* Powered by Kalpra Tech Footer */}
      <footer className="animate-footer-settle ps-footer">
        <span className="ps-powered-by">Powered by</span>
        <div className="ps-kalpra-wrap">
          <img
            src={kalpraLogo}
            alt="Kalpra Tech — Your AI & Gen AI Partner"
            className="ps-kalpra-logo"
          />
        </div>
        <p className="ps-copyright">
          © 2026 Kalpra Tech Solutions. All rights reserved.
        </p>
      </footer>

      {/* Forgot Password Modal */}
      {forgotModal && (
        <div className="modal-backdrop" onClick={() => setForgotModal(false)}>
          <div
            className="modal-box"
            style={{ maxWidth: "400px" }}
            onClick={(e) => e.stopPropagation()}
          >
            <h3 style={{ margin: "0 0 8px", color: "#1B365D" }}>Reset Password</h3>
            <p style={{ color: "#64748b", fontSize: "13px", lineHeight: "1.5" }}>
              To recover your credentials, please contact the hospital IT Administrator or System Superuser to issue a temporary PIN.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "18px" }}>
              <button
                className="ps-submit-btn"
                style={{ width: "auto", padding: "8px 20px" }}
                onClick={() => setForgotModal(false)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
