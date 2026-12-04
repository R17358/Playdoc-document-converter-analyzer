import mongoose from 'mongoose';

const fileSchema = new mongoose.Schema(
  {
    sid: { type: String, required: true, index: true },        // guest session (later: userId)
    name: { type: String, required: true },                     // sanitized, display only
    storageKey: { type: String, required: true, unique: true }, // random 32-hex, the only on-disk name
    role: { type: String, enum: ['input', 'output'], required: true },
    kind: { type: String },                                     // pdf | image | csv | ...
    ext: { type: String },
    mime: { type: String },
    size: { type: Number, required: true },
    jobId: { type: mongoose.Schema.Types.ObjectId, index: true },
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true },
);

export const File = mongoose.model('File', fileSchema);
