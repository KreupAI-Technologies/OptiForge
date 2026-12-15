import { ConflictException, Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppDocument, AppDocumentCounter } from './app-document.entity';

const ISO_DATE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})$/;

/** JSON turns Dates into strings; turn them back so service date maths keeps working. */
export function reviveDates<T>(value: T): T {
  if (typeof value === 'string') {
    return (ISO_DATE.test(value) ? new Date(value) : value) as unknown as T;
  }
  if (Array.isArray(value)) {
    return value.map((v) => reviveDates(v)) as unknown as T;
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = reviveDates(v);
    }
    return out as T;
  }
  return value;
}

const VERSION = Symbol('documentVersion');

/**
 * Remember which stored version a loaded record came from. A symbol key is
 * never serialised (JSON, Object.entries), and it is enumerable so that the
 * usual `{ ...existing, ...changes }` update keeps it and stays
 * conflict-checked.
 */
function withVersion<T extends object>(doc: T, version: number): T {
  Object.defineProperty(doc, VERSION, {
    value: version,
    enumerable: true,
    writable: true,
    configurable: true,
  });
  return doc;
}

/**
 * A named set of records of one type, stored in app_documents. Records are
 * plain objects with a string `id`. All reads go through the tenant filter.
 */
export class DocumentCollection<T extends { id: string }> {
  constructor(
    readonly name: string,
    private readonly docs: Repository<AppDocument>,
    private readonly counters: Repository<AppDocumentCounter>,
  ) {}

  async all(): Promise<T[]> {
    const rows = await this.docs.find({
      where: { collection: this.name },
      order: { createdAt: 'ASC' },
    });
    return rows.map((r) => withVersion(reviveDates(r.data) as T, r.version));
  }

  async get(id: string): Promise<T | null> {
    const row = await this.docs.findOne({ where: { collection: this.name, docId: id } });
    return row ? withVersion(reviveDates(row.data) as T, row.version) : null;
  }

  async insert(doc: T): Promise<T> {
    await this.docs.save(
      this.docs.create({
        collection: this.name,
        docId: doc.id,
        companyId: (doc as any).companyId ?? null,
        data: toJson(doc),
        version: 1,
      }),
    );
    return withVersion(doc, 1);
  }

  /**
   * Replace a stored record with `doc` (matched by id). When `doc` was loaded
   * through this collection, the write only lands if nobody saved the record
   * since; otherwise it is refused with 409 so two concurrent edits (two
   * payments on one invoice) can't silently overwrite each other.
   */
  async save(doc: T): Promise<T> {
    const loadedVersion: number | undefined = (doc as any)[VERSION];
    if (loadedVersion === undefined) {
      const row = await this.docs.findOne({ where: { collection: this.name, docId: doc.id } });
      if (!row) {
        return this.insert(doc);
      }
      return this.write(doc, row.version);
    }
    return this.write(doc, loadedVersion);
  }

  private async write(doc: T, expectedVersion: number): Promise<T> {
    const result = await this.docs
      .createQueryBuilder()
      .update(AppDocument)
      .set({ data: toJson(doc) as any, version: () => '"version" + 1', updatedAt: () => 'now()' })
      .where('"collection" = :collection AND "docId" = :docId AND "version" = :expectedVersion', {
        collection: this.name,
        docId: doc.id,
        expectedVersion,
      })
      .execute();
    if (!result.affected) {
      throw new ConflictException(
        'This record was changed by someone else. Reload it and try again.',
      );
    }
    return withVersion(doc, expectedVersion + 1);
  }

  async remove(id: string): Promise<boolean> {
    const result = await this.docs.delete({ collection: this.name, docId: id });
    return !!result.affected;
  }

  /** Next running number for this collection (1, 2, 3 ...), atomic in the database. */
  async nextNumber(): Promise<number> {
    const rows: Array<{ value: string }> = await this.counters.query(
      `INSERT INTO "app_document_counters" ("name", "value") VALUES ($1, 1)
       ON CONFLICT ("name") DO UPDATE SET "value" = "app_document_counters"."value" + 1
       RETURNING "value"`,
      [this.name],
    );
    return Number(rows[0].value);
  }
}

function toJson<T>(doc: T): Record<string, unknown> {
  return JSON.parse(JSON.stringify(doc));
}

@Injectable()
export class DocumentStore {
  constructor(
    @InjectRepository(AppDocument) private readonly docs: Repository<AppDocument>,
    @InjectRepository(AppDocumentCounter) private readonly counters: Repository<AppDocumentCounter>,
  ) {}

  collection<T extends { id: string }>(name: string): DocumentCollection<T> {
    return new DocumentCollection<T>(name, this.docs, this.counters);
  }

  /**
   * Run `work` in one database transaction: every collection taken from the
   * store it receives writes through that transaction, so a multi-record
   * change (a payment and the invoice balance it settles) lands whole or not
   * at all. Inside an outer transaction this joins it.
   */
  async transaction<R>(work: (tx: DocumentStore) => Promise<R>): Promise<R> {
    if (this.docs.manager.queryRunner?.isTransactionActive) {
      return work(this);
    }
    return this.docs.manager.transaction((em) =>
      work(new DocumentStore(em.getRepository(AppDocument), em.getRepository(AppDocumentCounter))),
    );
  }
}
