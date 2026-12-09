let activeFileStore = null;

export function setFileStore(store) {
  activeFileStore = store;
}

export function getFileStore() {
  if (activeFileStore) {
    return activeFileStore;
  }
  const { expoFileStore } = require('./expoFileStore');
  return expoFileStore;
}
