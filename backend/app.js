const express = require("express");
const session = require("express-session");
const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const helmet = require("helmet");
require("dotenv").config();

const app = express();

passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.CLIENT_ID,
      clientSecret: process.env.CLIENT_SECRET,
      callbackURL: process.env.CALLBACK_URL,
    },
    (accessToken, refreshToken, profile, done) => {
      const user = {
        id: profile.id,
        displayName: profile.displayName,
        email: profile.emails,
        photos: profile.photos,
      };
      return done(null, profile);
    },
  ),
);

// Simple serialization for sessions
passport.serializeUser((user, done) =>
  done(null, user.id, user.displayName, user.email, user.photos),
);
passport.deserializeUser((id, done) => {
  done(null, { id: id, name: id });
});

app.use(helmet());
app.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { secure: process.env.NODE_ENV === "production" }, // Use HTTPS in production
  }),
);

app.use(passport.initialize());
app.use(passport.session()); // Persistent login sessions

app.get("/", (req, res) => {
  res.send(
    req.isAuthenticated()
      ? `<h2>Hello ${req.user.id}</h2><a href=/logout>Log Out</a>`
      : `<h2>Hello Guest</h2><a href="/auth/google">Log In With Google</a>`,
  );
});

app.get("/logout", (req, res, next) => {
  req.logout(function (err) {
    if (err) {
      return next(err);
    }
    res.redirect("/");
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
    failureRedirect: "/",
  }),
  (req, res) => {
    res.send(`
      <h2>Authentication Successful 🎉</h2>
      <a href="/">Return Home</a>
    `);
  },
);

app.listen(3000, (error) => {
  if (error) {
    console.error(`Error starting server: ${error}`);
    throw error;
  }
  console.log(`Server is running on port 3000.`);
});
