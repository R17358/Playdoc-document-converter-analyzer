import mongoose from 'mongoose';
import { env } from './env.js';


// import dns from "dns";
// dns.setServers(['8.8.8.8', '8.8.4.4']);

export async function connectMongo(logger) {
  mongoose.set('strictQuery', true);
  await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 8000 });
  logger.info('MongoDB connected');
}

export const mongoReady = () => mongoose.connection.readyState === 1;
