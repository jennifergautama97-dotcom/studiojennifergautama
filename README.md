# Jennifer. G - Interior Design Portfolio

Portfolio site for Jennifer Gautama, interior designer based in Singapore.

**Live site:** [jellyarchi.vercel.app](https://jellyarchi.vercel.app/)

---

## Admin Area

The admin area at `/admin` allows Jennifer to manage projects, add stories behind each project, and upload photos. It also provides a private JSON feed for the social-content assistant to draft Instagram/TikTok scripts.

### Setup

#### 1. Environment Variables

Add these in your Vercel project settings (Settings → Environment Variables):

| Variable | Description |
|----------|-------------|
| `ADMIN_PASSWORD` | Password for admin login |
| `CONTENT_API_TOKEN` | Bearer token for content feed API |
| `BLOB_READ_WRITE_TOKEN` | Vercel Blob store token |

#### 2. Create a Vercel Blob Store

1. Go to your Vercel project dashboard → **Storage** tab
2. Click **Create Database** → **Blob**
3. Name it (e.g., "jelly-admin-storage")
4. Copy the `BLOB_READ_WRITE_TOKEN` from store settings
5. Add to environment variables

#### 3. Deploy

Push to main - site auto-deploys. Admin will be at `/admin`.

#### 4. First Use

1. Go to `/admin` and login with your `ADMIN_PASSWORD`
2. The 9 existing projects are automatically seeded on first data access
3. Edit projects to add stories and upload photos

### Content Feed API

```
GET /api/projects
Authorization: Bearer YOUR_CONTENT_API_TOKEN
```

Returns 401 without token, or projects with `okToShare: true` and their story fields + content photos.

Filter by date: `?since=2024-01-01T00:00:00.000Z`

---

## Technical Notes

- **Public site:** Static HTML/CSS/JS files in root - unchanged
- **Admin UI:** Static HTML + vanilla JS in `/admin`
- **API:** Vercel Serverless Functions in `/api`
- **Storage:** Vercel Blob for JSON data and photo uploads
