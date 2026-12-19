import mongoose from "mongoose";

// Atomic sequence counters. One document per sequence (e.g.
// "carRegistrationNumber"); $inc on this document is what makes every
// generated registration number unique even under concurrent creates,
// and because the counter only ever moves forward, a number is never
// reused after its listing is deleted.
const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

const Counter = mongoose.models.Counter || mongoose.model("Counter", counterSchema);

export default Counter;
