# Her Golden Era

Next.js wrapper for the "Her Golden Era" birthday invite.

The invite itself is a single self-contained file at `public/invite.html`. It is
served unchanged: `next.config.js` rewrites `/` to `/invite.html`, so visiting
the site root shows the invite with its original markup, styles, and scripts
intact (Tailwind via CDN, vanilla JS, localStorage persistence).

## Run

```bash
npm install
npm run dev     # http://localhost:3000
```

## Build

```bash
npm run build
npm run start
```

## Notes

- All interactive state (portrait, toast count, guestbook, uploaded photos) is
  per-browser only, as in the original file. No database is wired up.
- To make the gallery, guestbook, or toast count shared across guests, add a
  backend later. The gallery already has Cloudinary/Supabase upload hooks stubbed
  in `public/invite.html` (`GALLERY_UPLOAD_CONFIG`).
