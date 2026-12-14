const googleLoginButton = document.getElementById("googleLogin");
const loginError = document.getElementById("loginError");

const loginFailed = new URLSearchParams(window.location.search).get("login") === "failed";

if (loginFailed) {
  loginError.hidden = false;
} else {
  fetch("/api/session", { credentials: "same-origin", cache: "no-store" })
    .then((response) => (response.ok ? response.json() : null))
    .then((session) => {
      if (session?.authenticated) window.location.replace("/dashboard.html");
    })
    .catch(() => {
      // Keep the login screen available if the session endpoint is unavailable.
    });
}

googleLoginButton.addEventListener("click", () => {
  googleLoginButton.disabled = true;

  googleLoginButton.querySelector("span:nth-child(2)").textContent =
    "Redirecting to Google...";

  // Redirect to Backend Google OAuth route
  window.location.href = "/auth/google";
});
