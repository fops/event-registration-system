import { Resource, type ResourceMetadata } from '@adminjs/sql';
import { BaseRecord, type Filter } from 'adminjs';
import type { Database } from '../infrastructure/database/connection.js';
import { MAX_DATABASE_INTEGER, PAGE_SIZE, UUID_PATTERN } from './admin.constants.js';
import type { ColumnAccess, ListOptions, RecordList } from './admin.types.js';
import { applyFilters } from './filter-query.js';

function clamp(value: number | undefined, min: number, max: number, fallback: number): number {
  if (value === undefined || !Number.isInteger(value) || value < min) {
    return fallback;
  }

  return Math.min(value, max);
}

/**
 * The official SQL adapter, restricted to reading. All writes go through the services, and only
 * allowlisted columns can be searched.
 */
export class GuardedResource extends Resource {
  private readonly source: Database;
  private readonly table: string;
  private readonly access: ColumnAccess;

  constructor(metadata: ResourceMetadata, db: Database, access: ColumnAccess) {
    super(metadata);
    this.source = db;
    this.table = metadata.tableName;
    this.access = access;
  }

  override properties() {
    // The adapter repeats a column once per constraint on it.
    const unique = new Map(super.properties().map((property) => [property.path(), property]));

    for (const column of this.access.hidden ?? []) {
      unique.delete(column);
    }

    return [...unique.values()];
  }

  override property(path: string) {
    return this.access.hidden?.includes(path) ? null : super.property(path);
  }

  override async count(filter: Filter): Promise<number> {
    const row = await this.filtered(filter).count({ total: '*' }).first();

    return Number(row?.total ?? 0);
  }

  override async find(filter: Filter, options: ListOptions): Promise<RecordList> {
    const query = this.filtered(filter).select('*');
    const { sortBy, direction } = options.sort ?? {};

    if (sortBy && this.access.queryable.includes(sortBy)) {
      query.orderBy(sortBy, direction === 'desc' ? 'desc' : 'asc');
    }

    // A unique tie-breaker keeps pagination stable.
    query.orderBy('id');

    // AdminJS passes page and perPage through unchecked.
    query.limit(clamp(options.limit, 1, PAGE_SIZE.max, PAGE_SIZE.default));
    query.offset(clamp(options.offset, 0, MAX_DATABASE_INTEGER, 0));

    return this.toRecords(await query);
  }

  override async findOne(id: string): Promise<BaseRecord | null> {
    const [record] = await this.findMany([id]);

    return record ?? null;
  }

  override async findMany(ids: (string | number)[]): Promise<RecordList> {
    const valid = ids.filter((id) => UUID_PATTERN.test(String(id)));

    if (valid.length === 0) {
      return [];
    }

    const rows = await this.source(this.table).whereIn('id', valid);

    return this.toRecords(rows);
  }

  override async create(): Promise<never> {
    throw new Error(`Direct writes to ${this.table} are disabled`);
  }

  override async update(): Promise<never> {
    throw new Error(`Direct writes to ${this.table} are disabled`);
  }

  override async delete(): Promise<never> {
    throw new Error(`Direct writes to ${this.table} are disabled`);
  }

  private toRecords(rows: Record<string, unknown>[]): RecordList {
    return rows.map((row) => {
      const visible = { ...row };

      for (const column of this.access.hidden ?? []) {
        delete visible[column];
      }

      return new BaseRecord(visible, this);
    });
  }

  private filtered(filter: Filter) {
    return applyFilters(this.source(this.table), filter, this.access.queryable);
  }
}
