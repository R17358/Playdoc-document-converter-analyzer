import mongoose from 'mongoose';

const jobSchema = new mongoose.Schema(
  {
    sid: { type: String, required: true },
    toolId: { type: String, required: true },
    queue: { type: String, enum: ['light', 'heavy'], default: 'light' }, // lane (used by the MongoDB queue)
    notBefore: Date,   // retry back-off (MongoDB queue)
    claimedAt: Date,   // when a worker picked it up (MongoDB queue)
    inputFileIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'File' }],
    outputFileIds: [{ type: mongoose.Schema.Types.ObjectId, ref: 'File' }],
    options: { type: mongoose.Schema.Types.Mixed, default: {} },
    status: { type: String, enum: ['queued', 'active', 'completed', 'failed', 'cancelled'], default: 'queued', index: true },
    // Honest progress: we only know "working", never a fake percentage.
    progress: { mode: { type: String, default: 'indeterminate' } },
    error: { code: String, message: String },
    meta: { type: mongoose.Schema.Types.Mixed },
    attempts: { type: Number, default: 0 },
    startedAt: Date,
    finishedAt: Date,
    expiresAt: { type: Date, required: true, index: true },
  },
  { timestamps: true },
);
jobSchema.index({ sid: 1, createdAt: -1 });
jobSchema.index({ status: 1, queue: 1, createdAt: 1 }); // fast claiming in MongoDB-queue mode

export const Job = mongoose.model('Job', jobSchema);
