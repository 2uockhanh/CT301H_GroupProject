async function loadApp2Session() {
  try {
    const response = await fetch("/api/session", {
      headers: { Accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!response.ok) throw new Error("Session unavailable");

    const session = await response.json();
    if (!session.authenticated) {
      window.location.replace("/");
      return;
    }

    const name = typeof session.user?.name === "string" ? session.user.name : "Google user";
    const email = typeof session.user?.email === "string" ? session.user.email : "Email not shared";
    const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "G";

    document.getElementById("headerName").textContent = name;
    document.getElementById("userName").textContent = name;
    document.getElementById("userAvatar").textContent = initials;
    document.getElementById("profileAvatar").textContent = initials;
    document.getElementById("userAvatar").setAttribute("aria-label", `${name} initials`);
    document.getElementById("profileAvatar").setAttribute("aria-label", `${name} initials`);
    document.getElementById("profileName").textContent = name;
    document.getElementById("profileEmail").textContent = email;
    document.getElementById("sessionTitle").textContent = "You’re signed in to Application B";
    document.getElementById("sessionMessage").textContent = "Your Google identity was confirmed by NEXUS SSO.";
    document.getElementById("sessionBadge").textContent = "SSO ACTIVE";
  } catch (error) {
    document.getElementById("sessionTitle").textContent = "Could not verify your session";
    document.getElementById("sessionMessage").textContent = "Return to the sign-in page and try again.";
    document.getElementById("sessionBadge").textContent = "UNAVAILABLE";
  }
}

const navigationLinks = document.querySelectorAll(".nav-link");
function updateNavigation() {
  const activeHash = window.location.hash || "#overview";
  navigationLinks.forEach((link) => {
    const active = link.getAttribute("href") === activeHash;
    link.classList.toggle("active", active);
    if (active) link.setAttribute("aria-current", "location");
    else link.removeAttribute("aria-current");
  });
}

window.addEventListener("hashchange", updateNavigation);
updateNavigation();
loadApp2Session();
