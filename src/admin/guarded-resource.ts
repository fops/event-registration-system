import { Resource, type ResourceMetadata } from '@adminjs/sql';
import { BaseRecord, type Filter } from 'adminjs';
import type { Knex } from 'knex';
import type { Database } from '../infrastructure/database/connection.js';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ColumnAccess = {
  /** Never read into memory or exposed, e.g. password hashes. */
  hidden?: string[];
  /** The only columns that may be filtered or sorted. */
  queryable: string[];
};

type ListOptions = {
  limit?: number;
  offset?: number;
  sort?: { sortBy?: string; direction?: 'asc' | 'desc' };
};

const escapeLike = (value: string) => value.replace(/[\\%_]/g, '\\$&');

const validDate = (value: unknown) => {
  if (typeof value !== 'string' || value === '') return undefined;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? undefined : date;
};

/**
 * The official SQL adapter, restricted to reading. All writes go through the use cases, and only
 * allowlisted columns can be searched, so a hidden column cannot be probed through filters.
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
    for (const column of this.access.hidden ?? []) unique.delete(column);
    return [...unique.values()];
  }

  override property(path: string) {
    return this.access.hidden?.includes(path) ? null : super.property(path);
  }

  override async count(filter: Filter): Promise<number> {
    const row = await this.filtered(filter).count({ total: '*' }).first();
    return Number(row?.total ?? 0);
  }

  override async find(filter: Filter, options: ListOptions): Promise<BaseRecord[]> {
    const query = this.filtered(filter).select('*');
    const { sortBy, direction } = options.sort ?? {};
    if (sortBy && this.access.queryable.includes(sortBy)) {
      query.orderBy(sortBy, direction === 'desc' ? 'desc' : 'asc');
    }
    // A unique tie-breaker keeps pagination stable.
    query.orderBy('id');
    if (options.limit) query.limit(options.limit);
    if (options.offset) query.offset(options.offset);
    return this.toRecords(await query);
  }

  override async findOne(id: string): Promise<BaseRecord | null> {
    const [record] = await this.findMany([id]);
    return record ?? null;
  }

  override async findMany(ids: (string | number)[]): Promise<BaseRecord[]> {
    const valid = ids.filter((id) => UUID.test(String(id)));
    if (valid.length === 0) return [];
    return this.toRecords(await this.source(this.table).whereIn('id', valid));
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

  private toRecords(rows: Record<string, unknown>[]): BaseRecord[] {
    return rows.map((row) => {
      const visible = { ...row };
      for (const column of this.access.hidden ?? []) delete visible[column];
      return new BaseRecord(visible, this);
    });
  }

  private filtered(filter: Filter): Knex.QueryBuilder {
    const query = this.source(this.table);
    for (const [column, element] of Object.entries(filter?.filters ?? {})) {
      if (!this.access.queryable.includes(column)) continue;
      const { property, value } = element;
      const type = property.type();

      if (typeof value === 'object') {
        const from = validDate(value.from);
        const to = validDate(value.to);
        if (from) query.where(column, '>=', from);
        if (to) query.where(column, '<=', to);
      } else if (type === 'uuid' || type === 'reference') {
        if (UUID.test(value)) query.where(column, value);
        else query.whereRaw('false');
      } else if (type === 'string' && !property.availableValues()) {
        query.whereILike(column, `%${escapeLike(value)}%`);
      } else {
        query.where(column, value);
      }
    }
    return query;
  }
}
