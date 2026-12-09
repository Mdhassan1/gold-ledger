import { AppError } from '../utils/errors';

let activeDatabase = null;

export function setDatabase(db) {
  activeDatabase = db;
}

export function getDatabase() {
  if (!activeDatabase) {
    throw new AppError('DATABASE_NOT_READY', 'The local database is not open yet.');
  }
  return activeDatabase;
}

export function hasDatabase() {
  return Boolean(activeDatabase);
}

export function resetDatabase() {
  activeDatabase = null;
}
