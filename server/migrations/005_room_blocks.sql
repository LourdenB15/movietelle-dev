CREATE TABLE room_blocks (
  id text PRIMARY KEY,
  room_id text NOT NULL REFERENCES rooms (id),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  reason text NOT NULL DEFAULT '',
  CHECK (starts_on < ends_on)
);

CREATE INDEX room_blocks_room_dates_idx ON room_blocks (room_id, starts_on, ends_on);
