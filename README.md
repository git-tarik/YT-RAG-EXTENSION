# YouTube RAG-Bot Extension

<div align="center">

Ask questions about a YouTube video using its transcript as the only source. If the retrieved passages don’t support an answer, the extension tells you the transcript is insufficient.

### 🛠️ Tech Stack

![Python](https://img.shields.io/badge/Python-3.9+-blue?style=for-the-badge&logo=python&logoColor=white)
![Flask](https://img.shields.io/badge/Flask-2.0+-green?style=for-the-badge&logo=flask&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-yellow?style=for-the-badge&logo=javascript&logoColor=black)
![Chrome Extension](https://img.shields.io/badge/Chrome%20Extension-Manifest%20V3-blue?style=for-the-badge&logo=googlechrome&logoColor=white)
![LangChain](https://img.shields.io/badge/LangChain-AI%20Orchestration-orange?style=for-the-badge)
![Google AI](https://img.shields.io/badge/Google%20Gemini-AI%20Model-blue?style=for-the-badge&logo=google&logoColor=white)
![FAISS](https://img.shields.io/badge/FAISS-Vector%20Search-red?style=for-the-badge)

</div>

---

## 📋 Table of Contents

- [Project Overview](#project-overview)
- [Features](#features)
- [Project Structure](#project-structure)
- [Prerequisites](#prerequisites)
- [Setup Instructions](#setup-instructions)
- [Configuration](#configuration)
- [Troubleshooting](#troubleshooting)
- [Usage](#usage)

---

## 🎯 Project Overview

**YouTube RAG-Bot** loads captions for the selected video and searches them for each question. The general-knowledge fallback has been removed. Questions about details shown on screen also need support in the transcript.

The project consists of two main components:
- **Backend**: A Flask REST API that handles transcript extraction, embedding, and RAG chain processing
- **Frontend**: A Chrome extension UI for user interaction with settings management

---

## ✨ Features

| Icon | Feature | Description |
|------|---------|-------------|
| 🎬 | **YouTube Transcript Extraction** | Automatically fetches transcripts from YouTube videos using youtube-transcript-api |
| 🤖 | **Transcript-only Q&A** | Gemini supplies supporting quotes for each answer. The backend checks that those quotes occur in the retrieved passages. |
| 📚 | **RAG Pipeline** | Implements Retrieval-Augmented Generation using LangChain and FAISS vector search |
| 🌍 | **Multi-language Support** | Supports 6 different languages for transcripts (EN, HI, ES, FR, DE, JA) |
| 💾 | **In-memory Caching** | Efficiently caches embeddings and chains for improved performance |
| 🔐 | **API key settings** | One Gemini key covers transcript indexing, question embeddings, and answer generation |
| 🎨 | **Clean UI** | Intuitive chat interface with language selector and message history |
| ⚡ | **CORS Support** | Cross-origin requests enabled for seamless extension-backend communication |

---

## 📁 Project Structure

```
YT-RAG-EXTENSION/
│
├── backend/                          # Flask REST API Server
│   ├── app.py                        # Main Flask application with RAG pipeline
│   ├── requirements.txt              # Python dependencies
│   └── __pycache__/                  # Python cache (auto-generated)
│
├── frontend/                         # Chrome Extension Files
│   ├── manifest.json                 # Extension configuration and permissions
│   ├── popup.html                    # Main chat interface UI
│   ├── popup.js                      # Popup interaction logic
│   ├── options.html                  # API key settings page
│   ├── options.js                    # Settings management
│   └── style.css                     # Styling for UI
│
└── README.md                         # This file

```

### 🔙 Backend (`backend/`)

| File | Purpose | Tech Stack |
|------|---------|-----------|
| `app.py` | Core Flask application implementing RAG pipeline, video transcript fetching, and API endpoints | ![Python](https://img.shields.io/badge/Python-3.9+-blue?style=flat-square) ![Flask](https://img.shields.io/badge/Flask-green?style=flat-square) |
| `requirements.txt` | Python package dependencies | ![Pip](https://img.shields.io/badge/Pip-Packages-blue?style=flat-square) |

**🔌 Key Endpoints:**
- `POST /load_video`: Accepts YouTube URL, extracts transcript, creates embeddings
- `POST /chat` takes a `question` and a loaded `video_id` and returns an `answer` string.

The popup adds `"stream": true` to the same request. Flask then sends newline-delimited JSON (`application/x-ndjson`). A `start` event opens the stream. Once the backend verifies Gemini’s supporting quotes, each `delta` carries new answer text in its `text` field. The popup buffers incoming text and reveals one character every 32 milliseconds. A `done` event marks the end of the stream, and the input becomes available when the last character appears. If the stream fails or disconnects early, the popup discards the partial reply and shows an error.

#### How transcript-only answers work

For each question, the backend searches the loaded video's transcript for up to four passages with a cosine similarity of at least 0.30. If none qualify, it returns the message below immediately. When passages qualify, Gemini receives them with the question and must supply supporting quotes for its answer. The backend returns the same message if Gemini reports insufficient evidence or its quotes are missing or cannot be found in the retrieved passages.

```json
{"answer": "The provided transcript does not contain enough information to answer this question."}
```

The popup displays this message as a normal chat reply (HTTP 200). If the video has not been loaded, `/chat` returns HTTP 404.

### 🎨 Frontend (`frontend/`)

| File | Purpose | Tech Stack |
|------|---------|-----------|
| `manifest.json` | Chrome extension manifest with permissions and entry points | ![JSON](https://img.shields.io/badge/Manifest%20V3-blue?style=flat-square) |
| `popup.html` | Chat interface with language selector and message history | ![HTML](https://img.shields.io/badge/HTML5-orange?style=flat-square&logo=html5) |
| `popup.js` | Handles extension popup interactions and API communication | ![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-yellow?style=flat-square&logo=javascript) |
| `options.html` | Settings page for storing API keys | ![HTML](https://img.shields.io/badge/HTML5-orange?style=flat-square&logo=html5) |
| `options.js` | Manages API key storage and retrieval | ![JavaScript](https://img.shields.io/badge/JavaScript-ES6+-yellow?style=flat-square&logo=javascript) |
| `style.css` | Styling for popup and options pages | ![CSS](https://img.shields.io/badge/CSS3-blue?style=flat-square&logo=css3) |

---

## 📦 Prerequisites

Before you begin, ensure you have the following installed:

| Requirement | Version | Download |
|-------------|---------|----------|
| 🐍 **Python** | 3.9+ | [Download](https://www.python.org/downloads/) |
| 📦 **pip** | Latest | Comes with Python |
| 🌐 **Google Chrome** | Latest | [Download](https://www.google.com/chrome/) |
| 🔧 **Git** | Latest | [Download](https://git-scm.com/) (Optional) |

### Gemini API key

Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey). The backend uses `gemini-embedding-001` for both transcript passages and questions. Google offers standard embedding requests on its free tier, subject to your project’s quota. [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing#gemini-embedding)

---

## 🚀 Setup Instructions

### Step 1: Clone the Repository

```bash
git clone https://github.com/git-tarik/YT-RAG-EXTENSION.git
cd YT-RAG-EXTENSION
```

Or download the ZIP file and extract it.

### Step 2: Set Up the Backend

#### 2.1 Navigate to backend directory
```bash
cd backend
```

#### 2.2 Create a virtual environment (recommended)

**On Windows (PowerShell):**
```powershell
python -m venv venv
.\venv\Scripts\Activate.ps1
```

**On Windows (Command Prompt):**
```cmd
python -m venv venv
venv\Scripts\activate.bat
```

**On macOS/Linux:**
```bash
python3 -m venv venv
source venv/bin/activate
```

#### 2.3 Install Python dependencies
```bash
pip install -r requirements.txt
```

**🔧 Dependencies:**

| Package | Purpose | Badge |
|---------|---------|-------|
| **Flask** | Web framework for REST API | ![Flask](https://img.shields.io/badge/Flask-2.0+-green?style=flat-square&logo=flask) |
| **Flask-Cors** | Cross-origin resource sharing | ![CORS](https://img.shields.io/badge/CORS-Enabled-blue?style=flat-square) |
| **python-dotenv** | Environment variable management | ![Env](https://img.shields.io/badge/.env-Config-blue?style=flat-square) |
| **langchain** | LLM orchestration framework | ![LangChain](https://img.shields.io/badge/LangChain-AI%20Framework-orange?style=flat-square) |
| **langchain-community** | Community integrations for LangChain | ![Community](https://img.shields.io/badge/Community-Integrations-orange?style=flat-square) |
| **langchain-google-genai** | Google Generative AI integration | ![Google](https://img.shields.io/badge/Google%20Gemini-AI-blue?style=flat-square&logo=google) |
| **faiss-cpu** | Vector similarity search | ![FAISS](https://img.shields.io/badge/FAISS-Vector%20DB-red?style=flat-square) |
| **youtube-transcript-api** | YouTube transcript extraction | ![YouTube](https://img.shields.io/badge/YouTube-Transcripts-red?style=flat-square&logo=youtube) |

#### 2.4 Configure the key and run the Flask server

Set the key in `backend/.env`, then start Flask from the backend directory.

```dotenv
GOOGLE_API_KEY=your_gemini_api_key
```

```bash
python app.py
```

You should see:
```
 * Running on http://127.0.0.1:5000
```

✅ **Backend is ready!** Keep this terminal open.

### Step 3: Load the Extension in Chrome

#### 3.1 Open Chrome Extensions Page
1. Open Google Chrome
2. Go to: `chrome://extensions/`
3. Enable **Developer mode** (toggle in top-right corner)

#### 3.2 Load the Extension
1. Click **"Load unpacked"**
2. Navigate to your project folder: `YT-RAG-EXTENSION/frontend/`
3. Click **"Select Folder"**

✅ **Extension is loaded!** You should see "YouTube RAG-Bot" in your extensions.

Open a captioned video, open the popup, and select **Start Chat**. After upgrading an existing installation, reload the unpacked extension and select **Start Chat** again to index the video with Gemini.

---

## ⚙️ Configuration

### Choosing which Gemini key to use

By default the popup sends only the video or question data. Flask reads `GOOGLE_API_KEY` (or `GEMINI_API_KEY`) from its environment or `backend/.env`. Restart Flask after editing the file.

An existing Google key saved in **Extension options** takes precedence. To use the backend key, clear the field, click **Save**, and reopen the popup. API clients can also override the backend key by sending `Authorization: Google <key>` on both requests.

### Supported Languages for Transcripts

The extension supports transcripts in:
- English
- Hindi
- Spanish
- French
- German
- Japanese

---

## 🐛 Troubleshooting

### Error: OpenMP Runtime Initialization Error

**Error Message:**
```
OMP: Error #15: Initializing libomp140.x86_64.dll, but found libiomp5md.dll already initialized.
OMP: Hint This means that multiple copies of the OpenMP runtime have been linked into the program...
```

**Solution:**

This error occurs when multiple OpenMP libraries are loaded simultaneously. Set the environment variable to bypass the check:

**On Windows (PowerShell):**
```powershell
$env:KMP_DUPLICATE_LIB_OK='TRUE'
python app.py
```

**On Windows (Command Prompt):**
```cmd
set KMP_DUPLICATE_LIB_OK=TRUE
python app.py
```

**On macOS/Linux:**
```bash
export KMP_DUPLICATE_LIB_OK=TRUE
python app.py
```

**Permanent Solution (Add to .env):**

Add to your `backend/.env` file:
```env
KMP_DUPLICATE_LIB_OK=TRUE
```

Then modify your startup script to load this automatically.

### Issue: "Cannot GET /load_video"

**Solution:** 
- Ensure Flask server is running (`python app.py`)
- Check that the extension is connecting to `http://127.0.0.1:5000`
- Verify CORS is enabled (it should be by default)

### Issue: Extension Cannot Find Backend

**Solution:**
- Ensure backend Flask server is running
- Check browser console for errors (Right-click → Inspect → Console)
- Verify the backend URL in extension matches your Flask server URL

### Issue: API Key Not Working

**Solution:**
- Check which Gemini key is active in **Extension options** or `backend/.env`.
- For a quota error (HTTP 429 from Google), check the project's [Gemini API rate limits](https://ai.google.dev/gemini-api/docs/rate-limits).

### Issue: Transcript Not Found

**Solution:**
- Ensure the YouTube video has captions available
- Check if the video is available in your region
- Try with a different language selection

---

## 💡 Usage

### Basic Workflow

1. **Visit a YouTube video** in Chrome
2. **Click the YT-CHAT-AI extension icon**
3. **Select desired language** for transcript extraction
4. **Click "Start Chat"**
5. **Ask a question** about what the speakers said.

### Example replies

Suppose the transcript says “The meeting was held in Montreal” and gives no date.

| Question | Example reply |
|----------|---------------|
| Where was the meeting held? | Montreal. |
| When was the meeting held? | The provided transcript does not contain enough information to answer this question. |

---

## 📝 Notes

- The extension requires an active backend server to function
- Transcripts are processed only when "Start Chat" is clicked
- All API requests are routed through the backend for security
- The RAG chain caches embeddings for performance optimization

---

## 🤝 Contributing

Contributions are welcome! Please feel free to submit pull requests or open issues.

---

## 📄 License

This project is open source and available under the MIT License.

---

## 📧 Support

For issues, questions, or suggestions, please open an issue on the GitHub repository.

---

**Happy chatting with your YouTube videos! 🚀**
