# Jennifer. G - Interior Design Portfolio

Portfolio site for Jennifer Gautama, interior designer based in Singapore.

**Live site:** [jellyarchi.vercel.app](https://jellyarchi.vercel.app/)

---

## Admin Area

The admin area at `/admin` allows Jennifer to manage projects, add progress updates with photos/videos, and add overall project stories. It provides a private JSON feed for the social-content assistant to draft Instagram/TikTok scripts.

### Features

- **Projects:** Name, location, type (HDB/Condo/Landed/Commercial), status, sharing toggle
- **Summary:** What the project is about
- **Project Brief:** One free-text field (collapsible) for the project's story, stored in `storyNotes`
- **Updates:** Timeline of site visit updates, each with date, notes, and media
- **Media:** Photos and videos up to 500MB, sent straight to Blob storage
- **Upload queue:** Files are saved on the phone first and upload while she uses the rest of the admin. Leaving Safari pauses them, and they carry on from the last finished part when the admin is open again (`admin/uploads.js`)
- **Dictation:** Mic button on text fields for voice input (Web Speech API)
- **Posts:** Each video sent to Jennifer. She watches it, records herself saying the script (in the browser or by uploading), and gets the final edit back to save and post. All its video files are removed 14 days after it is marked as posted; the title, caption, script and cover stay
- **Mobile-first:** Designed for on-site use from phone

### Setup

#### 1. Environment Variables

Add these in your Vercel project settings (Settings → Environment Variables):

| Variable | Description |
|----------|-------------|
| `ADMIN_PASSWORD` | Password for admin login |
| `CONTENT_API_TOKEN` | Bearer token for reading the content feed and sending finished videos |
| `BLOB_STORE_ID` | Vercel Blob store ID (OIDC auth, recommended) |
| `BLOB_READ_WRITE_TOKEN` | *Or* legacy Blob token (if not using OIDC) |

#### 2. Create a Vercel Blob Store

1. Go to your Vercel project dashboard → **Storage** tab
2. Click **Create Database** → **Blob**
3. Name it (e.g., "jelly-admin-storage")
4. If using OIDC (default for new stores): `BLOB_STORE_ID` is auto-added
5. If using legacy token: Copy `BLOB_READ_WRITE_TOKEN` and add manually

#### 3. Deploy

Push to main - site auto-deploys. Admin will be at `/admin`.

#### 4. First Use

1. Go to `/admin` and login with your `ADMIN_PASSWORD`
2. The 9 existing projects are automatically seeded on first data access, with the summary and photos from their public pages
3. Edit projects to add stories, updates, and photos

### Content Feed API

```
GET /api/projects
Authorization: Bearer YOUR_CONTENT_API_TOKEN
```

Returns 401 without token, or projects with `okToShare: true` including:
- Project details and story fields
- General photos (not tied to updates)
- Updates timeline with their media

Filter by date: `?since=2024-01-01T00:00:00.000Z` (catches projects OR updates changed since)

#### Response Shape

```json
[
  {
    "id": "...",
    "name": "...",
    "location": "...",
    "type": "hdb|condo|landed|commercial|other",
    "status": "in_progress|completed",
    "summary": "...",
    "storyDifficultRequest": "...",
    "storyConstraints": "...",
    "storySolution": "...",
    "storyProudDetail": "...",
    "storyNotes": "...",
    "updatedAt": "...",
    "photos": [
      { "id": "...", "url": "...", "type": "photo|video", "stage": "...", "shot": "...", "note": "..." }
    ],
    "updates": [
      {
        "id": "...",
        "date": "2024-01-15",
        "notes": "...",
        "updatedAt": "...",
        "media": [
          { "id": "...", "url": "...", "type": "photo|video", "stage": "...", "shot": "...", "note": "..." }
        ]
      }
    ]
  }
]
```

Media URLs under `/api/photos/file/` need the same `Authorization` header.

### Posts API

`/api/videos`, with the same `Authorization` header:

1. `POST ?step=presign` returns `{ uploadUrl, pathname }`
2. `PUT` the MP4 to `uploadUrl` with `Content-Type: video/mp4`
3. `POST` with `{ pathname, title, caption, projectIds, updateIds, script, poster }` creates the post. `script` is `[{ at, say }]` and `poster` is a base64 JPEG. To follow a reel that did well, add `example` (`{ link, by, stats: [{ value, label }], why: [], pathname, poster }`), `soFar` and `film: []`. `backup: []` is what she says to the camera if the clip cannot be filmed. `shots: [{ title, steps: [], poster }]` is one phone position each, `check: []` is what she looks at before leaving, and what she films arrives in `clips`. Leave `pathname` out of `example` while there is no video of hers yet: the post's own `pathname` is then the example, and it is never offered to save and post. `onHold` moves a post out of "Your turn"
4. When `talk` appears on the post, Jennifer has recorded herself. Download it from `talk.url`
5. `PUT ?id=...` with `{ finalPathname }` adds the final edit. The same call with `pathname` replaces the first video, and without either it only updates the details

`GET` lists the posts and `DELETE ?id=...` removes one. Posts open at `/admin/#post-<id>`.

---

## Technical Notes

- **Public site:** Static HTML/CSS/JS files in root - unchanged
- **Admin UI:** Static HTML + vanilla JS in `/admin`
- **API:** Vercel Serverless Functions in `/api`
- **Function limit:** Vercel Hobby allows 12 functions per deployment and `/api` now has 12. Add new actions to an existing file
- **Storage:** Vercel Blob for JSON data and photo uploads
