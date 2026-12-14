const express = require("express");
const session = require("express-session");
const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const helmet = require("helmet");
const path = require("path");
const crypto = require("crypto");
const fs = require("fs");
const mongoose = require("mongoose");
const { MongoStore } = require("connect-mongo");
const User = require("./userSchema");
require("dotenv").config();

const app = express();
const app2 = express();
const ssoCodes = new Map();
const memoryUsers = new Map();
const mongoUri = process.env.MONGODB_URI?.trim();
const appAUrl = (process.env.APP_A_URL || "http://localhost:3000").replace(/\/+$/, "");
const appBUrl = (process.env.APP_B_URL || "http://localhost:3001").replace(/\/+$/, "");
const appBRedirectUri = new URL("/auth/callback", appBUrl).toString();
const appASessionSecret = process.env.SESSION_SECRET;
// Keep older .env files working; new setups should provide separate secrets.
const appBSessionSecret = process.env.APP2_SESSION_SECRET || appASessionSecret;
const ssoSharedSecret = process.env.SSO_SHARED_SECRET || appASessionSecret;

function getPublicUser(user) {
  const profileName = [
    user?.displayName,
    typeof user?.name === "string" ? user.name : "",
    [user?.name?.givenName, user?.name?.familyName].filter(Boolean).join(" "),
    user?._json?.name,
  ].find((value) => typeof value === "string" && value.trim());
  const profileEmail = [
    user?.email,
    user?.emails?.[0]?.value,
    user?._json?.email,
  ].find((value) => typeof value === "string" && value.trim());

  return {
    name: profileName || "Google user",
    email: profileEmail || "",
  };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function renderElementText(html, id, value) {
  const pattern = new RegExp(`(<[^>]*\\bid="${id}"[^>]*>)[\\s\\S]*?(</[^>]+>)`);
  return html.replace(pattern, (_match, openingTag, closingTag) =>
    `${openingTag}${escapeHtml(value)}${closingTag}`,
  );
}

function renderClassText(html, className, value) {
  const pattern = new RegExp(
    `(<[^>]*class="[^"]*\\b${className}\\b[^"]*"[^>]*>)[\\s\\S]*?(</[^>]+>)`,
    "g",
  );
  return html.replace(pattern, (_match, openingTag, closingTag) =>
    `${openingTag}${escapeHtml(value)}${closingTag}`,
  );
}

function safeEqual(left, right) {
  if (typeof left !== "string" || typeof right !== "string" || !left || !right) {
    return false;
  }
  const leftBytes = Buffer.from(left);
  const rightBytes = Buffer.from(right);
  return leftBytes.length === rightBytes.length && crypto.timingSafeEqual(leftBytes, rightBytes);
}

function hasValidCsrfToken(req) {
  return safeEqual(req.body?._csrf || "", req.session?.csrfToken || "");
}

function isValidState(state) {
  return typeof state === "string" && state.length >= 32 && state.length <= 256 &&
    /^[A-Za-z0-9_-]+$/.test(state);
}

function issueSsoCode(user, state) {
  const now = Date.now();
  for (const [code, record] of ssoCodes) {
    if (record.expiresAt <= now) ssoCodes.delete(code);
  }

  const code = crypto.randomBytes(32).toString("base64url");
  ssoCodes.set(code, { user: getPublicUser(user), state, expiresAt: now + 60_000 });
  return code;
}

function renderUserPage(templatePath, user, extraLinks = [], csrfToken = "") {
  return fs.promises.readFile(templatePath, "utf8").then((source) => {
    const safeUser = getPublicUser(user);
    const initials = safeUser.name.trim().split(/\s+/).slice(0, 2)
      .map((part) => part[0]).join("").toUpperCase() || "G";
    let html = source;

    for (const id of ["headerName", "userName", "profileName"]) {
      html = renderElementText(html, id, safeUser.name);
    }
    for (const id of ["userAvatar", "profileAvatar"]) {
      html = renderElementText(html, id, initials);
    }
    html = renderElementText(html, "profileEmail", safeUser.email || "Email not shared");
    for (const className of ["js-user-name", "js-user-email"]) {
      html = renderClassText(
        html,
        className,
        className === "js-user-name" ? safeUser.name : safeUser.email || "Email not shared",
      );
    }
    html = renderClassText(html, "js-user-avatar", initials);
    html = html.replaceAll("{{CSRF_TOKEN}}", escapeHtml(csrfToken));

    for (const [from, to] of extraLinks) html = html.replaceAll(from, escapeHtml(to));
    return html;
  });
}

if (!process.env.CLIENT_ID || !process.env.CLIENT_SECRET || !process.env.CALLBACK_URL ||
    !appASessionSecret || !appBSessionSecret || !ssoSharedSecret) {
  throw new Error("Missing OAuth or session settings. Check backend/.env.example.");
}

passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.CLIENT_ID,
      clientSecret: process.env.CLIENT_SECRET,
      callbackURL: process.env.CALLBACK_URL,
      state: true,
    },
    async (accessToken, refreshToken, profile, done) => {
      try {
        const email = profile.emails?.[0]?.value;
        if (!profile.id || !email) {
          return done(new Error("Google did not return an account ID and email."));
        }

        const userData = {
          googleId: profile.id,
          name: profile.displayName || email,
          email,
          photo: profile.photos?.[0]?.value || "",
          connectedSocialAccounts: 1,
          google: { email },
        };

        if (mongoUri) {
          const user = await User.findOneAndUpdate(
            { googleId: profile.id },
            { $set: userData },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true },
          );
          return done(null, user);
        }

        const user = { id: profile.id, ...userData };
        memoryUsers.set(profile.id, user);
        return done(null, user);
      } catch (error) {
        return done(error);
      }
    },
  ),
);

passport.serializeUser((user, done) => {
  done(null, mongoUri ? String(user._id) : String(user.id));
});
passport.deserializeUser((id, done) => {
  if (!mongoUri) return done(null, memoryUsers.get(String(id)) || null);
  User.findById(id).then((user) => done(null, user)).catch(done);
});

function createSessionStore(collectionName) {
  if (!mongoUri) return undefined;
  return MongoStore.create({
    mongoUrl: mongoUri,
    dbName: process.env.MONGODB_DB_NAME || "SSO",
    collectionName,
    autoRemove: "native",
  });
}

const nexusSessionStore = createSessionStore("nexus_sessions");
const appBSessionStore = createSessionStore("site_b_sessions");

app.use(helmet());
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(
  session({
    name: "nexus.idp.sid",
    secret: appASessionSecret,
    resave: false,
    saveUninitialized: false,
    ...(nexusSessionStore ? { store: nexusSessionStore } : {}),
    cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" },
  }),
);
app.use(passport.initialize());
app.use(passport.session());

app.get("/", (req, res) => {
  if (req.isAuthenticated()) return res.redirect("/dashboard.html");
  res.set("Cache-Control", "no-store").sendFile(
    path.join(__dirname, "../frontend/index.html"),
  );
});

app.get("/api/session", (req, res) => {
  const user = req.isAuthenticated() ? getPublicUser(req.user) : null;
  res.set("Cache-Control", "no-store").json({ authenticated: Boolean(user), user });
});

// This is NEXUS's client allowlist: App B cannot choose an arbitrary redirect host.
app.get("/sso/authorize", (req, res, next) => {
  const redirectUri = req.query.redirect_uri;
  const state = req.query.state;
  if (redirectUri !== appBRedirectUri || !isValidState(state)) {
    return res.status(400).send("Unrecognized SSO request.");
  }

  if (!req.isAuthenticated()) {
    if (req.query.prompt === "none") {
      return res.redirect(new URL("/signin", appBUrl).toString());
    }

    req.session.ssoReturnTo = redirectUri;
    req.session.ssoState = state;
    return req.session.save((error) => {
      if (error) return next(error);
      res.redirect("/auth/google");
    });
  }

  const code = issueSsoCode(req.user, state);
  const callback = new URL(redirectUri);
  callback.searchParams.set("code", code);
  callback.searchParams.set("state", state);
  res.set("Cache-Control", "no-store").redirect(callback.toString());
});

// App B exchanges the short-lived, single-use SSO code server-to-server.
app.post("/sso/exchange", (req, res) => {
  const suppliedSecret = req.get("X-SSO-Secret") || "";
  if (!safeEqual(suppliedSecret, ssoSharedSecret)) return res.sendStatus(401);

  const code = typeof req.body?.code === "string" ? req.body.code : "";
  const state = typeof req.body?.state === "string" ? req.body.state : "";
  const record = ssoCodes.get(code);
  if (!record || record.expiresAt <= Date.now() || !safeEqual(record.state, state)) {
    if (code) ssoCodes.delete(code);
    return res.status(400).json({ error: "Invalid or expired SSO code." });
  }

  ssoCodes.delete(code);
  res.set("Cache-Control", "no-store").json({ user: record.user });
});

app.post("/logout", (req, res, next) => {
  if (!hasValidCsrfToken(req)) return res.sendStatus(403);

  req.logout((error) => {
    if (error) return next(error);
    req.session.destroy((destroyError) => {
      if (destroyError) return next(destroyError);
      res.clearCookie("nexus.idp.sid", { path: "/" });
      res.redirect("/");
    });
  });
});

app.get(
  "/auth/google",
  passport.authenticate("google", {
    scope: ["profile", "email"],
    prompt: "select_account",
  }),
);

app.get(
  "/auth/google/callback",
  passport.authenticate("google", {
    failureRedirect: "/?login=failed",
    keepSessionInfo: true,
  }),
  (req, res) => {
    const redirectUri = req.session.ssoReturnTo;
    const state = req.session.ssoState;
    delete req.session.ssoReturnTo;
    delete req.session.ssoState;

    if (!redirectUri) return res.redirect("/dashboard.html");
    if (redirectUri !== appBRedirectUri || !isValidState(state)) {
      return res.redirect("/?login=failed");
    }

    const code = issueSsoCode(req.user, state);
    const callback = new URL(redirectUri);
    callback.searchParams.set("code", code);
    callback.searchParams.set("state", state);
    res.set("Cache-Control", "no-store").redirect(callback.toString());
  },
);

app.get("/dashboard.html", async (req, res, next) => {
  if (!req.isAuthenticated()) return res.redirect("/?login=required");
  try {
    req.session.csrfToken ||= crypto.randomBytes(32).toString("base64url");
    const html = await renderUserPage(
      path.join(__dirname, "../frontend/dashboard.html"),
      req.user,
      [["http://localhost:3001", appBUrl]],
      req.session.csrfToken,
    );
    res.set("Cache-Control", "no-store").type("html").send(html);
  } catch (error) {
    next(error);
  }
});

app.use(express.static(path.join(__dirname, "../frontend")));
function startServers() {
  app.listen(3000, () => console.log(`NEXUS is running at ${appAUrl}`));
}

app2.use(helmet());
app2.use(express.json());
app2.use(express.urlencoded({ extended: false }));
app2.use(
  session({
    name: "nexus.siteb.sid",
    secret: appBSessionSecret,
    resave: false,
    saveUninitialized: false,
    ...(appBSessionStore ? { store: appBSessionStore } : {}),
    cookie: { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" },
  }),
);

app2.get("/signin", (req, res) => {
  if (req.session.user) return res.redirect("/dashboard.html");
  res.set("Cache-Control", "no-store").sendFile(
    path.join(__dirname, "../frontend/site-b/index.html"),
  );
});

app2.get("/", (req, res) => {
  if (req.session.user) return res.redirect("/dashboard.html");
  if (req.query.login === "failed") {
    return res.set("Cache-Control", "no-store").sendFile(
      path.join(__dirname, "../frontend/site-b/index.html"),
    );
  }

  const state = crypto.randomBytes(32).toString("base64url");
  req.session.ssoState = state;
  req.session.save((error) => {
    if (error) return res.status(500).send("Could not start SSO.");
    const authorizeUrl = new URL("/sso/authorize", appAUrl);
    authorizeUrl.searchParams.set("redirect_uri", appBRedirectUri);
    authorizeUrl.searchParams.set("state", state);
    authorizeUrl.searchParams.set("prompt", "none");
    res.redirect(authorizeUrl.toString());
  });
});

app2.get("/dashboard.html", async (req, res, next) => {
  if (!req.session.user) return res.redirect("/");
  try {
    req.session.csrfToken ||= crypto.randomBytes(32).toString("base64url");
    const html = await renderUserPage(
      path.join(__dirname, "../frontend/site-b/dashboard.html"),
      req.session.user,
      [["http://localhost:3000", appAUrl]],
      req.session.csrfToken,
    );
    res.set("Cache-Control", "no-store").type("html").send(html);
  } catch (error) {
    next(error);
  }
});

app2.get("/api/session", (req, res) => {
  const user = req.session.user ? getPublicUser(req.session.user) : null;
  if (user) req.session.user = user;
  res.set("Cache-Control", "no-store").json({ authenticated: Boolean(user), user });
});

app2.get("/login", (req, res, next) => {
  const state = crypto.randomBytes(32).toString("base64url");
  req.session.ssoState = state;
  req.session.save((error) => {
    if (error) return next(error);
    const authorizeUrl = new URL("/sso/authorize", appAUrl);
    authorizeUrl.searchParams.set("redirect_uri", appBRedirectUri);
    authorizeUrl.searchParams.set("state", state);
    res.redirect(authorizeUrl.toString());
  });
});

app2.get("/auth/callback", async (req, res, next) => {
  res.set("Cache-Control", "no-store");
  const code = typeof req.query.code === "string" ? req.query.code : "";
  const returnedState = typeof req.query.state === "string" ? req.query.state : "";
  const expectedState = req.session.ssoState;
  if (!code || !safeEqual(returnedState, expectedState)) {
    delete req.session.ssoState;
    return res.redirect("/?login=failed");
  }

  try {
    const response = await fetch(new URL("/sso/exchange", appAUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-SSO-Secret": ssoSharedSecret,
      },
      body: JSON.stringify({ code, state: returnedState }),
    });
    if (!response.ok) return res.redirect("/?login=failed");

    const { user } = await response.json();
    if (!user || typeof user.name !== "string" || typeof user.email !== "string") {
      return res.redirect("/?login=failed");
    }

    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.user = getPublicUser(user);
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        res.redirect("/dashboard.html");
      });
    });
  } catch (error) {
    next(error);
  }
});

app2.post("/logout", (req, res, next) => {
  if (!hasValidCsrfToken(req)) return res.sendStatus(403);

  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie("nexus.siteb.sid", { path: "/" });
    res.redirect(`${appBUrl}/signin`);
  });
});

app2.use(express.static(path.join(__dirname, "../frontend/site-b")));
function startAppB() {
  app2.listen(3001, () => console.log(`Research Portal is running at ${appBUrl}`));
}

if (mongoUri) {
  mongoose.connect(mongoUri, { dbName: process.env.MONGODB_DB_NAME || "SSO" })
    .then(() => {
      console.log("MongoDB connected; Google users and sessions use the group database.");
      startServers();
      startAppB();
    })
    .catch((error) => {
      console.error("MongoDB connection failed; servers were not started.", error.message);
      process.exitCode = 1;
    });
} else {
  console.warn("MONGODB_URI is not set; using in-memory users and sessions for local demo only.");
  startServers();
  startAppB();
}
