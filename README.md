# AquaSentinel 💧

AquaSentinel is a real-time, AI-powered water leak and illegal-usage detection operations dashboard built for municipal and rural water distribution networks. 

It implements a 12-node hierarchical distribution topology, simulates diurnal consumption patterns (with morning/evening peaks and overnight lows), performs rolling z-score baseline telemetry diagnostics, localizes physical pipe leaks using parent-child flow conservation mismatches, and allows interactive on-demand leak simulations.

---

## Repository Structure

- `/server`: FastAPI backend (Python 3.10+). Contains in-memory state engine, rolling diagnostic math, and HTTP REST controllers.
- `/client`: React frontend scaffolded with Vite, styled with Tailwind CSS v4, utilizing Lucide React icons, and plotting telemetry trends via Recharts.

---

## 🚀 Pushing to GitHub

To push the codebase to your GitHub repository ([krishnnavarun/AquaSentinel](https://github.com/krishnnavarun/AquaSentinel.git)):

1. Open a terminal (PowerShell, Command Prompt, or Git Bash) in this root directory (`c:\Users\krish\OneDrive\Documents\AquaSentinel`).
2. Run the helper batch script directly:
   ```cmd
   push_to_github.bat
   ```
   *This script checks if Git is initialized, configures the remote origin, stages all server and client files, commits them, and pushes to your repository.*

Alternatively, you can run the Git commands manually:
```bash
git init
git remote add origin https://github.com/krishnnavarun/AquaSentinel.git
git branch -M main
git add .
git commit -m "Initial commit: AquaSentinel water network AI SCADA dashboard"
git push -u origin main
```

---

## Local Development Setup

### ⚡ Easy Start (Recommended)
You can launch both the backend server and frontend client simultaneously with a single command:
1. Double-click the `start_locally.bat` script in the root directory, or run it in your terminal:
   ```cmd
   start_locally.bat
   ```
*This script will launch two separate terminal windows: one installing backend requirements and running Uvicorn on port 8000, and another installing frontend node modules and launching Vite on port 5173.*

---

### 🛠️ Manual Step-by-Step Start

### 1. Starting the Backend Server
Prerequisites: Python 3.10+ and pip.

1. Navigate to the server directory:
   ```bash
   cd server
   ```
2. Install the required dependencies:
   ```bash
   pip install -r requirements.txt
   ```
3. Run the development server with Uvicorn:
   ```bash
   python -m uvicorn main:app --reload --port 8000
   ```
4. Verify the backend is up and running by opening:
   - Health Check: [http://localhost:8000/health](http://localhost:8000/health) (should return `{"status":"ok"}`)
   - Topology schema: [http://localhost:8000/network](http://localhost:8000/network)
   - Current readings: [http://localhost:8000/readings](http://localhost:8000/readings)

---

### 2. Starting the Frontend Client
Prerequisites: Node.js (v18+) and npm.

1. Navigate to the client directory:
   ```bash
   cd client
   ```
2. Install the web application dependencies:
   ```bash
   npm install
   ```
3. Launch the Vite development server:
   ```bash
   npm run dev
   ```
4. Open the dashboard in your browser at:
   - [http://localhost:5173](http://localhost:5173)

---

## Production Deployment Checklist

### Step 1: Deploying the Backend on Render
1. Create a new account or log in to [Render](https://render.com).
2. Click **New +** and select **Web Service**.
3. Connect your GitHub repository containing the AquaSentinel project.
4. Configure the Web Service settings:
   - **Root Directory**: `server`
   - **Environment**: `Python`
   - **Build Command**: `pip install -r requirements.txt`
   - **Start Command**: `uvicorn main:app --host 0.0.0.0 --port $PORT`
5. Click **Create Web Service** to trigger the build.
6. Once deployed, note down the live API endpoint (e.g. `https://aquasentinel-api.onrender.com`).

---

### Step 2: Deploying the Frontend on Vercel
1. Log in to [Vercel](https://vercel.com).
2. Click **Add New** and choose **Project**.
3. Import your GitHub repository.
4. Configure the project settings:
   - **Framework Preset**: `Vite`
   - **Root Directory**: `client`
   - **Build & Development Settings**: Keep defaults
5. Under **Environment Variables**, add:
   - **Key**: `VITE_API_URL`
   - **Value**: `https://aquasentinel-api.onrender.com` (paste your live Render backend URL here, with no trailing slash)
6. Click **Deploy**. Vercel will build and serve your React client. Note the live URL (e.g. `https://aquasentinel.vercel.app`).

---

### Step 3: Updating CORS on Render (Backend)
To allow the live frontend client to communicate with the Render API, we need to update the CORS origins:
1. Go to your Render Dashboard, open your Web Service, and select the **Environment** settings.
2. Add a new Environment Variable:
   - **Key**: `CLIENT_ORIGIN`
   - **Value**: `https://aquasentinel.vercel.app` (your actual Vercel client URL)
3. Save changes. Render will automatically redeploy the backend.
4. Your live site is now fully integrated and secure!

---

## Diagnostic Rules Engine (AI Logic)

AquaSentinel runs diagnostic filters on the telemetry stream to identify and isolate network faults:

1. **Baseline Normalization**: The server maintains a sliding history window (last 50 intervals) of normal baseline deviations for every node. By computing standard deviation against healthy baselines rather than raw values, the system avoids misclassifying routine morning and evening peak water usages.
2. **Leak Detection (`Leak Suspected`)**: Flagged when a node registers a flow z-score $> 3.0$ (excess flow) paired with a pressure z-score $< -2.5$ (pressure drop).
3. **Leak Localization**: If a leaf node shows a leak, the server compares the parent's flow against the sum of its children's flows. A mismatch of $> 4.0$ L/min indicates that water is escaping along the connecting pipeline. The server flags the specific pipe link, and the client dashboard highlights this pipe with a red pulse.
4. **Illegal Usage (`Illegal Usage Suspected`)**: Flagged if flow is significantly elevated (z-score $> 2.5$) during overnight hours ($1\text{ AM} - 4\text{ AM}$), indicating unauthorized direct tapping.
5. **Sensor Fault**: Flagged if flow fluctuations are extreme (z-score $> 5.0$) but pressure is completely unaffected, indicating sensor breakdown.
