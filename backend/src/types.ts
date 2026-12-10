export type SellerIdentity = { userId: string; email: string; displayName: string; fullName?: string | null };
export type GetSellerIdentity = () => Promise<SellerIdentity | null>;

// Storage contract implemented by the PostgreSQL adapter.
export interface QueryResult<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta: { changes: number };
}
export interface PreparedStatement {
  bind(...values: unknown[]): PreparedStatement;
  first<T = Record<string, any>>(column?: string): Promise<T | null>;
  all<T = Record<string, any>>(): Promise<QueryResult<T>>;
  run(): Promise<QueryResult>;
}
export interface Database {
  prepare(sql: string): PreparedStatement;
  batch(statements: PreparedStatement[]): Promise<QueryResult[]>;
}
export interface DocumentStore {
  put(key: string, bytes: ArrayBuffer | Uint8Array): Promise<void>;
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
  delete(key: string): Promise<void>;
}
export type BackendBindings = { DB?: Database; BUCKET?: DocumentStore; DOCUMENT_KEY?: string; BUYER_ORIGINS?: string };
