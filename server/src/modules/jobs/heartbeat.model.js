import mongoose from 'mongoose';

// Worker liveness when Redis is not used.
const schema = new mongoose.Schema({ _id: String, at: Date });
export const Heartbeat = mongoose.model('Heartbeat', schema);
