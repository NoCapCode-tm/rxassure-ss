import mongoose from 'mongoose';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

export function getDbStatus() {
  return READY_STATE_LABELS[mongoose.connection.readyState] || 'unknown';
}

export async function connectDB() {
  const mongoUri = process.env.MONGO_URI;
  const dbName = process.env.MONGO_DB_NAME || 'rxassure_prod';

  if (!mongoUri) {
    throw new Error('MONGO_URI environment variable is missing.');
  }

  mongoose.set('strictQuery', true);

  await mongoose.connect(mongoUri, {
    dbName,
    autoIndex: true,
    serverSelectionTimeoutMS: 10000,
  });

  console.log(`[db] Connected to MongoDB database "${dbName}"`);
  return mongoose.connection;
}
