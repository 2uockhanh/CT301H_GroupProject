var mongoose = require("mongoose");
var Schema = mongoose.Schema;

const accountSchema = new Schema({
  id: Schema.ObjectId,
  displayName: String,
  email: String,
  photo: String,
});

var userSchema = new Schema({
  name: String,
  connectedSocialAccounts: {
    type: Number,
    default: 1,
  },
  otherAccounts: [accountSchema],
  google: {
    accessToken: String,
    email: String,
  },
});

const User = mongoose.model("users", userSchema);
module.exports = User;
