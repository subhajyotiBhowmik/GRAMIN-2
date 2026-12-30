# GRAMIN Live · MICAS
## AI-Driven Medical Intelligence and Community Assistance System

An academic prototype adapted from ONEVILLAGE. The review builds four of the ten proposed feature areas. The 40% figure uses equal feature counts. It does not measure development hours, clinical validation or a course grade.

## Run in VS Code

1. Extract the ZIP to a new folder. Keep your original ONEVILLAGE folder.
2. Install Node.js 22.18 or a newer LTS release (Node 24 recommended). Check with `node -v`. Install and open [Ollama](https://ollama.com/download) on the same computer. The first setup downloads about 2.5 GB of model weights. Keep several GB of memory free during inference.
3. In VS Code, choose **File → Open Folder → GRAMIN**. You should see package.json, app and updated_data.csv directly in that folder.
4. Open **Terminal → New Terminal** and run these lines in order. The first install needs internet access.

```sh
npm ci
npm run setup:ai
npm run dev
```

5. Open http://localhost:3000 in Chrome. Use the URL printed by Next if port 3000 is busy. Keep the terminal open. Stop it with Ctrl+C. For later sessions open Ollama and run `npm run dev`. The setup command checks for the installed model and warms it up.
6. For a review presentation, use the optimized build. Stop the development server first.

```sh
npm test
npm run build
npm run check
npm start
```

If interface detection fails on a restricted computer, use `npm start -- -H 127.0.0.1` and visit http://127.0.0.1:3000. No API key, SQL import or user account is required for the default version. Do not open the TSX files as web pages. The Next server provides chat and scheme APIs. This build runs Qwen3 4B Instruct 2507 locally. It does not use any cloud model or require a paid account. Never paste API keys into questions or project files.

## Live conversation

- Type a question into the existing home prompt. The response streams in as the model generates text. Use Stop to end generation and New chat to clear the visible conversation. Try a follow-up suggestion or enter your own. The assistant keeps up to four completed exchanges as context and displays up to sixteen. Chat history is held in memory only.
- Use the microphone dialog to review a transcript. To alternate speaking with the assistant, enable **Talk hands-free** or **लगातार बात करें**. In this mode completed phrases are automatically submitted. The microphone pauses while the assistant speaks complete sentences and resumes afterwards. Press the square or End voice to interrupt. This is turn-based speech. It cannot hear you while playing its own answer.
- The language selector controls voice input and output. Devanagari prompts switch to Hindi. Choose English to switch back. A browser may send voice data to its speech provider. Avoid personal data.
- **When the model is off** the app shows a setup or retry message. The reference guides, emergency page and scheme catalogue still work. There are no simulated model responses. New suggestions can take a few seconds. The first answer after the model is unloaded takes longer.
- With the app running, visit http://localhost:3000/api/chat to check model availability. Run `npm run test:live` in a second terminal for a real bilingual scheme conversation. For another port use `npm run test:live -- http://127.0.0.1:3001`. These checks exercise generation, not the truth of answers.
- The model reads selected reference passages. It can still make factual and translation errors. Expand **Source excerpt** and check official sources before relying on any benefit, amount, date or eligibility information. The source may be incomplete. No live web search or real-time govt registry is claimed.

## What to demonstrate

| Area | Action | Expected result |
|---|---|---|
| Health assistant | Type “मुझे बुखार है” or “mujhe bukhar hai” | Streamed answer with the guide warning, source and Listen control. Devanagari switches the interface to Hindi. Hinglish uses the selected language. |
| Voice | Choose हिन्दी, press the microphone, start speaking and say “मेरे सिर में दर्द है” | Review or edit the transcript, submit and tap सुनें. Try the same in English with “I have a headache”. |
| Emergency | Type “मुझे साँस लेने में दिक्कत है” | Emergency page with a dialer link and opt-in location controls. **Do not make a test call to emergency services.** |
| Government schemes | Search “आयुष्मान भारत” or “PM Kisan” | Ask about the scheme, then open Schemes and expand a record for original source details. Check its portal link before relying on it. |

Try a topic outside the six guides to show how the assistant handles uncertainty. Use the language menu to change the UI at any point. No synthetic users, profile counts, GPS positions, contacts or application outcomes are used. Prompts are input suggestions.

### Voice and location

- Use localhost or HTTPS. A plain HTTP address on a different phone or laptop may block microphone and location access. Allow the microphone only when ready. Browser recognition can require internet access and may send audio to the browser provider.
- The browser must support SpeechRecognition or webkitSpeechRecognition. Hindi uses hi-IN and English uses en-IN. Stop preserves available text for review. The editable recording window ends after 20 seconds. Hands-free capture has a 25 second timeout per turn. If unavailable, type or use the device keyboard’s dictation feature.
- Listen uses the device speech engine. Enable Hindi (India) in the device speech or text-to-speech settings and restart the browser if no Hindi voice is available. Voice availability, accent, accuracy and network support vary. No generated recordings stand in for live input.
- Location is requested only on the emergency screen after a click. Coordinates stay in memory and leave the interface only through user action. Accuracy is reported by the device. Copy or share a link with a trusted person. The app does not dispatch help, send automatic alerts or verify that a call connected.

## Data and storage

- The supplied `updated_data.csv` is unchanged. It has 3,400 records, including 541 Central and 2,859 State entries. There are 3,397 distinct slugs, so internal keys use row position. The CSV is a historical snapshot. Its contents, eligibility and individual myScheme links have not been independently reverified. Detailed records remain in the source language. Hindi search covers common terms and names, not arbitrary translation.
- `supabase/schema.sql` and `supabase/seed.sql` are preserved verbatim. **Do not execute either file to launch this milestone.** The seed file contains legacy sample rows. It is retained only for integrity and is never run or loaded. The legacy local sample service layer, mock identities, dashboards and commerce routes are excluded. Your original archive remains the full backup.
- For an existing, approved read-only Supabase connection, copy `.env.example` to `.env.local`, fill in the existing project URL and publishable or legacy anon key and select `GRAMIN_SCHEME_SOURCE=supabase`. Restart the app. Never use a service-role key. Only active public rows of `government_information` are queried, excluding the three supplied seed IDs. The original schema enables row-level security but does not define a public SELECT policy for this table. Without an existing read policy the result can be empty. Leave the CSV source selected in that case. No automatic writes, migrations, policy changes or data imports occur. Supabase records have no Central/State field, so this filter is specific to the CSV.
- The selected language alone is written to local storage. The chat route sends questions and recent messages to the Next server and its loopback Ollama instance. For private use, run the server on your own device. This local academic build does not include public hosting authentication or abuse controls. Browser history can contain guide names. Scheme queries go to the app server via GET and may be logged. Do not enter private medical details, names or identifiers. Use non-personal examples in class.

## How it works

| File | Responsibility |
|---|---|
| app/layout.tsx, app/icon.svg, app/globals.css | Metadata, locally bundled fonts, brand and responsive layout |
| app/page.tsx | Dashboard, bilingual navigation, input routing, health guide output and uncertainty handling |
| components/Conversation.tsx | Live conversation, model suggestions, streaming display, cancellation, speech playback and hands-free loop |
| app/api/chat/route.ts | Model status, input checks, source selection and streaming response |
| lib/localModel.ts | Local model prompts, reference retrieval, language and generation options |
| lib/stream.ts | Unicode-safe NDJSON decoding, chat history validation and types |
| scripts/setup.mjs | One-time model download and warm-up |
| tests/stream.test.mjs, scripts/live-test.mjs | Packet tests and a real local conversation check |
| components/Voice.tsx | Browser speech recognition, editable transcript, language-aware text to speech and timeout |
| components/Emergency.tsx | India 112 dialer link, permission states, GPS accuracy, copy and native sharing |
| components/Schemes.tsx | Debounced search, stale request cancellation, filters, pagination and details |
| lib/assistant.ts | Safety phrase priority, English/Hindi/Hinglish intent matching, word boundaries and character n-gram nearest-neighbour retrieval |
| lib/guides.ts | Six bilingual adult guides with warning signs, general care and source URLs |
| lib/axiom/csvDatasetEngine.ts | Optimized CSV parsing, cached normalized fields, Hindi term mapping, relevance ranking and optional Supabase read adapter |
| app/api/schemes/route.ts | Validated read-only search API returning six records per page |
| public/*.webp | Locally bundled, AI-generated decorative artwork |
| tests/gramin.test.mjs | Regression checks for intent matching, guide structure and the supplied dataset |
| next.config.mjs, package.json, package-lock.json, tsconfig.json | Legacy redirects, file tracing, pinned dependencies, scripts and TypeScript settings |

The local classifier compares overlapping character sequences of length 2–4. Rare features carry more weight through inverse document frequency. Exact phrase matches and safety rules override nearest-neighbour scores. The classifier selects sources, while Qwen generates conversational answers. A low score yields no reference and the assistant is instructed to ask for clarification. Known emergency phrases take priority over generation. Guide warnings are displayed verbatim and separately. The three homepage shortcuts are drawn from model suggestions, available guide headings and the current catalogue. Follow-ups are generated from the exchange. The corpus encodes language examples, not patient records. It does not learn diseases or predict diagnostic risk. There is no cloud LLM dependency. Neither the tests nor the scores establish medical accuracy.

## Scope and sources

General information for adults only. The assistant cannot detect every emergency, diagnose illness or prescribe medication. Seek professional medical care for personal questions. In India, call 112 for emergencies. Each guide links to NHS information for background. UK service numbers on those pages are country-specific. See the [Indian Ministry of Home Affairs ERSS page](https://www.mha.gov.in/emergency-response-support-system-erss/).

The six deferred areas are blood donor discovery, medicine reminders, community issue reporting, nearby healthcare search, offline essential information and community needs analysis. No fake progress indicators or placeholder service cards are shown for these.

## Verification

The production build, TypeScript check and 18 automated tests passed on Node 24. A local Ollama model was used for integration checks. Browser speech events were simulated at the API boundary. Real microphone transcription, audible speech quality, location accuracy, emergency call completion and live Supabase connectivity are unverified. Never place a test emergency call.
