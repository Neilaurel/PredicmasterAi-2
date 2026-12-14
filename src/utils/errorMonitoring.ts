export interface ErrorLogEntry {
  message: string;
  stack?: string;
  timestamp: string;
  url: string;
  context?: Record<string, any>;
}

class ErrorMonitor {
  private logs: ErrorLogEntry[] = [];
  private maxLogs = 50;

  public captureError(error: Error, context?: Record<string, any>) {
    const entry: ErrorLogEntry = {
      message: error.message,
      stack: error.stack,
      timestamp: new Date().toISOString(),
      url: window.location.href,
      context,
    };

    console.error('[SmartPick ErrorMonitor]', entry);
    this.logs.unshift(entry);
    if (this.logs.length > this.maxLogs) {
      this.logs.pop();
    }

    try {
      localStorage.setItem('smartpick_error_logs', JSON.stringify(this.logs));
    } catch (e) {
      // ignore quota exceeded
    }
  }

  public getLogs(): ErrorLogEntry[] {
    return this.logs;
  }

  public clearLogs() {
    this.logs = [];
    localStorage.removeItem('smartpick_error_logs');
  }
}

export const errorMonitor = new ErrorMonitor();
