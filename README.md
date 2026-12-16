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
- **Media:** Photos and videos (up to 50MB via API, larger via direct upload)
- **Dictation:** Mic button on text fields for voice input (Web Speech API)
- **Videos:** Finished reels sent back to Jennifer, with a caption to copy and a save button. The file is removed 14 days after it is marked as posted; the title and caption stay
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

### Sending Finished Videos

All with the same `Authorization` header:

1. `POST /api/videos?step=presign` returns `{ uploadUrl, pathname }`
2. `PUT` the MP4 to `uploadUrl` with `Content-Type: video/mp4`
3. `POST /api/videos` with `{ pathname, title, caption, projectIds, updateIds }`

It then shows up at `/admin/#videos`. `GET /api/videos` lists what was sent, and `DELETE /api/videos?id=...` takes one back.

---

## Technical Notes

- **Public site:** Static HTML/CSS/JS files in root - unchanged
- **Admin UI:** Static HTML + vanilla JS in `/admin`
- **API:** Vercel Serverless Functions in `/api`
- **Function limit:** Vercel Hobby allows 12 functions per deployment and `/api` now has 12. Add new actions to an existing file
- **Storage:** Vercel Blob for JSON data and photo uploads
