import { Pool, type PoolClient } from 'pg';
import type { SupabaseClient } from '@supabase/supabase-js';
import { localDatabaseUrl } from './config';
export type LocalActor = { userId: string; aal: 'aal1' | 'aal2' };
const pools = globalThis as typeof globalThis & { bakeryLocalPool?: Pool };
export function localPool() {
  const connectionString = localDatabaseUrl();
  return (pools.bakeryLocalPool ||= new Pool({
    connectionString,
    max: 8,
    connectionTimeoutMillis: 5000,
    statement_timeout: 15000,
  }));
}
export async function transaction<T>(
  actor: LocalActor | null,
  service: boolean,
  work: (client: PoolClient) => Promise<T>
) {
  const client = await localPool().connect();
  try {
    await client.query('begin');
    await client.query(
      "select set_config('request.jwt.claim.sub',$1,true),set_config('request.jwt.claims',$2,true)",
      [actor?.userId || '', JSON.stringify({ aal: actor?.aal || 'aal1' })]
    );
    await client.query(
      `set local role ${service ? 'bakery_local_service' : actor ? 'bakery_local_authenticated' : 'bakery_local_anon'}`
    );
    const value = await work(client);
    await client.query('commit');
    return value;
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}
type Row = Record<string, unknown>;
type Result = { data: any; error: { message: string } | null }; // Compatibility boundary for the existing Supabase data interface.
const tables = new Set([
  'customers',
  'staff',
  'categories',
  'products',
  'daily_stock',
  'delivery_rules',
  'delivery_addresses',
  'orders',
  'order_items',
  'payment_attempts',
  'payment_events',
  'order_status_history',
  'order_requests',
  'notifications',
  'audit_log',
  'rate_limits',
]);
const rpcArguments: Record<string, Record<string, string>> = {
  consume_rate_limit: { p_key: 'text', p_limit: 'integer', p_seconds: 'integer' },
  is_staff_email: { p_email: 'text' },
  create_order: { p_items: 'jsonb', p_address: 'jsonb', p_date: 'date', p_key: 'uuid' },
  begin_simulated_payment: { p_order: 'uuid', p_customer: 'uuid' },
  apply_payment_event: {
    p_payment: 'uuid',
    p_reference: 'text',
    p_event: 'text',
    p_status: 'text',
    p_pence: 'integer',
    p_currency: 'text',
    p_actual: 'numeric',
    p_asset: 'text',
    p_network: 'text',
    p_payload: 'jsonb',
  },
  transition_order: { p_order: 'uuid', p_status: 'text', p_note: 'text' },
  admin_write: { p_action: 'text', p_data: 'jsonb' },
  request_order_review: { p_order: 'uuid', p_kind: 'text', p_reason: 'text' },
  expire_reservations: {},
  claim_notifications: { p_limit: 'integer' },
};
function identifier(name: string) {
  if (!/^[a-z_][a-z0-9_]*$/.test(name)) throw new Error('Invalid database identifier');
  return `"${name}"`;
}
class LocalQuery implements PromiseLike<Result> {
  private operation = 'select';
  private values: Row = {};
  private columns = '*';
  private conflict = '';
  private filters: { column: string; value: unknown; multiple: boolean }[] = [];
  private sort: { column: string; ascending: boolean } | null = null;
  private count = 1000;
  private cardinality: 'many' | 'one' | 'optional' = 'many';
  constructor(
    private table: string,
    private actor: LocalActor | null,
    private service: boolean
  ) {
    if (!tables.has(table)) throw new Error('Unknown local table');
  }
  select(columns = '*') {
    this.columns = columns;
    return this;
  }
  insert(values: Row) {
    this.operation = 'insert';
    this.values = values;
    return this;
  }
  upsert(values: Row, options: { onConflict?: string } = {}) {
    this.operation = 'upsert';
    this.values = values;
    this.conflict = options.onConflict || 'id';
    return this;
  }
  update(values: Row) {
    this.operation = 'update';
    this.values = values;
    return this;
  }
  eq(column: string, value: unknown) {
    this.filters.push({ column, value, multiple: false });
    return this;
  }
  in(column: string, value: unknown[]) {
    this.filters.push({ column, value, multiple: true });
    return this;
  }
  order(column: string, options: { ascending?: boolean } = {}) {
    this.sort = { column, ascending: options.ascending !== false };
    return this;
  }
  limit(count: number) {
    this.count = Math.max(0, Math.min(count, 1000));
    return this;
  }
  single() {
    this.cardinality = 'one';
    return this;
  }
  maybeSingle() {
    this.cardinality = 'optional';
    return this;
  }
  then<TResult1 = Result, TResult2 = never>(
    resolve?: ((value: Result) => TResult1 | PromiseLike<TResult1>) | null,
    reject?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
  ): PromiseLike<TResult1 | TResult2> {
    return this.execute().then(resolve, reject);
  }
  private async execute(): Promise<Result> {
    try {
      return await transaction(this.actor, this.service, async (client) => {
        const parameters: unknown[] = [];
        const parameter = (value: unknown) => {
          parameters.push(value);
          return `$${parameters.length}`;
        };
        const target = `public.${identifier(this.table)}`;
        const where = () =>
          this.filters.length
            ? ' where ' +
              this.filters
                .map((f) =>
                  f.multiple
                    ? `${identifier(f.column)} = any(${parameter(f.value)})`
                    : `${identifier(f.column)} = ${parameter(f.value)}`
                )
                .join(' and ')
            : '';
        let sql: string;
        if (this.operation === 'select')
          sql = `select to_jsonb(t) as row from ${target} t${where()}${this.sort ? ` order by ${identifier(this.sort.column)} ${this.sort.ascending ? 'asc' : 'desc'}` : ''} limit ${this.count}`;
        else if (this.operation === 'update') {
          if (!this.filters.length) throw new Error('Local updates require a filter');
          sql = `update ${target} set ${Object.entries(this.values)
            .map(([key, value]) => `${identifier(key)}=${parameter(value)}`)
            .join(',')}${where()} returning to_jsonb(${identifier(this.table)}) as row`;
        } else {
          const entries = Object.entries(this.values);
          if (!entries.length) throw new Error('No values supplied');
          sql = `insert into ${target} (${entries.map(([key]) => identifier(key)).join(',')}) values (${entries.map(([, v]) => parameter(v)).join(',')})`;
          if (this.operation === 'upsert')
            sql += ` on conflict (${identifier(this.conflict)}) do update set ${entries
              .filter(([key]) => key !== this.conflict)
              .map(([key]) => `${identifier(key)}=excluded.${identifier(key)}`)
              .join(',')}`;
          sql += ` returning to_jsonb(${identifier(this.table)}) as row`;
        }
        const result = await client.query<{ row: Row }>(sql, parameters);
        const rows = result.rows.map((r) => r.row);
        const relationships = [...this.columns.matchAll(/([a-z_]+)\(\*\)/g)].map((m) => m[1]);
        for (const relation of relationships) {
          if (
            this.table !== 'orders' ||
            !['order_items', 'payment_attempts', 'order_status_history'].includes(relation)
          )
            throw new Error('Unsupported local relationship');
          const nested = await client.query<{ row: Row }>(
            `select to_jsonb(t) as row from public.${identifier(relation)} t where order_id=any($1::uuid[])`,
            [rows.map((r) => r.id)]
          );
          for (const row of rows)
            row[relation] = nested.rows.filter((r) => r.row.order_id === row.id).map((r) => r.row);
        }
        let data: Row[] = rows;
        if (!this.columns.includes('*')) {
          const selected = this.columns.split(',');
          selected.forEach(identifier);
          data = rows.map((row) => Object.fromEntries(selected.map((c) => [c, row[c]])));
        }
        if (this.cardinality === 'one' && data.length !== 1)
          return { data: null, error: { message: 'Expected one record' } };
        if (this.cardinality === 'optional' && data.length > 1)
          return { data: null, error: { message: 'Expected at most one record' } };
        return { data: this.cardinality === 'many' ? data : data[0] || null, error: null };
      });
    } catch (error) {
      return {
        data: null,
        error: {
          message: error instanceof Error ? error.message : 'Local database operation failed',
        },
      };
    }
  }
}
export function localClient(actor: LocalActor | null = null, service = false): SupabaseClient {
  const client = {
    from: (table: string) => new LocalQuery(table, actor, service),
    async rpc(name: string, args: Row = {}) {
      try {
        const definition = rpcArguments[name];
        if (!definition) throw new Error('Unknown local database function');
        const values: unknown[] = [];
        const params = Object.entries(args).map(([key, value]) => {
          const type = definition[key];
          if (!type) throw new Error('Unknown local function parameter');
          values.push(type === 'jsonb' ? JSON.stringify(value) : value);
          return `${identifier(key)}=>$${values.length}::${type}`;
        });
        const isSet = name === 'claim_notifications';
        const result = await transaction(actor, service, (c) =>
          c.query(
            `select ${isSet ? 'to_jsonb(t)' : 't'} as value from public.${identifier(name)}(${params.join(',')}) t`,
            values
          )
        );
        return {
          data: isSet ? result.rows.map((r) => r.value) : result.rows[0]?.value,
          error: null,
        };
      } catch (error) {
        return {
          data: null,
          error: { message: error instanceof Error ? error.message : 'Local RPC failed' },
        };
      }
    },
  };
  // The local implementation intentionally supports only the data operations used
  // by this application. Auth and file storage have explicit local adapters.
  return client as unknown as SupabaseClient;
}
