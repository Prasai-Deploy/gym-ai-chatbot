export class AppError extends Error {
  public readonly statusCode: number;
  public readonly isOperational: boolean;

  constructor(message: string, statusCode: number, isOperational = true) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = isOperational;
    Error.captureStackTrace(this, this.constructor);
  }
}

/** A response message written explicitly for the caller, without upstream error text. */
export class PublicAppError extends AppError {
  constructor(
    public readonly code: string,
    message: string,
    statusCode: number,
    public readonly retryable = false,
  ) {
    super(message, statusCode);
  }
}

export class ValidationError extends AppError {
  public readonly details: any;
  constructor(message: string, details?: any) {
    super(message, 400);
    this.details = details;
  }
}

export class AuthError extends AppError {
  constructor(message: string = 'Unauthorized') {
    super(message, 401);
  }
}

export class ForbiddenError extends AppError {
  constructor(message: string = 'Forbidden') {
    super(message, 403);
  }
}

export class SubscriptionRequiredError extends AppError {
  public readonly code: string = 'SUBSCRIPTION_REQUIRED';
  public readonly entitlementState: string;

  constructor(
    message: string = 'An active STRIVA subscription is required to access this feature.',
    entitlementState: string = 'EXPIRED'
  ) {
    super(message, 403);
    this.entitlementState = entitlementState;
  }
}

export class NotFoundError extends AppError {
  constructor(message: string = 'Resource not found') {
    super(message, 404);
  }
}

export class BusinessError extends AppError {
  constructor(message: string) {
    super(message, 422);
  }
}

export class ConflictError extends AppError {
  constructor(message: string = 'Conflict') {
    super(message, 409);
  }
}

export class DatabaseError extends AppError {
  constructor(message: string = 'Database operation failed') {
    super(message, 500);
  }
}


