import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Response } from 'express';
import { ZodValidationException } from 'nestjs-zod';

/** Structured error body used by every endpoint. */
export interface ApiErrorBody {
  statusCode: number;
  error: string;
  message: string;
  details?: unknown;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const body = this.toBody(exception);
    if (body.statusCode >= 500) {
      this.logger.error(exception instanceof Error ? exception.stack : String(exception));
    }
    res.status(body.statusCode).json(body);
  }

  private toBody(exception: unknown): ApiErrorBody {
    if (exception instanceof ZodValidationException) {
      return {
        statusCode: HttpStatus.BAD_REQUEST,
        error: 'Bad Request',
        message: 'Validation failed',
        // Zod 4 errors keep `issues` non-enumerable, so serialise them explicitly; the web forms
        // read details.issues to show each field's message.
        details: {
          issues: (
            exception.getZodError() as { issues: { path: PropertyKey[]; message: string }[] }
          ).issues.map((i) => ({ path: i.path.map(String), message: i.message })),
        },
      };
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const response = exception.getResponse();
      const message =
        typeof response === 'string'
          ? response
          : String((response as { message?: unknown }).message ?? exception.message);
      // A service may attach structured details, e.g. similar listings on a duplicate check.
      const details =
        typeof response === 'object' && response !== null && 'details' in response
          ? (response as { details?: unknown }).details
          : undefined;
      return {
        statusCode: status,
        error: HttpStatus[status] ?? 'Error',
        message,
        ...(details !== undefined && { details }),
      };
    }
    // Never leak internal error details to clients.
    return {
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      error: 'Internal Server Error',
      message: 'An unexpected error occurred',
    };
  }
}
