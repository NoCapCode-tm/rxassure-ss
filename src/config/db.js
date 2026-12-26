import mongoose from 'mongoose';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting',
};

function encodeCredentialPart(rawValue) {
  try {
    return encodeURIComponent(decodeURIComponent(rawValue));
  } catch {
    return encodeURIComponent(rawValue);
  }
}

/**
 * Percent-encodes unescaped characters (such as '@' or ':') in MongoDB URI credentials
 * while preserving already-encoded values.
 */
export function normalizeMongoUri(uri) {
  const trimmed = String(uri || '').trim();
  const schemeMatch = trimmed.match(/^(mongodb(?:\+srv)?:\/\/)(.+)$/i);
  if (!schemeMatch) {
    return trimmed;
  }

  const [, scheme, rest] = schemeMatch;
  const firstDelimiter = rest.search(/[/?]/);
  let authorityEnd = firstDelimiter === -1 ? rest.length : firstDelimiter;

  // If '/' or '?' appeared inside an unencoded password before '@', advance past the last '@'
  if (!rest.slice(0, authorityEnd).includes('@') && rest.includes('@')) {
    const lastAt = rest.lastIndexOf('@');
    const afterAtDelimiter = rest.slice(lastAt + 1).search(/[/?]/);
    authorityEnd =
      afterAtDelimiter === -1 ? rest.length : lastAt + 1 + afterAtDelimiter;
  }

  const authority = rest.slice(0, authorityEnd);
  const suffix = rest.slice(authorityEnd);
  const lastAtIdx = authority.lastIndexOf('@');

  if (lastAtIdx === -1) {
    return trimmed;
  }

  const userInfo = authority.slice(0, lastAtIdx);
  const host = authority.slice(lastAtIdx + 1);
  const colonIdx = userInfo.indexOf(':');

  if (colonIdx === -1) {
    return `${scheme}${encodeCredentialPart(userInfo)}@${host}${suffix}`;
  }

  const rawUser = userInfo.slice(0, colonIdx);
  const rawPass = userInfo.slice(colonIdx + 1);
  return `${scheme}${encodeCredentialPart(rawUser)}:${encodeCredentialPart(rawPass)}@${host}${suffix}`;
}

export function getDbStatus() {
  return READY_STATE_LABELS[mongoose.connection.readyState] || 'unknown';
}

export async function connectDB() {
  const rawUri = process.env.MONGO_URI;
  const dbName = process.env.MONGO_DB_NAME || 'rxassure_prod';

  if (!rawUri) {
    throw new Error('MONGO_URI environment variable is missing.');
  }

  const mongoUri = normalizeMongoUri(rawUri);
  mongoose.set('strictQuery', true);

  await mongoose.connect(mongoUri, {
    dbName,
    autoIndex: true,
    serverSelectionTimeoutMS: 10000,
  });

  console.log(`[db] Connected to MongoDB database "${dbName}"`);
  return mongoose.connection;
}
