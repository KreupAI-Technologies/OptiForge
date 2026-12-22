import { ArgumentMetadata, Injectable, ValidationPipe } from '@nestjs/common';
import { getMetadataStorage } from 'class-validator';

/**
 * The global ValidationPipe, minus one false alarm. Screens send `companyId`
 * out of habit; the server never trusts it (TenantInterceptor overwrites it
 * with the login's company). With forbidNonWhitelisted, a DTO that doesn't
 * declare it answered "property companyId should not exist" and the form could
 * not be saved. It carries no information, so it is dropped instead.
 */
@Injectable()
export class BodyValidationPipe extends ValidationPipe {
  async transform(value: any, metadata: ArgumentMetadata): Promise<any> {
    if (
      (metadata.type === 'body' || metadata.type === 'query') &&
      metadata.metatype &&
      value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      'companyId' in value &&
      !declares(metadata.metatype, 'companyId')
    ) {
      const { companyId: _ignored, ...rest } = value;
      return super.transform(rest, metadata);
    }
    return super.transform(value, metadata);
  }
}

/** Whether a DTO class validates `property`; classes without any rules count as declaring it. */
function declares(dto: abstract new (...args: any[]) => unknown, property: string): boolean {
  const rules = getMetadataStorage().getTargetValidationMetadatas(dto, '', false, false);
  return !rules.length || rules.some((r) => r.propertyName === property);
}
