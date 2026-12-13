export type SessionRow = {
  id: string;
  event_id: string;
  title: string;
  description: string;
  starts_at: Date;
  ends_at: Date;
  capacity: number;
  created_at: Date;
  updated_at: Date;
};

export type SessionWithSeats = SessionRow & {
  confirmed: number;
  available: number;
};

export type TimeWindow = {
  starts_at: Date;
  ends_at: Date;
};
