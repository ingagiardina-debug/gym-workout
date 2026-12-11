/**
 * IndexedDB data layer.
 * Stores: workouts (completed sessions), settings.
 * Kept framework-free so it can be reused after a React/Vite migration.
 */
const DB = (() => {
  const DB_NAME = 'lifttrack';
  const DB_VERSION = 1;
  let dbPromise = null;

  function open() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains('workouts')) {
          const store = db.createObjectStore('workouts', { keyPath: 'id', autoIncrement: true });
          store.createIndex('byDate', 'date');
          store.createIndex('byDayId', 'dayId');
        }
        if (!db.objectStoreNames.contains('settings')) {
          db.createObjectStore('settings', { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  function tx(storeName, mode) {
    return open().then((db) => db.transaction(storeName, mode).objectStore(storeName));
  }

  // --- Workouts ---
  async function saveWorkout(workout) {
    const store = await tx('workouts', 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.add(workout);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function getWorkoutsByDay(dayId) {
    const store = await tx('workouts', 'readonly');
    return new Promise((resolve, reject) => {
      const req = store.index('byDayId').getAll(dayId);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function getAllWorkouts() {
    const store = await tx('workouts', 'readonly');
    return new Promise((resolve, reject) => {
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }

  async function deleteAllWorkouts() {
    const store = await tx('workouts', 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  // --- Settings ---
  async function getSetting(key, fallback) {
    try {
      const store = await tx('settings', 'readonly');
      return new Promise((resolve) => {
        const req = store.get(key);
        req.onsuccess = () => resolve(req.result ? req.result.value : fallback);
        req.onerror = () => resolve(fallback);
      });
    } catch { return fallback; }
  }

  async function setSetting(key, value) {
    const store = await tx('settings', 'readwrite');
    return new Promise((resolve, reject) => {
      const req = store.put({ key, value });
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  return { saveWorkout, getWorkoutsByDay, getAllWorkouts, deleteAllWorkouts, getSetting, setSetting };
})();
