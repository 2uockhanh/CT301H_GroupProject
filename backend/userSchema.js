const mongoose = require("mongoose");
const { Schema } = mongoose;

// Keep the team's existing user/account fields and add the Google identifier
// used by the OAuth callback to find and refresh the same MongoDB user.
const accountSchema = new Schema({
  id: Schema.Types.ObjectId,
  displayName: String,
  email: String,
  photo: String,
});

const userSchema = new Schema({
  googleId: { type: String, unique: true, sparse: true },
  name: String,
  email: String,
  photo: String,
  connectedSocialAccounts: { type: Number, default: 1 },
  otherAccounts: [accountSchema],
  google: {
    accessToken: String,
    email: String,
  },
});

module.exports = mongoose.models.users || mongoose.model("users", userSchema);
