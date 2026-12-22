import mongoose from "mongoose";

// Seller verification documents (ID / business licence scans).
// Stored as private binary data in MongoDB — deliberately NOT on the
// public ImageKit pipeline used for car photos. The only read path is
// the superadmin-only download endpoint; `data` is select:false so it
// can never ride along in a profile/list response.
const sellerDocumentSchema = new mongoose.Schema(
  {
    seller: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Admin",
      required: true,
      index: true,
    },
    originalName: { type: String, required: true, trim: true, maxlength: 200 },
    mimeType: { type: String, required: true, trim: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true, select: false },
  },
  { timestamps: true },
);

const SellerDocument =
  mongoose.models.SellerDocument ||
  mongoose.model("SellerDocument", sellerDocumentSchema);

export default SellerDocument;
