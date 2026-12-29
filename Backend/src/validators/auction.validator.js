// USA Auction Cars   Joi validators. Mirrors the validate() factory from
// car.validator.js (abortEarly:false, allowUnknown:false, stripUnknown:true
// → ApiError 400 "Validation failed"). The factory is defined locally:
// car.validator.js does not export it.
import Joi from "joi";
import { ApiError } from "../utils/apiHelpers.js";
import {
  AUCTION_PROVIDERS,
  AUCTION_STATUSES,
  PUBLICATION_STATUSES,
  PUBLICATION_TRANSITIONS,
  REQUEST_STATUSES,
  REQUEST_TRANSITIONS,
  QUOTATION_LINE_CATEGORIES,
  BID_RESULTS,
  SHIPMENT_MILESTONE_STATUSES,
  CONTACT_METHODS,
  RUN_AND_DRIVE,
  KEYS_STATUS,
  MILEAGE_UNITS,
  AUCTION_SORT_KEYS,
} from "../constants/auction.constants.js";

const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{5,17}$/i;
const HTTP_URL_PATTERN = /^https?:\/\/.+/i;
const PHONE_PATTERN = /^[+\d][\d\s()-]*$/;

const cents = Joi.number().integer().min(0);
const locationSchema = Joi.object({
  city: Joi.string().trim().max(80).allow(""),
  state: Joi.string().trim().max(80).allow(""),
  yard: Joi.string().trim().max(120).allow(""),
});

const vehicleFields = {
  make: Joi.string().trim().max(80),
  model: Joi.string().trim().max(80),
  year: Joi.number()
    .integer()
    .min(1990)
    .max(new Date().getFullYear() + 1),
  trim: Joi.string().trim().max(80).allow(""),
  vin: Joi.string().trim().uppercase().pattern(VIN_PATTERN).allow("").messages({
    "string.pattern.base":
      "VIN must be 5–17 characters (letters and numbers, excluding I, O, and Q)",
  }),
  lotNumber: Joi.string().trim().max(40).allow(""),
  provider: Joi.string().valid(...AUCTION_PROVIDERS),
  sourceUrl: Joi.string()
    .trim()
    .max(500)
    .allow("")
    .pattern(HTTP_URL_PATTERN)
    .messages({
      "string.pattern.base": "Source URL must start with http:// or https://",
    }),
  location: locationSchema,
  auctionAt: Joi.date().allow(null),
  auctionTimezone: Joi.string().trim().max(80),
  auctionStatus: Joi.string().valid(...AUCTION_STATUSES),
  currentBidCents: cents.allow(null),
  currentBidCurrency: Joi.string().trim().uppercase().length(3),
  reserveCents: cents.allow(null),
  reserveCurrency: Joi.string().trim().uppercase().length(3),
  mileage: Joi.number().min(0).allow(null),
  mileageUnit: Joi.string().valid(...MILEAGE_UNITS),
  odometerStatus: Joi.string().trim().max(80).allow(""),
  engine: Joi.string().trim().max(120).allow(""),
  transmission: Joi.string().trim().max(80).allow(""),
  fuel: Joi.string().trim().max(80).allow(""),
  drivetrain: Joi.string().trim().max(80).allow(""),
  bodyStyle: Joi.string().trim().max(80).allow(""),
  exteriorColor: Joi.string().trim().max(80).allow(""),
  titleType: Joi.string().trim().max(80).allow(""),
  primaryDamage: Joi.string().trim().max(120).allow(""),
  secondaryDamage: Joi.string().trim().max(120).allow(""),
  runAndDrive: Joi.string().valid(...RUN_AND_DRIVE),
  keys: Joi.string().valid(...KEYS_STATUS),
  description: Joi.string().trim().max(4000).allow(""),
  conditionNotes: Joi.string().trim().max(4000).allow(""),
  adminNotes: Joi.string().trim().max(4000).allow(""),
  publicationStatus: Joi.string().valid(...PUBLICATION_STATUSES),
};

const createVehicleSchema = Joi.object({
  make: vehicleFields.make.required(),
  model: vehicleFields.model.required(),
  year: vehicleFields.year.required(),
  trim: vehicleFields.trim.optional(),
  vin: vehicleFields.vin.optional(),
  lotNumber: vehicleFields.lotNumber.optional(),
  provider: vehicleFields.provider.optional(),
  sourceUrl: vehicleFields.sourceUrl.optional(),
  location: vehicleFields.location.optional(),
  auctionAt: vehicleFields.auctionAt.optional(),
  auctionTimezone: vehicleFields.auctionTimezone.optional(),
  auctionStatus: vehicleFields.auctionStatus.optional(),
  currentBidCents: vehicleFields.currentBidCents.optional(),
  currentBidCurrency: vehicleFields.currentBidCurrency.optional(),
  reserveCents: vehicleFields.reserveCents.optional(),
  reserveCurrency: vehicleFields.reserveCurrency.optional(),
  mileage: vehicleFields.mileage.optional(),
  mileageUnit: vehicleFields.mileageUnit.optional(),
  odometerStatus: vehicleFields.odometerStatus.optional(),
  engine: vehicleFields.engine.optional(),
  transmission: vehicleFields.transmission.optional(),
  fuel: vehicleFields.fuel.optional(),
  drivetrain: vehicleFields.drivetrain.optional(),
  bodyStyle: vehicleFields.bodyStyle.optional(),
  exteriorColor: vehicleFields.exteriorColor.optional(),
  titleType: vehicleFields.titleType.optional(),
  primaryDamage: vehicleFields.primaryDamage.optional(),
  secondaryDamage: vehicleFields.secondaryDamage.optional(),
  runAndDrive: vehicleFields.runAndDrive.optional(),
  keys: vehicleFields.keys.optional(),
  description: vehicleFields.description.optional(),
  conditionNotes: vehicleFields.conditionNotes.optional(),
  adminNotes: vehicleFields.adminNotes.optional(),
  publicationStatus: vehicleFields.publicationStatus.optional(),
});

const updateVehicleSchema = Joi.object({
  make: vehicleFields.make.optional(),
  model: vehicleFields.model.optional(),
  year: vehicleFields.year.optional(),
  trim: vehicleFields.trim.optional(),
  vin: vehicleFields.vin.optional(),
  lotNumber: vehicleFields.lotNumber.optional(),
  provider: vehicleFields.provider.optional(),
  sourceUrl: vehicleFields.sourceUrl.optional(),
  location: vehicleFields.location.optional(),
  auctionAt: vehicleFields.auctionAt.optional(),
  auctionTimezone: vehicleFields.auctionTimezone.optional(),
  auctionStatus: vehicleFields.auctionStatus.optional(),
  currentBidCents: vehicleFields.currentBidCents.optional(),
  currentBidCurrency: vehicleFields.currentBidCurrency.optional(),
  reserveCents: vehicleFields.reserveCents.optional(),
  reserveCurrency: vehicleFields.reserveCurrency.optional(),
  mileage: vehicleFields.mileage.optional(),
  mileageUnit: vehicleFields.mileageUnit.optional(),
  odometerStatus: vehicleFields.odometerStatus.optional(),
  engine: vehicleFields.engine.optional(),
  transmission: vehicleFields.transmission.optional(),
  fuel: vehicleFields.fuel.optional(),
  drivetrain: vehicleFields.drivetrain.optional(),
  bodyStyle: vehicleFields.bodyStyle.optional(),
  exteriorColor: vehicleFields.exteriorColor.optional(),
  titleType: vehicleFields.titleType.optional(),
  primaryDamage: vehicleFields.primaryDamage.optional(),
  secondaryDamage: vehicleFields.secondaryDamage.optional(),
  runAndDrive: vehicleFields.runAndDrive.optional(),
  keys: vehicleFields.keys.optional(),
  description: vehicleFields.description.optional(),
  conditionNotes: vehicleFields.conditionNotes.optional(),
  adminNotes: vehicleFields.adminNotes.optional(),
})
  .min(1)
  .messages({ "object.min": "At least one field must be provided for update" });

const publicationSchema = Joi.object({
  publicationStatus: Joi.string()
    .valid(...PUBLICATION_STATUSES)
    .required(),
});

const requestCreateSchema = Joi.object({
  customerName: Joi.string().trim().max(120).required(),
  phone: Joi.string()
    .trim()
    .max(20)
    .pattern(PHONE_PATTERN)
    .required()
    .messages({
      "string.pattern.base": "Please provide a valid phone number",
    }),
  email: Joi.string().trim().lowercase().email().max(120).allow("").optional(),
  contactMethod: Joi.string()
    .valid(...CONTACT_METHODS)
    .optional(),
  maxBidCents: cents.optional(),
  budgetCents: cents.optional(),
  message: Joi.string().trim().max(2000).allow("").optional(),
  acknowledgements: Joi.object({
    estimateUnderstood: Joi.boolean().valid(true).required(),
    noBidOnSubmit: Joi.boolean().valid(true).required(),
    contactConsent: Joi.boolean().valid(true).required(),
  }).required(),
});

const requestStatusSchema = Joi.object({
  status: Joi.string()
    .valid(...REQUEST_STATUSES)
    .required(),
  note: Joi.string().trim().max(1000).allow("").optional(),
});

const quotationLineSchema = Joi.object({
  category: Joi.string()
    .valid(...QUOTATION_LINE_CATEGORIES)
    .required(),
  description: Joi.string().trim().max(300).required(),
  amountCents: cents.required(),
  currency: Joi.string().trim().uppercase().length(3).optional(),
  fxRate: Joi.number().positive().allow(null).optional(),
  fxSource: Joi.string().trim().max(120).allow("").optional(),
  fxAt: Joi.date().allow(null).optional(),
  notes: Joi.string().trim().max(500).allow("").optional(),
});

const quotationCreateSchema = Joi.object({
  lines: Joi.array().items(quotationLineSchema).min(1).required(),
  maxBidCents: cents.required(),
  maxBidCurrency: Joi.string().trim().uppercase().length(3).optional(),
  currency: Joi.string().trim().uppercase().length(3).optional(),
  validUntil: Joi.date().optional(),
  termsVersion: Joi.string().trim().max(60).allow("").optional(),
});

const quotationDecisionSchema = Joi.object({
  byCustomerName: Joi.string().trim().max(120).required(),
});

const bidCreateSchema = Joi.object({
  quotationId: Joi.string().trim().required(),
  bidCents: cents.required(),
  bidCurrency: Joi.string().trim().uppercase().length(3).optional(),
  bidAt: Joi.date().optional(),
  result: Joi.string()
    .valid(...BID_RESULTS)
    .optional(),
  evidenceRef: Joi.string().trim().max(300).allow("").optional(),
  notes: Joi.string().trim().max(2000).allow("").optional(),
});

const shipmentCreateSchema = Joi.object({
  bidRecordId: Joi.string().trim().optional(),
  shippingMethod: Joi.string().trim().max(120).allow("").optional(),
  shipmentRef: Joi.string().trim().max(120).allow("").optional(),
  vessel: Joi.string().trim().max(120).allow("").optional(),
  container: Joi.string().trim().max(120).allow("").optional(),
  tracking: Joi.string().trim().max(200).allow("").optional(),
  estimatedDeparture: Joi.date().allow(null).optional(),
  estimatedArrival: Joi.date().allow(null).optional(),
});

const shipmentUpdateSchema = Joi.object({
  purchaseStatus: Joi.string()
    .valid(...SHIPMENT_MILESTONE_STATUSES)
    .optional(),
  pickupStatus: Joi.string()
    .valid(...SHIPMENT_MILESTONE_STATUSES)
    .optional(),
  exportStatus: Joi.string()
    .valid(...SHIPMENT_MILESTONE_STATUSES)
    .optional(),
  shippingMethod: Joi.string().trim().max(120).allow("").optional(),
  shipmentRef: Joi.string().trim().max(120).allow("").optional(),
  vessel: Joi.string().trim().max(120).allow("").optional(),
  container: Joi.string().trim().max(120).allow("").optional(),
  tracking: Joi.string().trim().max(200).allow("").optional(),
  estimatedDeparture: Joi.date().allow(null).optional(),
  actualDeparture: Joi.date().allow(null).optional(),
  estimatedArrival: Joi.date().allow(null).optional(),
  actualArrival: Joi.date().allow(null).optional(),
  customsStatus: Joi.string()
    .valid(...SHIPMENT_MILESTONE_STATUSES)
    .optional(),
  deliveryStatus: Joi.string()
    .valid(...SHIPMENT_MILESTONE_STATUSES)
    .optional(),
  confirmedLines: Joi.array()
    .items(
      Joi.object({
        description: Joi.string().trim().max(300).required(),
        amountCents: cents.required(),
        currency: Joi.string().trim().uppercase().length(3).optional(),
      }),
    )
    .optional(),
  customerUpdate: Joi.string().trim().max(2000).allow("").optional(),
  internalNote: Joi.string().trim().max(2000).allow("").optional(),
})
  .min(1)
  .messages({ "object.min": "At least one field must be provided for update" });

const reorderSchema = Joi.object({
  order: Joi.array().items(Joi.string().trim().required()).min(1).required(),
});

const removeImageSchema = Joi.object({
  public_id: Joi.string().trim().required(),
});

// Public + admin list query: only whitelisted keys survive (stripUnknown).
const listQuerySchema = Joi.object({
  page: Joi.number().integer().min(1).optional(),
  limit: Joi.number().integer().min(1).max(50).optional(),
  sort: Joi.string()
    .valid(...AUCTION_SORT_KEYS)
    .optional(),
  keyword: Joi.string().trim().max(120).allow("").optional(),
  make: Joi.string().trim().max(80).allow("").optional(),
  model: Joi.string().trim().max(80).allow("").optional(),
  yearFrom: Joi.number().integer().min(1990).optional(),
  yearTo: Joi.number().integer().min(1990).optional(),
  state: Joi.string().trim().max(80).allow("").optional(),
  titleType: Joi.string().trim().max(80).allow("").optional(),
  primaryDamage: Joi.string().trim().max(120).allow("").optional(),
  runAndDrive: Joi.string()
    .valid(...RUN_AND_DRIVE)
    .optional(),
  auctionStatus: Joi.string()
    .valid(...AUCTION_STATUSES, "past")
    .optional(),
  publicationStatus: Joi.string()
    .valid(...PUBLICATION_STATUSES)
    .optional(),
  requestStatus: Joi.string()
    .valid(...REQUEST_STATUSES)
    .optional(),
  minBidCents: Joi.number().integer().min(0).optional(),
  maxBidCents: Joi.number().integer().min(0).optional(),
});

const validate = (schema) => (req, res, next) => {
  const { error, value } = schema.validate(req.body, {
    abortEarly: false,
    allowUnknown: false,
    stripUnknown: true,
  });
  if (error) {
    const messages = error.details.map((d) => d.message);
    return next(new ApiError(400, "Validation failed", messages));
  }
  req.body = value;
  next();
};

export const validateAuctionQuery = (req, res, next) => {
  const { error, value } = listQuerySchema.validate(req.query, {
    abortEarly: false,
    allowUnknown: false,
    stripUnknown: true,
  });
  if (error) {
    const messages = error.details.map((d) => d.message);
    return next(new ApiError(400, "Validation failed", messages));
  }
  req.query = value;
  next();
};

// Multipart create: `location` arrives as a JSON string inside form-data
// (multer can't carry a nested object). Parse it before Joi runs.
export const parseAuctionJsonFields = (req, res, next) => {
  if (typeof req.body?.location === "string") {
    try {
      const parsed = JSON.parse(req.body.location);
      req.body.location = parsed && typeof parsed === "object" ? parsed : {};
    } catch {
      req.body.location = {};
    }
  }
  next();
};

export const validateCreateAuctionVehicle = validate(createVehicleSchema);
export const validateUpdateAuctionVehicle = validate(updateVehicleSchema);
export const validatePublication = validate(publicationSchema);
export const validateAuctionRequestCreate = validate(requestCreateSchema);
export const validateAuctionRequestStatus = validate(requestStatusSchema);
export const validateQuotationCreate = validate(quotationCreateSchema);
export const validateQuotationDecision = validate(quotationDecisionSchema);
export const validateBidCreate = validate(bidCreateSchema);
export const validateShipmentCreate = validate(shipmentCreateSchema);
export const validateShipmentUpdate = validate(shipmentUpdateSchema);
export const validateImageReorder = validate(reorderSchema);
export const validateAuctionRemoveImage = validate(removeImageSchema);

// Pure helpers exported for tests: is a publication/request transition legal?
export const isPublicationTransitionAllowed = (from, to) =>
  (PUBLICATION_TRANSITIONS[from] || []).includes(to);

export const isRequestTransitionAllowed = (from, to) =>
  (REQUEST_TRANSITIONS[from] || []).includes(to);
