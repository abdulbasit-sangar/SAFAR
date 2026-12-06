// VIN normalization — shared by the auction and standard-car flows.
//
// Real VINs are 5–17 letters/digits with no I, O or Q, but people paste
// them with spaces or dashes ("1HG-CM82633A004352", "1HG CM82633A004352").
// Joi and the Mongoose `match` rules reject those characters, which used to
// surface as "VIN must be 5–17 characters…" even though the VIN itself was
// fine. Strip spaces/dashes and uppercase BEFORE validation runs, so the
// stored value is always the canonical VIN. Empty/missing stays empty
// (VIN is optional everywhere); anything else invalid is still rejected
// by the existing pattern rules.
export const normalizeVin = (value) => {
  if (typeof value !== "string") return "";
  return value.replace(/[\s-]/g, "").toUpperCase();
};

// Express middleware: normalize req.body.vin in place, before the Joi
// validator for the route runs. A no-op when there is no VIN field.
export const normalizeVinField = (req, _res, next) => {
  if (req.body && typeof req.body.vin === "string") {
    req.body.vin = normalizeVin(req.body.vin);
  }
  next();
};
