import { AnalysisResult } from '../types';
import { recalculateAnalysis } from './calculations';

/**
 * Executes Dixon-Coles and Poisson probability recalculations in a background
 * Web Worker thread to preserve 60fps responsiveness on the main thread.
 * 
 * Implements a bulletproof fallback to synchronous execution in case the browser
 * does not support workers, or if security/sandbox environments prevent Worker execution.
 */
export async function recalculateAnalysisAsync(currentResult: AnalysisResult): Promise<AnalysisResult> {
  if (typeof window === 'undefined' || !window.Worker) {
    return recalculateAnalysis(currentResult);
  }

  try {
    // Resolve calculations module absolute URL for worker-side ES module importing
    const calculationsUrl = new URL('./calculations', import.meta.url).href;

    // Inline worker leveraging ES module imports
    const workerCode = `
      self.onmessage = async (event) => {
        try {
          const module = await import(${JSON.stringify(calculationsUrl)});
          const recalculated = module.recalculateAnalysis(event.data);
          self.postMessage({ success: true, result: recalculated });
        } catch (err) {
          self.postMessage({ 
            success: false, 
            error: err instanceof Error ? err.message : String(err) 
          });
        }
      };
    `;

    return await new Promise<AnalysisResult>((resolve) => {
      const blob = new Blob([workerCode], { type: 'application/javascript' });
      const blobUrl = URL.createObjectURL(blob);
      
      // Attempt to instantiate an ES Module Web Worker
      const worker = new Worker(blobUrl, { type: 'module' });

      // Safety timeout: 300ms before forcing sync fallback to preserve fluid UI responsiveness in sandboxed environments
      const fallbackTimeout = setTimeout(() => {
        worker.terminate();
        URL.revokeObjectURL(blobUrl);
        console.info('[MathWorker] Background thread initialization deferred. Running on main thread instantly.');
        resolve(recalculateAnalysis(currentResult));
      }, 300);

      worker.onmessage = (event) => {
        clearTimeout(fallbackTimeout);
        worker.terminate();
        URL.revokeObjectURL(blobUrl);

        if (event.data.success) {
          resolve(event.data.result);
        } else {
          console.warn('[MathWorker] Worker execution failed, using synchronous fallback:', event.data.error);
          resolve(recalculateAnalysis(currentResult));
        }
      };

      worker.onerror = (error) => {
        clearTimeout(fallbackTimeout);
        worker.terminate();
        URL.revokeObjectURL(blobUrl);
        console.warn('[MathWorker] Worker error or instantiation failure, using synchronous fallback:', error);
        resolve(recalculateAnalysis(currentResult));
      };

      worker.postMessage(currentResult);
    });
  } catch (workerInitError) {
    console.warn('[MathWorker] Worker initialization error. Using synchronous fallback:', workerInitError);
    return recalculateAnalysis(currentResult);
  }
}
