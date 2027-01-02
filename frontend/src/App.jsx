
import { useState, useEffect } from "react";

import Login from "./components/Login.jsx";
import Dashboard from "./components/Dashboard.jsx";

import { apiRequest } from "./api.js";

export default function App() {

  const [user, setUser] = useState(null);

  const [loading, setLoading] = useState(true);

  const [error, setError] = useState("");

  // Check session when application starts
  useEffect(() => {

    checkSession();

    function handleSessionExpired() {
      setUser(null);
    }

    window.addEventListener(
      "session-expired",
      handleSessionExpired
    );

    return () => {
      window.removeEventListener(
        "session-expired",
        handleSessionExpired
      );
    };

  }, []);

  async function checkSession() {

    setLoading(true);
    setError("");

    try {

      const result = await apiRequest("/api/me");

      setUser(result.user);

    } catch (error) {

      if (error.message.includes("Please login again") || error.message === "Please login first") {
        setUser(null);
      } else {
        setError(error.message);
      }

    } finally {

      setLoading(false);

    }
  }

  // Successful login
  function login(userData) {

    setUser(userData);

  }

  // Logout
  async function logout() {

    try {

      await apiRequest("/api/logout", "POST");

      setUser(null);

    } catch (error) {

      alert(error.message);

    }
  }

  // Loading page
  if (loading) {

    return (
      <div className="auth-loading">
        Checking session...
      </div>
    );

  }

  // Backend connection error
  if (error) {

    return (
      <div className="auth-loading">

        <p>{error}</p>

        <button
          className="button button-primary"
          onClick={checkSession}
        >
          Retry
        </button>

      </div>
    );

  }

  // Display dashboard or login
  return user ? (

    <Dashboard
      user={user.username}
      role={user.role}
      onLogout={logout}
    />

  ) : (

    <Login onLogin={login} />

  );

}
