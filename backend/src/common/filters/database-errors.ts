import { HttpStatus } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { QueryFailedError } from 'typeorm';

export interface ClientError {
  status: HttpStatus;
  message: string;
}

/**
 * Postgres errors that are the client's fault, mapped to a status and a
 * message that names the problem without echoing SQL, table or constraint
 * names. Codes: https://www.postgresql.org/docs/current/errcodes-appendix.html
 */
const PG_CLIENT_ERRORS: Record<string, ClientError> = {
  '23505': { status: HttpStatus.CONFLICT, message: 'A record with these details already exists' },
  '23503': {
    status: HttpStatus.CONFLICT,
    message: 'This record is linked to another record that is missing or still in use',
  },
  '23502': { status: HttpStatus.BAD_REQUEST, message: 'A required field is missing' },
  '23514': { status: HttpStatus.BAD_REQUEST, message: 'A field has a value that is not allowed' },
  '22P02': { status: HttpStatus.BAD_REQUEST, message: 'A field has an invalid format' },
  '22001': { status: HttpStatus.BAD_REQUEST, message: 'A field value is too long' },
  '22003': { status: HttpStatus.BAD_REQUEST, message: 'A numeric field is out of range' },
  '22007': { status: HttpStatus.BAD_REQUEST, message: 'A date field has an invalid format' },
  '22008': { status: HttpStatus.BAD_REQUEST, message: 'A date field is out of range' },
};

/** The same faults raised by the Prisma client. https://www.prisma.io/docs/orm/reference/error-reference */
const PRISMA_CLIENT_ERRORS: Record<string, ClientError> = {
  P2000: PG_CLIENT_ERRORS['22001'],
  P2002: PG_CLIENT_ERRORS['23505'],
  P2003: PG_CLIENT_ERRORS['23503'],
  P2006: PG_CLIENT_ERRORS['22P02'],
  P2007: PG_CLIENT_ERRORS['22P02'],
  P2011: PG_CLIENT_ERRORS['23502'],
  P2012: PG_CLIENT_ERRORS['23502'],
  P2014: PG_CLIENT_ERRORS['23503'],
  P2020: PG_CLIENT_ERRORS['22003'],
  P2023: PG_CLIENT_ERRORS['22P02'],
  P2025: { status: HttpStatus.NOT_FOUND, message: 'Record not found' },
};

/** customerName / customer_name -> "customer name". */
function humanize(field: string): string {
  return field
    .replace(/_/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .trim();
}

function missing(field: string | undefined): ClientError {
  const base = PG_CLIENT_ERRORS['23502'];
  return field ? { ...base, message: `A required field is missing: ${humanize(field)}` } : base;
}

/**
 * The 4xx answer for a database error caused by the request's data, or null
 * when the error is the server's own fault (which stays a 500).
 */
export function clientErrorOf(exception: unknown): ClientError | null {
  if (exception instanceof QueryFailedError) {
    const { code, column } = exception as QueryFailedError & { code?: string; column?: string };
    if (code === '23502') return missing(column);
    return PG_CLIENT_ERRORS[code ?? ''] ?? null;
  }
  if (exception instanceof Prisma.PrismaClientKnownRequestError) {
    return PRISMA_CLIENT_ERRORS[exception.code] ?? null;
  }
  // Raised before any SQL runs, when the data does not fit the model. Only a
  // left-out field or a wrongly typed value is the request's fault: an unknown
  // argument means our own code and the model disagree.
  if (exception instanceof Prisma.PrismaClientValidationError) {
    const absent = /Argument `(\w+)` is missing/.exec(exception.message);
    if (absent) return missing(absent[1]);
    const invalid = /Invalid value for argument `(\w+)`/.exec(exception.message);
    if (invalid) {
      return {
        status: HttpStatus.BAD_REQUEST,
        message: `A field has an invalid format: ${humanize(invalid[1])}`,
      };
    }
    // e.g. "Argument `quantity`: Invalid value provided. Expected Decimal, provided String."
    const mistyped = /Argument `(\w+)`: Invalid value provided/.exec(exception.message);
    if (mistyped) {
      return {
        status: HttpStatus.BAD_REQUEST,
        message: `A field has an invalid format: ${humanize(mistyped[1])}`,
      };
    }
  }
  return null;
}
