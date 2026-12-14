import { apiClient } from './apiClient';

export interface OfflineTask {
  id: string;
  url: string;
  method: 'POST' | 'PUT' | 'DELETE';
  data?: any;
  timestamp: number;
}

const STORAGE_KEY = 'smartpick_offline_queue';

// Retrieve queue from localStorage
function getQueue(): OfflineTask[] {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch (e) {
    return [];
  }
}

// Persist queue to localStorage
function saveQueue(queue: OfflineTask[]) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
  } catch (e) {
    console.error('Failed to save offline queue:', e);
  }
}

// Add a transaction to the offline queue
export function enqueueOfflineTask(url: string, method: 'POST' | 'PUT' | 'DELETE', data?: any) {
  const queue = getQueue();
  const task: OfflineTask = {
    id: Math.random().toString(36).substring(2, 9),
    url,
    method,
    data,
    timestamp: Date.now(),
  };
  queue.push(task);
  saveQueue(queue);
  console.log(`[Offline Sync] Task enqueued for ${url} (${method})`);
}

// Synchronize all pending tasks in the queue
export async function syncOfflineQueue(): Promise<boolean> {
  const queue = getQueue();
  if (queue.length === 0) return true;

  console.log(`[Offline Sync] Synchronizing ${queue.length} pending offline tasks...`);
  const remaining: OfflineTask[] = [];
  let allSuccess = true;

  for (const task of queue) {
    try {
      if (task.method === 'POST') {
        await apiClient.post(task.url, task.data);
      } else if (task.method === 'PUT') {
        await apiClient.put(task.url, task.data);
      } else if (task.method === 'DELETE') {
        await apiClient.delete(task.url);
      }
      console.log(`[Offline Sync] Task successfully synced: ${task.url}`);
    } catch (error: any) {
      // If it is a bad request or logic error, do not block other requests.
      // If it is a network error (status 0), keep the task for next try.
      if (error && error.status === 0) {
        remaining.push(task);
        allSuccess = false;
        console.warn(`[Offline Sync] Host still unreachable for ${task.url}. Retrying later.`);
      } else {
        console.error(`[Offline Sync] Task failed and discarded due to validation error on ${task.url}:`, error);
      }
    }
  }

  saveQueue(remaining);
  return allSuccess;
}

// Auto-register listener for online events
if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    console.log('[Offline Sync] Device went online. Triggering automatic background replay...');
    syncOfflineQueue();
  });
}
