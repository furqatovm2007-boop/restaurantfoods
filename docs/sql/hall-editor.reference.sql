-- REFERENCE ONLY — nothing to run. The full-screen 2D hall editor (public/hall-editor.js, app/hall-save.ts) needs
-- no schema change: all its data lives in Cloudflare D1 in columns / settings that already exist.
--
--   restaurant_tables  number, floor (= zone), seats, x, y (centre, % of the hall), shape ('rectangle' | 'round'),
--                      active (0 = removed from the hall), view_url (the owner's own 360° photo)
--   restaurants        floors (zone count, 1–10 — "+ Hudud" raises it), tables (grows with the hall)
--   app_settings       'tablemeta:<restaurant>'  { "<number>": { zone, kind: 'rect'|'round'|'vip', tags, walkin,
--                                                    rot: 0 | 90 } }            ← rotation, Kabinka
--                      'hallscene:<restaurant>'  { items: [{ id, type: 'entrance'|'window'|'stage'|'bar'|'vip'|'plant',
--                                                    floor, x, y }],              ← landmarks ("Orientir")
--                                                  zones: { "1": "Asosiy zal", "2": "Teras" } }  ← zone names
--
-- Read them, for example:
SELECT number, floor, seats, x, y, shape, active, view_url FROM restaurant_tables WHERE restaurant_id = 'RESTAURANT_ID' ORDER BY floor, number;
SELECT key, value FROM app_settings WHERE key IN ('tablemeta:RESTAURANT_ID', 'hallscene:RESTAURANT_ID');
--
-- If these ever move to real columns, the equivalent would be (NOT applied):
--   ALTER TABLE restaurant_tables ADD COLUMN rotation INTEGER NOT NULL DEFAULT 0;   -- 0 | 90
--   ALTER TABLE restaurants ADD COLUMN hall_zones TEXT NOT NULL DEFAULT '{}';       -- JSON { "1": "Asosiy zal" }
--   ALTER TABLE restaurants ADD COLUMN hall_landmarks TEXT NOT NULL DEFAULT '[]';   -- JSON [{ type, floor, x, y }]
