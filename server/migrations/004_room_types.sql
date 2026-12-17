CREATE TABLE room_types (
  id text PRIMARY KEY,
  property_id text NOT NULL REFERENCES properties (id),
  payload jsonb NOT NULL
);

-- Existing units already share a type ID. Use a stable representative per type.
INSERT INTO room_types (id, property_id, payload)
SELECT DISTINCT ON (property_id, payload->>'roomTypeId')
  payload->>'roomTypeId',
  property_id,
  jsonb_build_object(
    'name', payload->>'type',
    'capacity', payload->'capacity',
    'baseRate', payload->'ratePerNight',
    'sizeSqm', payload->'sizeSqm',
    'amenities', COALESCE(payload->'amenities', '[]'::jsonb),
    'description', '',
    'bedConfiguration', 'Bed details on request',
    'photos', '[]'::jsonb
  )
FROM rooms
WHERE NULLIF(trim(payload->>'roomTypeId'), '') IS NOT NULL
ORDER BY property_id, payload->>'roomTypeId', id;
