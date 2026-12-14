import { Request, Response, NextFunction } from "express";

export interface CustomError extends Error {
  status?: number;
  details?: unknown;
}

export function errorHandler(
  err: CustomError,
  req: Request,
  res: Response,
  next: NextFunction
) {
  const status = err.status || 500;
  const message = err.message || "Une erreur interne du serveur est survenue.";

  // Standardized logging for errors
  console.error(`[EXPRESS ERROR] [${req.method} ${req.url}]: ${message}`, {
    status,
    stack: err.stack,
    details: err.details
  });

  res.status(status).json({
    error: true,
    message,
    status,
    details: err.details || null,
    timestamp: Date.now()
  });
}
