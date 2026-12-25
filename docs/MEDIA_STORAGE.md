# Media storage: Cloudflare R2 + Supabase Storage fallback

All uploaded images go through `POST /api/media` (alias `POST /api/upload`):

- restaurant covers and table photos;
- dish photos;
- decoration photos;
- florist photos;
- P2P payment receipts (`POST /api/bookings/p2p`).

The browser compresses every image first (`public/file-upload.js`, `window.RFImage`). It produces WebP, or JPEG where the browser cannot encode WebP:

| Kind | Max width | Quality | Target |
| --- | --- | --- | --- |
| dish, decoration, receipt, table, flower | 1200 px | 0.80 | up to 250 KB |
| restaurant cover / hero | 1600 px | 0.82 | up to 400 KB |

If a file is over its target, quality steps down by 0.08 at a time, to no lower than 0.60.

The server checks the real bytes (JPG, PNG or WebP only) and stores them with `app/media-store.ts`.

| Key | What |
| --- | --- |
| `restaurants/<restaurant_id>/<uuid>.webp` | cover, tables |
| `menu/<restaurant_id>/<uuid>.webp` | dish photos |
| `decorations/<restaurant_id>/<uuid>.webp` | decoration photos |
| `flowers/<florist_id>/<uuid>.webp` | bouquets |
| `receipts/<booking_id>-<hash>.webp` | P2P receipts (private; staff open them through `/api/bookings/p2p?receipt=1`) |
| `photos/<uuid>.jpg` | older uploads, still served |

Public images are always linked as `/api/media?key=<key>`, served with `Cache-Control: public, max-age=31536000, immutable`. That URL reads R2 first and then Supabase, so a link never changes whichever store took the file. Old `photos/...` links keep working.

## Order of stores

1. **R2** (binding `BUCKET`, bucket `restaurantfoods-media`), the default (`STORAGE_PROVIDER=r2` or unset).
2. **Supabase Storage**, private bucket `media`. It is used when R2 is missing or refuses the write (quota, outage), or first when `STORAGE_PROVIDER=supabase`. It is only active when the Worker has the secret `SUPABASE_SERVICE_ROLE_KEY`; that key is never sent to the browser. Without it, an R2 failure answers 503 with a clear message.

## Cleanup

- **Restaurant purge:** every photo of the restaurant is deleted, including folder keys and its bookings' receipts.
- **Dish photo:** replaced or removed, the old file is deleted. Dishes themselves are never deleted in the app; they are switched off.
- **Decoration:** removed, or its photo replaced, the old file is deleted.
- **Restaurant cover:** replaced, the old file is deleted.
- **P2P receipts older than 60 days:** deleted daily at 23:30 Tashkent. The payment record keeps its hash, so a re-used screenshot is still refused.

## wrangler.toml snippet

The project builds its Wrangler config from `vite.config.ts`; the binding there is already `BUCKET` → `restaurantfoods-media`. For a hand-written `wrangler.toml` it is:

```toml
[[r2_buckets]]
binding = "BUCKET"
bucket_name = "restaurantfoods-media"

[vars]
STORAGE_PROVIDER = "r2"   # "supabase" puts Supabase Storage first
```

## Windows CMD: create the bucket and the optional fallback

```bat
cd C:\path\to\restaurantfoods
npx wrangler login
npx wrangler r2 bucket list
npx wrangler r2 bucket create restaurantfoods-media
npx wrangler r2 bucket list
```

If `bucket list` already shows `restaurantfoods-media`, skip `create`: the bucket exists and the Worker is bound to it.

Optional Supabase fallback:

1. In the Supabase dashboard, open Storage, choose New bucket, name it `media` and keep it **private**.
2. Run the command below and paste the service role key (Project Settings, API) when asked:

```bat
npx wrangler secret put SUPABASE_SERVICE_ROLE_KEY
```

`SUPABASE_URL` is already a Worker variable.
