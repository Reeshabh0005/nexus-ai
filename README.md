# NEXUS AI — VS Code starter

A small React + Express prototype for the five NEXUS engines and the integrated NEXUS WORLD report.

## Requirements
- Node.js 22 or newer
- VS Code
- A Gemini API key from Google AI Studio (optional for demo mode)

## Run it
1. Extract this folder and open it in VS Code.
2. Open the terminal in this folder.
3. Install packages:
   ```bash
   npm install
   ```
4. Create your local environment file:
   - Windows PowerShell: `Copy-Item .env.example .env`
   - macOS/Linux: `cp .env.example .env`
5. Open `.env` and paste your Gemini key after `GEMINI_API_KEY=`.
   Keep `.env` private. Never paste the key into React code or commit it to GitHub.
6. Start both the frontend and backend:
   ```bash
   npm run dev
   ```
7. Open the Vite URL printed in the terminal, normally http://localhost:5173.

## Prototype capabilities
- Nature Code: image upload + Gemini vision analysis.
- Material Time Machine: image upload + repair/reuse/recovery suggestions.
- Resource Twin: editable sample surplus and request listings with a transparent keyword-overlap demo.
- Thermal Earth: site form + passive-climate concept.
- Ecosystem Rebirth: site description + restoration concept and local plant verification warning.
- NEXUS World: combines the same scenario details and generated module outputs into one proposal.

## Important limitations
- Resource listings are local sample state in the browser; they are not persisted or connected to a city database.
- Resource matching is a simple keyword-overlap demonstration, not a verified supply-chain match.
- No live environmental sensors, weather feed, GIS, site survey, or engineering simulation is connected.
- AI-generated concepts need human review. Verify materials, building advice, and local native plants with appropriate local sources or professionals.
- Uploaded images are sent to your configured Gemini API through the local backend. Do not upload private or sensitive images.

## Build for production
```bash
npm run build
```
The generated static site is in `dist`. The Express API still needs to be hosted separately and the frontend API URL configured for your deployment.
