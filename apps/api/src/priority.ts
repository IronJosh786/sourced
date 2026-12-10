let activeQuestions = 0;
let backgroundTask: AbortController | null = null;

export async function asQuestion<T>(work: () => Promise<T>): Promise<T> {
  activeQuestions += 1;
  backgroundTask?.abort();
  try {
    return await work();
  } finally {
    activeQuestions -= 1;
  }
}

export function startBackgroundTask() {
  if (activeQuestions > 0) return null;
  backgroundTask = new AbortController();
  return backgroundTask.signal;
}
