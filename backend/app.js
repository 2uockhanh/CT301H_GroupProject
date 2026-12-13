const express = require("express");
const session = require("express-session");
const passport = require("passport");
const GoogleStrategy = require("passport-google-oauth20").Strategy;
const helmet = require("helmet");

const User = require("./userSchema");
const { default: mongoose } = require("mongoose");
const { MongoStore } = require("connect-mongo");
//const mongoSessionStore = require("./sessionStore").run();
require("dotenv").config();

const app1 = express();
const dns = require("dns");
dns.setServers(["1.1.1.1"]);

// Configure the Google OAuth 2.0 strategy using the client credentials.
passport.use(
  new GoogleStrategy(
    {
      clientID: process.env.CLIENT_ID,
      clientSecret: process.env.CLIENT_SECRET,
      callbackURL: process.env.CALLBACK_URL,
      scope: ["profile", "email"],
      passReqToCallback: true,
    },
    async (req, accessToken, refreshToken, profile, done) => {
      try {
        const email = profile.emails[0].value;
        if (!email) {
          return done(
            new Error("Failed to receive email from Google. Please try again."),
          );
        }
        const findUser = await User.findOne({ email: email });
        if (findUser) return done(null, findUser);
        const user = {
          id: profile.id,
          displayName: profile.displayName,
          email: profile.emails[0].value,
          photos: profile.photos,
          accessToken,
        };
        return done(null, user);
      } catch (err) {
        done(err);
      }
    },
  ),
);

// Simple serialization for sessions
passport.serializeUser((user, done) => {
  done(null, user.id, user.displayName, user.email, user.photos);
});
passport.deserializeUser((id, done) => {
  User.findOne({ id: id })
    .then((user) => done(null, user))
    .catch((err) => done(err, null));
});

app1.use(helmet());
app1.use(
  session({
    secret: process.env.SESSION_SECRET,
    resave: false,
    saveUninitialized: false,
    cookie: { secure: process.env.NODE_ENV === "production" }, // Use HTTPS in production
    store: MongoStore.create({
      mongoUrl: process.env.MONGODB_URI,
      dbName: "SSO",
      stringify: false,
      autoRemove: "interval",
      autoRemoveIntrival: 1,
    }),
  }),
);

app1.use(passport.initialize());
app1.use(passport.session()); // Persistent login sessions

// A route that redirect users to the website home page
app1.get("/login", (req, res) => {
  res.send(`<h2>Hello Guest</h2><a href="/auth/google">Log In With Google</a>`);
});

app1.get("/", (req, res) => {
  if (!req.isAuthenticated()) {
    res.redirect("/login");
  }
});

// A route that redirects users to log out from the website
app1.get("/logout", (req, res, next) => {
  req.logout(function (err) {
    if (err) {
      return next(err);
    }
    res.redirect("/login");
  });
});

// A route that redirects users to the Google login page
app1.get(
  "/auth/google",
  passport.authenticate("google", {
    scope: ["profile", "email"],
    prompt: "select_account",
  }),
);

// Exchange the authorization code for an access token and authenticate the user.
app1.get(
  "/auth/google/callback",
  passport.authenticate("google"),
  (req, res) => {
    if (req.isAuthenticated()) {
      res.send(
        `<h2>Authentication Successful 🎉</h2><h2>Hello ${req.user.displayName}</h2><a href=/logout>Log Out</a>`,
      );
    }
  },
);

// Start the server at port 3000.
app1.listen(3000, (error) => {
  if (error) {
    console.error(`Error starting server: ${error}`);
    throw error;
  }
  console.log(`Server is running on port 3000. http://localhost:3000/`);
});

dataLoader = {
  run: async ({ expressApp }) => {
    await mongoose
      .connect(process.env.MONGODB_URI)
      .then(() => console.log("DB loaded and connected!"))
      .catch((err) => console.error("Connection Error: ", err));
  },
};

dataLoader.run(app1);
