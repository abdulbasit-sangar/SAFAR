import Joi from "joi";
import { ApiError } from "../utils/apiHelpers.js";

const validate = (schema) => (req, res, next) => {
  const { error, value } = schema.validate(req.body, {
    abortEarly: false,
    allowUnknown: false,
    stripUnknown: true,
  });
  if (error) {
    throw new ApiError(
      400,
      "Validation failed",
      error.details.map((d) => d.message),
    );
  }
  req.body = value;
  next();
};

// Role is never a client field   the backend hard-codes "seller".
const registerSellerSchema = Joi.object({
  username: Joi.string().trim().min(2).max(80),
  name: Joi.string().trim().min(2).max(80),
  email: Joi.string().email().lowercase().trim().required(),
  password: Joi.string().min(8).max(128).required().messages({
    "string.min": "Password must be at least 8 characters",
    "string.max": "Password must not exceed 128 characters",
    "any.required": "Password is required",
  }),
  confirmPassword: Joi.string().valid(Joi.ref("password")).messages({
    "any.only": "Passwords do not match",
  }),
}).or("username", "name");
export const validateRegisterSeller = validate(registerSellerSchema);

const profileSchema = Joi.object({
  username: Joi.string().trim().min(2).max(80),
  phone: Joi.string().trim().max(30).allow(""),
  address: Joi.string().trim().max(300).allow(""),
  city: Joi.string().trim().max(100).allow(""),
  province: Joi.string().trim().max(100).allow(""),
  sellerType: Joi.string().valid("individual", "dealer"),
  businessName: Joi.string().trim().max(150).allow(""),
  businessDetails: Joi.string().trim().max(1000).allow(""),
  avatarUrl: Joi.string().trim().max(500).allow(""),
}).min(1);
export const validateSellerProfile = validate(profileSchema);

const decisionSchema = Joi.object({
  reason: Joi.string().trim().max(1000).allow(""),
});
export const validateVerificationDecision = validate(decisionSchema);

const emailCodeSchema = Joi.object({
  email: Joi.string().email().lowercase().trim().required().messages({
    "string.email": "Please provide a valid email address",
    "any.required": "Email is required",
  }),
  code: Joi.string().length(6).pattern(/^\d+$/).required().messages({
    "string.length": "Verification code must be 6 digits",
    "string.pattern.base": "Verification code must be 6 digits",
    "any.required": "Verification code is required",
  }),
});
export const validateEmailCode = validate(emailCodeSchema);

const resendEmailCodeSchema = Joi.object({
  email: Joi.string().email().lowercase().trim().required().messages({
    "string.email": "Please provide a valid email address",
    "any.required": "Email is required",
  }),
});
export const validateResendEmailCode = validate(resendEmailCodeSchema);

const setPasswordSchema = Joi.object({
  newPassword: Joi.string().min(8).max(128).required().messages({
    "string.min": "New password must be at least 8 characters",
    "string.max": "New password must not exceed 128 characters",
  }),
  confirmPassword: Joi.string()
    .valid(Joi.ref("newPassword"))
    .required()
    .messages({
      "any.only": "Passwords do not match",
    }),
});
export const validateSetPassword = validate(setPasswordSchema);
