# Pravaah Prep

AI-powered JEE & NEET study companion combining an interactive quiz chatbot, multimodal doubt solver, timed mock test simulator, personalized study planner, weak-topic diagnostics, spaced-repetition flashcards, syllabus tracking, formula sheets, private study groups, and a privacy-aware peer leaderboard.

---

## Key Features

### Core Workspace & Analytics
- **Analytics Dashboard**: Tracks daily study hours (7- and 14-day stacked bars vs. your daily goal), cumulative and 4-question rolling quiz accuracy curves, subject mastery tables, and automated study optimization recommendations.
- **Exam Countdown & Consistency Heatmap**: Editable target exam date countdown (`D−XX days`) and an 84-day (12-week) study streak heatmap showing current and longest streaks.
- **Reports & Exports**: One-click CSV export of study logs and topic accuracy diagnostics, plus print-friendly PDF saving (`Save PDF`).
- **Personalized Study Planner**: Create, edit, prioritize, and complete daily study blocks, log session hours directly, or generate a structured 7-day study plan tailored to your weak topics and daily target.
- **Study Log & Focus Timer**: Record study hours manually or with a built-in focus stopwatch synced to your dashboard and streak calendar.

### Practice & Mastery
- **AI Doubt Solver**: Parse complex textbook questions (text, uploaded PNG/JPG/WEBP photo up to 4 MB, or voice dictation) into structured step-by-step conceptual breakdowns adapted to `Foundation`, `Intermediate`, or `Advanced` proficiency—complete with common exam traps, key takeaways, and 1-click planner/quiz actions.
- **Quiz Chatbot**: Switch between adaptive MCQ quiz drills (tracked for accuracy and solve time) and a conversational Tutor Q&A chat with optional voice dictation.
- **Timed Mock Tests (+4 / −1 Marking)**: Exam simulator with a live countdown timer, clickable question palette (answered, marked for review, skipped), official negative-marking scoring, full solution review, and automatic syncing to analytics and the Mistake Notebook.
- **Weak Topics Diagnostics**: Automatically surfaces chapters below 60% accuracy alongside average solve time, with 1-click drill and revision scheduling shortcuts.
- **Mistake Notebook & Flashcards**: Collects missed questions from quizzes and mock tests automatically. Convert any mistake into a flashcard or add custom cards scheduled with spaced-repetition intervals (1, 3, 7, and 14 days).
- **Syllabus & Weightage Tracker**: Track JEE and NEET chapters by High, Medium, and Low weightage with weighted readiness percentages, PYQ focus notes, and persistent mastery status (`Not started`, `In progress`, `Mastered`).
- **Formula & Rapid-Revision Sheets**: Browse curated Physics, Chemistry, Mathematics, and Biology formula sheets, bookmark favorites, and generate chapter-specific sheets on demand.

### Community & Privacy
- **Private Study Groups**: Create or join private rooms with 6-character invite codes, compare weekly goal progress and quiz accuracy with group members, and share doubts or shortcuts on the group board.
- **Peer Leaderboard**: Opt-in leaderboard comparing daily hours, weekly hours, quiz accuracy, and overall preparation progress, with granular privacy controls (`hidden`, `anonymous`, `pseudonym`, or `public`).

---

## Tech Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS v4, Recharts, Lucide React
- **Backend**: Node.js, Express, Zod validation
- **AI Services**: `@google/genai` (server-side proxy endpoints; no API keys exposed to the browser)
- **Auth & Database**: Firebase Authentication (Google Sign-In) & Cloud Firestore with owner-isolated security rules
- **Voice Input**: Browser Web Speech API (`SpeechRecognition` / `webkitSpeechRecognition`, supported on Chromium-based browsers)

---

## Getting Started

### Prerequisites
- Node.js 20+ (or compatible runtime)
- A Firebase project with **Google Sign-In** and **Cloud Firestore** enabled
- A Gemini API key for server-side AI features

### Installation

1. Clone the repository and install dependencies:
   ```bash
   npm install
   ```

2. Configure environment variables by copying `.env.example` to `.env`:
   ```bash
   cp .env.example .env
   ```
   Fill in your server-side credentials:
   ```env
   GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
   APP_URL="http://localhost:3000"
   ```

3. Ensure your Firebase client config is present at `/firebase-applet-config.json` and deploy the rules in `/firestore.rules` to your Firestore database.

4. Start the development server (Express + Vite middleware on port 3000):
   ```bash
   npm run dev
   ```

5. Build and run for production:
   ```bash
   npm run build
   npm start
   ```

---

## Available Scripts

| Command | Description |
| :--- | :--- |
| `npm run dev` | Starts the Express + Vite development server via `tsx server.ts` |
| `npm run build` | Builds the client bundle into `dist/` |
| `npm start` | Runs the production Express server (`node server.ts`) |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`) |
| `npm run clean` | Removes build artifacts (`dist`, `server.js`) |

---

## Server API Endpoints

All AI calls are proxied through Express so API keys stay server-side:

| Method & Path | Purpose |
| :--- | :--- |
| `GET /api/health` | Basic server health check |
| `POST /api/quiz/generate` | Generates a JEE/NEET MCQ tailored to subject, topic, and difficulty |
| `POST /api/quiz/chat` | Conversational JEE/NEET Tutor Q&A endpoint |
| `POST /api/planner/generate` | Creates a structured 7-day study plan based on track, daily target, and weak topics |
| `POST /api/doubt/solve` | Parses text and optional textbook images into proficiency-adapted step-by-step solutions |
| `POST /api/mock/generate` | Generates timed mock test papers (5–15 questions) for JEE/NEET |
| `POST /api/formulas/generate` | Generates concise chapter formula and rapid-revision sheets |

---

## Project Structure

```text
├── server.ts                       # Express server & server-side AI proxy routes
├── firebase-blueprint.json         # Firestore entity schemas & collection paths
├── firestore.rules                 # Hardened Firestore security rules
├── security_spec.md                # Security design and validation notes
├── index.html                      # App HTML entry point & fonts
└── src/
    ├── App.tsx                     # App shell, navigation, auth gate, and workspace sync
    ├── index.css                   # Tailwind v4 theme tokens & print styles
    ├── components/
    │   ├── AnalyticsDashboard.tsx  # Charts, countdown, 84-day heatmap, CSV/PDF exports
    │   ├── AuthScreen.tsx          # Google Sign-In screen
    │   ├── DoubtSolverView.tsx     # Multimodal + voice AI doubt solver
    │   ├── ErrorBoundary.tsx       # React error boundary for graceful recovery
    │   ├── FormulaLibraryView.tsx  # Curated & AI-generated formula sheets
    │   ├── MistakeNotebookView.tsx # Auto-collected mistakes & spaced-repetition flashcards
    │   ├── MockTestsView.tsx       # Timed +4/−1 exam simulator & history
    │   ├── PeerLeaderboardView.tsx # Opt-in leaderboard & privacy controls
    │   ├── QuizChatbot.tsx         # MCQ drill & voice-enabled tutor chat
    │   ├── StudyGroupsView.tsx     # Invite-code rooms & shared board
    │   ├── StudyLogView.tsx        # Manual logs & focus stopwatch
    │   ├── StudyPlanner.tsx        # Study block CRUD & AI 7-day plan builder
    │   ├── SyllabusTrackerView.tsx # Weightage catalog & readiness metrics
    │   └── WeakTopicsView.tsx      # Weak-chapter diagnostics & drill actions
    └── lib/
        ├── analytics.ts            # Time series, streak heatmap, insights, CSV export
        ├── curriculum.ts           # Subjects, topics, date utilities & validation bounds
        ├── firebase.ts             # Firebase app initialization & error wrapper
        ├── firestoreService.ts     # Core profile, tasks, logs, quizzes & leaderboard CRUD
        ├── formulaLibrary.ts       # Weightage catalog & curated formula sheets
        ├── types.ts                # Shared TypeScript interfaces
        ├── useVoiceInput.ts        # Web Speech API dictation hook
        └── workspaceExtensions.ts  # Mocks, flashcards, syllabus, bookmarks & study groups
```

---

## Security & Privacy Notes

- **API Key Protection**: `GEMINI_API_KEY` is only read server-side inside `server.ts` and is never bundled into client code.
- **Firestore Rules**: Private user records (`/users/{uid}/...`) are isolated to the authenticated owner. The peer leaderboard (`/leaderboard/{uid}`) exposes only opt-in, PII-free display labels and aggregated metrics. Study group rooms (`/studyGroups/{groupId}`) restrict member lists and notes to group members.
- **Review Before Public Launch**: Always review and customize `firestore.rules` and `firebase-blueprint.json` for your production requirements before sharing broadly.

---

## License

Apache-2.0 (see source file headers).
