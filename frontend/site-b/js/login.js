const loginError = document.getElementById("loginError");
const loginFailed = new URLSearchParams(window.location.search).get("login") === "failed";

if (loginFailed) loginError.hidden = false;
