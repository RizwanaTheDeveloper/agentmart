// An answer from the server that is not a success. data: the whole answer, when it was readable (a paid feature sends more than a message).
export class ApiError extends Error {
  status: number;
  data?: Record<string, unknown>;
  constructor(message: string, status: number, data?: Record<string, unknown>) { super(message); this.status = status; this.data = data; }
}
