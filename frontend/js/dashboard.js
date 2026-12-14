// Display current date
const currentDate = document.getElementById("currentDate");

if (currentDate) {
  currentDate.textContent = new Intl.DateTimeFormat("vi-VN", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
  }).format(new Date());
}

// Keep the selected sidebar item in sync with the section shown in the URL.
const navItems = document.querySelectorAll(".nav-item");

function updateActiveNavigation() {
  const currentHash = window.location.hash || "#overview";

  navItems.forEach((item) => {
    const isCurrent = item.getAttribute("href") === currentHash;
    item.classList.toggle("active", isCurrent);
    if (isCurrent) item.setAttribute("aria-current", "location");
    else item.removeAttribute("aria-current");
  });
}

window.addEventListener("hashchange", updateActiveNavigation);
updateActiveNavigation();

const profileMenuButton = document.getElementById("profileMenuButton");
const profileMenu = document.getElementById("profileMenu");

function closeProfileMenu(returnFocus = false) {
  profileMenu.hidden = true;
  profileMenuButton.setAttribute("aria-expanded", "false");
  if (returnFocus) profileMenuButton.focus();
}

profileMenuButton.addEventListener("click", () => {
  const isOpen = profileMenuButton.getAttribute("aria-expanded") === "true";
  profileMenu.hidden = isOpen;
  profileMenuButton.setAttribute("aria-expanded", String(!isOpen));
});

document.addEventListener("click", (event) => {
  if (!profileMenu.contains(event.target) && !profileMenuButton.contains(event.target)) {
    closeProfileMenu();
  }
});

document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && !profileMenu.hidden) closeProfileMenu(true);
});

async function loadSession() {
  const message = document.getElementById("sessionMessage");

  try {
    const response = await fetch("/api/session", {
      headers: { Accept: "application/json" },
      credentials: "same-origin",
      cache: "no-store",
    });

    if (!response.ok) throw new Error("Session request failed");

    const session = await response.json();
    if (!session.authenticated) {
      window.location.replace("/");
      return;
    }

    const name = session.user?.name || "Google user";
    const email = session.user?.email || "Email not shared";
    const initials = name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0])
      .join("")
      .toUpperCase();

    document.querySelectorAll(".js-user-name").forEach((element) => {
      element.textContent = name;
    });
    document.querySelectorAll(".js-user-email").forEach((element) => {
      element.textContent = email;
    });
    document.querySelectorAll(".js-user-avatar").forEach((element) => {
      element.textContent = initials || "G";
      element.setAttribute("aria-label", `${name} initials`);
    });

    document.getElementById("profileName").textContent = name;
    document.getElementById("profileEmail").textContent = email;
    document.getElementById("sessionTitle").textContent = "Google session active";
    message.textContent = "Your account has been authenticated by Google.";
    document.getElementById("sessionBadge").textContent = "SIGNED IN";
    document.getElementById("sessionBadge").classList.add("is-authenticated");
  } catch (error) {
    message.textContent =
      "Could not verify the session. Check that the backend is running, then reload this page.";
    document.getElementById("sessionTitle").textContent = "Session check unavailable";
    document.getElementById("sessionBadge").textContent = "UNAVAILABLE";
  }
}

loadSession();
