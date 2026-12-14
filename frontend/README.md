# RAG Chatbot – Intelligent Document-Based Question Answering System

An AI-powered Retrieval-Augmented Generation (RAG) chatbot that allows users to upload documents and interact with their content through natural language conversations.

The application retrieves relevant information from uploaded documents and generates context-aware responses using Large Language Models (LLMs), making document analysis and information retrieval faster and easier.

## Key Features

- **Document Upload:** Upload documents and use their content as a knowledge source.
- **Intelligent Question Answering:** Ask questions and receive relevant answers based on uploaded documents.
- **Retrieval-Augmented Generation (RAG):** Combines semantic search and LLM-based response generation.
- **Context-Aware Responses:** Generates answers using relevant information retrieved from documents.
- **Vector Database:** Stores document embeddings for efficient similarity-based retrieval.
- **AI Integration:** Uses Google's Gemini API for intelligent response generation.
- **Interactive User Interface:** Simple and user-friendly React-based interface.
- **REST API:** FastAPI backend for handling document processing and chatbot requests.

## Technology Stack

| Category | Technologies |
|---|---|
| Frontend | React, Vite, JavaScript |
| Backend | Python, FastAPI |
| AI / LLM | Google Gemini API |
| Embeddings | Google Embedding Models |
| Vector Database | ChromaDB |
| API Communication | REST API |
| Development Tools | VS Code, Git, GitHub |

## How It Works

1. Users upload documents through the web interface.
2. The backend extracts and processes the document content.
3. The content is divided into smaller text chunks.
4. Embeddings are generated and stored in the vector database.
5. Users submit questions through the chatbot.
6. The system retrieves relevant document information using semantic similarity search.
7. Gemini generates a context-aware response using the retrieved information.
8. The answer is displayed in the chatbot interface.

## Project Structure

```text
RAG-Chatbot/
├── backend/
│   ├── main.py
│   ├── requirements.txt
│   └── ...
├── frontend/
│   ├── src/
│   ├── public/
│   └── ...
├── chroma_db/
├── README.md
└── .gitignore
```

*Note: The structure above is illustrative. Adjust it to match the actual project.*

## Installation and Setup

### 1. Clone the Repository

```bash
git clone https://github.com/Mrbharath10/Rag-Chatbot.git
cd Rag-Chatbot
```

### 2. Backend Setup

```bash
python -m venv .venv
```

Activate the virtual environment:

**Windows:**
```powershell
.venv\Scripts\activate
```

Install dependencies:

```bash
pip install -r backend/requirements.txt
```

Configure your Gemini API key in the environment configuration.

### 3. Start the Backend

```bash
python -m uvicorn backend.main:app --reload
```

### 4. Frontend Setup

Navigate to the frontend directory:

```bash
cd frontend
npm install
npm run dev
```

## Environment Configuration

Create a `.env` file and configure the required API credentials.

```env
GEMINI_API_KEY=your_api_key_here
```

Never commit API keys or sensitive credentials to GitHub.

## Future Enhancements

- Support for additional document formats.
- Multilingual document question answering.
- Conversation history and chat management.
- Improved document retrieval and ranking.
- User authentication and personalized document libraries.
- PostgreSQL integration with vector search.

## Author

**Bharath M**

B.Tech – Computer Science and Engineering (Data Science & AI)

GitHub: [Mrbharath10](https://github.com/Mrbharath10)

LinkedIn: [Bharath M](https://www.linkedin.com/in/bharathm17/)

---

**RAG Chatbot** – Making document understanding smarter through Retrieval-Augmented Generation and Generative AI.
