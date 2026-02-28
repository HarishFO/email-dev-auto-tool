# Figma QA Backend

Secure backend for the Figma QA Plugin. Holds API keys on the server so they're not exposed in the browser.

## Deploy to Railway

### 1. Create Railway Project

1. Go to [railway.app](https://railway.app)
2. Click "New Project" → "Deploy from GitHub repo"
3. Connect your GitHub and select this repo (or use "Empty Project" → "Add Service" → "GitHub Repo")

### 2. Add Environment Variables

In Railway dashboard → Your Service → Settings → Variables:

| Variable | Value | Where to get it |
|----------|-------|-----------------|
| `OPENROUTER_API_KEY` | `sk-or-v1-...` | [openrouter.ai/keys](https://openrouter.ai/keys) |
| `CLICKUP_API_TOKEN` | `pk_...` | [app.clickup.com/settings/apps](https://app.clickup.com/settings/apps) |
| `DEFAULT_MODEL` | `openai/gpt-4o-mini` | Optional - default model |

### 3. Deploy

Railway auto-deploys when you push to GitHub, or click "Deploy" manually.

### 4. Get Your URL

After deploy, go to Settings → Networking → Generate Domain

Your URL will be like: `https://figma-qa-backend-production.up.railway.app`

### 5. Update Figma Plugin

In the plugin's `ui.html`, update `BACKEND_URL`:

```javascript
var BACKEND_URL = 'https://your-railway-url.up.railway.app';
```

---

## Changing API Keys

To update keys later:
1. Go to Railway dashboard
2. Select your service
3. Go to Variables tab
4. Edit the key → Save
5. Railway auto-redeploys

---

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | Health check |
| `/api/models` | GET | List available models |
| `/api/analyze` | POST | Run QA analysis via OpenRouter |
| `/api/clickup/push` | POST | Push issues to ClickUp task |
| `/api/clickup/task/:id` | GET | Verify task exists |

---

## Local Development

```bash
# Install dependencies
npm install

# Copy env template
cp .env.example .env

# Edit .env with your keys
nano .env

# Run server
npm start
```

Server runs at `http://localhost:3000`
