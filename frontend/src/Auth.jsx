import { useState } from "react";
import {
  Eye,
  EyeOff,
  Globe2,
  ShieldCheck,
  Sparkles,
  UserCheck,
  UserPlus,
  Wand2,
} from "lucide-react";
import DocuMindLogo from "./DocuMindLogo.jsx";
import { apiRequest } from "./api";
import "./Auth.css";

export default function Auth({ onLogin }) {
  const [isLogin, setIsLogin] = useState(true);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setError("");
    setSuccess("");

    const endpoint = isLogin ? "/auth/login" : "/auth/register";
    const payload = isLogin
      ? { email: email.trim(), password }
      : {
          email: email.trim(),
          password,
          full_name: fullName.trim() || null,
        };

    try {
      const data = await apiRequest(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify(payload),
      });

      if (isLogin) {
        if (!data.access_token) {
          throw new Error(
            "Login response did not contain an access_token. Check your backend login response."
          );
        }
        localStorage.setItem("token", data.access_token);
        onLogin(data.access_token);
      } else {
        setIsLogin(true);
        setPassword("");
        setSuccess("Account created successfully! Sign in with your credentials.");
      }
    } catch (err) {
      setError(err.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async (role = "user", createFake = false) => {
    if (loading) return;
    setLoading(true);
    setError("");
    setSuccess("");

    try {
      const data = await apiRequest("/auth/demo-login", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ role, create_fake: createFake }),
      });
      if (!data.access_token) {
        throw new Error("Demo login did not return an access token.");
      }
      localStorage.setItem("token", data.access_token);
      onLogin(data.access_token);
    } catch (err) {
      setError(err.message || "Demo login failed.");
    } finally {
      setLoading(false);
    }
  };

  const fillFakeCredentials = () => {
    const id = Math.floor(1000 + Math.random() * 9000);
    setIsLogin(false);
    setFullName(`Fake User ${id}`);
    setEmail(`fakeuser${id}@demo.com`);
    setPassword("FakePass@123");
    setError("");
    setSuccess("Filled fake credentials! Click Create Account or use Instant Demo below.");
  };

  const switchMode = () => {
    setIsLogin((previous) => !previous);
    setError("");
    setSuccess("");
  };

  return (
    <div className="auth-container">
      <div className="auth-glow auth-glow-1" />
      <div className="auth-glow auth-glow-2" />

      <div className="auth-card">
        <div className="auth-brand">
          <div className="auth-logo">
            <DocuMindLogo size={32} />
          </div>
          <div>
            <h1>DocuMind AI</h1>
          </div>
        </div>

        {/* ONE-CLICK DEMO & FAKE USER LOGIN */}
        <div className="demo-login-box">
          <div className="demo-login-head">
            <Wand2 size={15} />
            <span>Quick Demo Login (Instant Access)</span>
          </div>

          <div className="demo-btn-grid">
            <button
              type="button"
              className="demo-btn user"
              disabled={loading}
              onClick={() => handleDemoLogin("user", false)}
            >
              <UserCheck size={16} />
              <div>
                <strong>Demo User</strong>
                <small>Chat &amp; Upload Docs</small>
              </div>
            </button>

            <button
              type="button"
              className="demo-btn admin"
              disabled={loading}
              onClick={() => handleDemoLogin("admin", false)}
            >
              <ShieldCheck size={16} />
              <div>
                <strong>Demo Admin</strong>
                <small>Users &amp; DB Viewer</small>
              </div>
            </button>

            <button
              type="button"
              className="demo-btn fake"
              disabled={loading}
              onClick={() => handleDemoLogin("user", true)}
            >
              <UserPlus size={16} />
              <div>
                <strong>New Fake User</strong>
                <small>Auto-create guest</small>
              </div>
            </button>
          </div>
        </div>

        <div className="auth-divider">
          <span>or sign in with email</span>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={isLogin ? "active" : ""}
            onClick={() => {
              setIsLogin(true);
              setError("");
            }}
          >
            Sign In
          </button>
          <button
            type="button"
            className={!isLogin ? "active" : ""}
            onClick={() => {
              setIsLogin(false);
              setError("");
            }}
          >
            Create Account
          </button>
        </div>

        {error && (
          <div className="auth-error" role="alert">
            {error}
          </div>
        )}

        {success && (
          <div className="auth-success" role="status">
            {success}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {!isLogin && (
            <div className="form-group">
              <label htmlFor="fullName">Full Name</label>
              <input
                id="fullName"
                type="text"
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                autoComplete="name"
                placeholder="Enter your full name"
              />
            </div>
          )}

          <div className="form-group">
            <label htmlFor="email">Email Address</label>
            <input
              id="email"
              type="text"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              placeholder="you@example.com or fake@demo"
              required
            />
          </div>

          <div className="form-group">
            <label htmlFor="password">Password</label>
            <div className="password-field">
              <input
                id="password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={isLogin ? "current-password" : "new-password"}
                placeholder={isLogin ? "Enter your password" : "Min 4 characters"}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </div>

          <button className="auth-submit" type="submit" disabled={loading}>
            {loading
              ? "Please wait..."
              : isLogin
                ? "Sign In to Workspace"
                : "Create Account"}
          </button>
        </form>

        <div className="auth-features">
          <span>
            <Globe2 size={14} /> Multilingual + Tanglish
          </span>
          <span>
            <Sparkles size={14} /> Source-Cited RAG
          </span>
          <button
            type="button"
            className="fill-fake-pill"
            onClick={fillFakeCredentials}
            disabled={loading}
          >
            <Wand2 size={12} /> Fill Fake User
          </button>
        </div>

        <div className="auth-switch">
          <button onClick={switchMode} type="button" disabled={loading}>
            {isLogin
              ? "Don't have an account? Register"
              : "Already have an account? Sign In"}
          </button>
        </div>
      </div>
    </div>
  );
}