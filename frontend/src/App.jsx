import { useState } from "react";
import Auth from "./Auth.jsx";

import {
  Bot,
  MessageCircle,
  FileText,
  Settings,
  Lightbulb,
  Upload,
  Send,
  Paperclip,
  FileJson,
  FileSpreadsheet,
  FileType,
  File,
  CheckCircle2,
  Sparkles,
  Menu,
  X,
  BookOpen,
  Zap,
  Database,
  MoreVertical,
} from "lucide-react";

import "./App.css";

const API_URL = "http://127.0.0.1:8000";

const ALLOWED_EXTENSIONS = [
  ".pdf",
  ".json",
  ".xlsx",
  ".xls",
  ".xlsm",
  ".docx",
  ".txt",
  ".md",
  ".csv",
];

const ACCEPT_ATTR = ALLOWED_EXTENSIONS.join(",");
const MAX_FILE_SIZE = 10 * 1024 * 1024;

async function apiRequest(path, options = {}) {
  let response;

  try {
    response = await fetch(`${API_URL}${path}`, options);
  } catch (error) {
    console.error("API connection error:", error);

    throw new Error(
      `Cannot connect to the backend at ${API_URL}. ` +
      "Check that FastAPI is running and that CORS allows your frontend origin."
    );
  }

  const text = await response.text();
  let data = {};

  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { detail: text };
    }
  }

  if (!response.ok) {
    const detail = data.detail || data.message || data.error;

    const message = Array.isArray(detail)
      ? detail.map((item) => item.msg || JSON.stringify(item)).join(", ")
      : typeof detail === "string"
        ? detail
        : `Request failed with status ${response.status}`;

    const error = new Error(message);
    error.status = response.status;
    throw error;
  }

  return data;
}

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function getTime() {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [files, setFiles] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notice, setNotice] = useState("");

  const addMessage = (message) =>
    setMessages((previous) => [
      ...previous,
      { ...message, time: getTime() },
    ]);

  const logout = () => {
    localStorage.removeItem("token");
    setToken(null);
    setMessages([]);
    setFiles([]);
    setNotice("");
  };

  const handleApiError = (error) => {
    console.error("Application API error:", error);

    const msg = (error.message || "").toLowerCase();

    if (
      error.status === 401 ||
      msg.includes("unauthorized") ||
      msg.includes("validate credentials") ||
      msg.includes("not authenticated")
    ) {
      logout();
      return "Your session has expired. Please log in again.";
    }

    return error.message || "An unexpected error occurred.";
  };

  const getFileIcon = (filename) => {
    const safeName =
      typeof filename === "string" && filename.trim()
        ? filename
        : "document.txt";

    const extension = safeName.split(".").pop()?.toLowerCase() || "";

    if (extension === "pdf") {
      return (
        <div className="file-icon pdf">
          <FileText size={19} />
        </div>
      );
    }

    if (["xlsx", "xls", "xlsm", "csv"].includes(extension)) {
      return (
        <div className="file-icon excel">
          <FileSpreadsheet size={19} />
        </div>
      );
    }

    if (extension === "json") {
      return (
        <div className="file-icon json">
          <FileJson size={19} />
        </div>
      );
    }

    if (["docx", "doc"].includes(extension)) {
      return (
        <div className="file-icon docx">
          <FileType size={19} />
        </div>
      );
    }

    return (
      <div className="file-icon text">
        <File size={19} />
      </div>
    );
  };

  // SEND QUESTION
  const sendQuestion = async () => {
    if (!question.trim() || loading) return;

    const currentQuestion = question.trim();

    addMessage({ role: "user", content: currentQuestion });

    setQuestion("");
    setLoading(true);
    setNotice("");

    try {
      const data = await apiRequest("/ask", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ question: currentQuestion }),
      });

      addMessage({
        role: "assistant",
        content: data.answer || "I could not generate an answer.",
        sources: Array.isArray(data.sources) ? data.sources : [],
      });
    } catch (error) {
      const message = handleApiError(error);

      addMessage({
        role: "assistant",
        content: `Unable to get an answer: ${message}`,
      });
    } finally {
      setLoading(false);
    }
  };

  // UPLOAD DOCUMENT (shared by button, drop area and drag and drop)
  const processFile = async (selectedFile) => {
    if (!selectedFile || uploading) return;

    const extension =
      "." + (selectedFile.name.split(".").pop() || "").toLowerCase();

    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      setNotice("Unsupported file type. Please select a supported document.");
      return;
    }

    if (selectedFile.size > MAX_FILE_SIZE) {
      setNotice("The file exceeds the 10 MB upload limit.");
      return;
    }

    setUploading(true);
    setNotice("");

    const formData = new FormData();
    formData.append("file", selectedFile);

    try {
      const data = await apiRequest("/upload", {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
        body: formData,
      });

      const filename = data.filename || selectedFile.name;
      const chunks = data.chunks_created ?? data.chunks ?? 0;

      setFiles((previous) => [...previous, { name: filename, chunks }]);

      addMessage({
        role: "assistant",
        content:
          `${filename} uploaded successfully. ` +
          `The server reports ${chunks} text chunks created.`,
      });
    } catch (error) {
      setNotice(`Upload failed: ${handleApiError(error)}`);
    } finally {
      setUploading(false);
    }
  };

  const handleFileInput = async (event) => {
    const input = event.target;
    const selectedFile = input.files?.[0];
    await processFile(selectedFile);
    input.value = "";
  };

  const handleDrop = (event) => {
    event.preventDefault();
    const droppedFile = event.dataTransfer?.files?.[0];
    processFile(droppedFile);
  };

  const handleDragOver = (event) => {
    event.preventDefault();
  };

  // LOGIN SCREEN
  if (!token) {
    return (
      <Auth
        onLogin={(accessToken) => {
          localStorage.setItem("token", accessToken);
          setToken(accessToken);
        }}
      />
    );
  }

  return (
    <div className="app-shell">
      {sidebarOpen && (
        <div
          className="mobile-overlay"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* SIDEBAR */}
      <aside className={`sidebar ${sidebarOpen ? "sidebar-open" : ""}`}>
        <button
          className="mobile-close"
          onClick={() => setSidebarOpen(false)}
          aria-label="Close sidebar"
        >
          <X size={22} />
        </button>

        <div className="brand">
          <div className="brand-logo">
            <div className="logo-glow" />
            <Bot size={39} />
          </div>

          <div className="brand-text">
            <h1>RAG Chatbot</h1>
            <p>Your Documents. My Intelligence.</p>
          </div>
        </div>

        <nav className="navigation">
          <button className="nav-item active">
            <MessageCircle size={21} />
            <span>Chat</span>
          </button>

          <button
            className="nav-item"
            onClick={() =>
              document
                .querySelector(".documents-section")
                ?.scrollIntoView({ behavior: "smooth" })
            }
          >
            <FileText size={21} />
            <span>Documents</span>
          </button>

          <button
            className="nav-item"
            onClick={() => setNotice("Settings are not configured yet.")}
          >
            <Settings size={21} />
            <span>Settings</span>
          </button>
        </nav>

        <div className="sidebar-divider" />

        <div className="quick-tips">
          <div className="quick-title">
            <Lightbulb size={19} />
            <span>Quick Tips</span>
          </div>

          <ul>
            <li>Upload your documents</li>
            <li>Ask questions about them</li>
            <li>Get source-based answers</li>
          </ul>
        </div>

        <div className="sidebar-robot">
          <div className="speech-bubble">
            Ask me
            <br />
            anything!
          </div>

          <div className="robot-body">
            <div className="robot-antenna" />
            <div className="robot-head">
              <div className="robot-eye left" />
              <div className="robot-eye right" />
              <div className="robot-mouth" />
            </div>
          </div>
        </div>
      </aside>

      {/* MAIN AREA */}
      <main className="main-area">
        <header className="top-header">
          <button
            className="mobile-menu"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open sidebar"
          >
            <Menu size={23} />
          </button>

          <div>
            <div className="greeting">
              {getGreeting()} <span>👋</span>
            </div>

            <h2>RAG Chatbot</h2>
            <p>Upload documents and ask intelligent questions.</p>
          </div>

          <div className="profile">
            <div className="profile-avatar">B</div>
            <span>Bharath</span>

            <button className="logout-button" onClick={logout}>
              Logout
            </button>
          </div>
        </header>

        {notice && (
          <div className="app-notice" role="status">
            <span>{notice}</span>
            <button
              onClick={() => setNotice("")}
              aria-label="Dismiss notification"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <div className="content-grid">
          {/* CHAT SECTION */}
          <section className="chat-section">
            <div className="upload-card">
              <div className="upload-info">
                <div className="upload-icon">
                  <Upload size={25} />
                </div>

                <div>
                  <h3>Upload Documents</h3>
                  <p>PDF, JSON, Excel, DOCX, TXT, MD, CSV</p>

                  <div className="file-types">
                    <span className="type pdf">PDF</span>
                    <span className="type json">JSON</span>
                    <span className="type excel">Excel</span>
                    <span className="type docx">DOCX</span>
                    <span className="type txt">TXT</span>
                    <span className="type md">MD</span>
                    <span className="type csv">CSV</span>
                  </div>
                </div>
              </div>

              <label
                className="drop-area"
                onDrop={handleDrop}
                onDragOver={handleDragOver}
              >
                <Upload size={31} />

                <strong>
                  {uploading ? "Processing..." : "Drag & drop files here"}
                </strong>

                <span>or click to browse</span>

                <input
                  type="file"
                  hidden
                  accept={ACCEPT_ATTR}
                  onChange={handleFileInput}
                  disabled={uploading}
                />
              </label>
            </div>

            {/* CHAT MESSAGES */}
            <div className="chat-messages">
              {messages.length === 0 && (
                <div className="welcome-screen">
                  <div className="welcome-icon">
                    <Sparkles size={29} />
                  </div>

                  <h2>Ask your documents anything</h2>

                  <p>
                    Upload a document and ask me anything about its
                    contents.
                  </p>

                  <div className="suggestion-row">
                    <button
                      onClick={() =>
                        setQuestion("What is this document about?")
                      }
                    >
                      What is this document about?
                    </button>

                    <button
                      onClick={() => setQuestion("Summarize the document")}
                    >
                      Summarize the document
                    </button>
                  </div>
                </div>
              )}

              {messages.map((message, index) => (
                <div
                  key={index}
                  className={`message-row ${message.role}`}
                >
                  {message.role === "assistant" && (
                    <div className="message-avatar">
                      <Bot size={20} />
                    </div>
                  )}

                  <div className="message-wrapper">
                    <div className={`message-bubble ${message.role}`}>
                      <div className="message-name">
                        {message.role === "user" ? "You" : "RAG AI"}
                      </div>

                      <p>{message.content}</p>

                      {Array.isArray(message.sources) &&
                        message.sources.length > 0 && (
                          <div className="sources-box">
                            <div className="sources-heading">
                              <BookOpen size={17} />
                              <span>Sources</span>
                            </div>

                            {message.sources.map((source, sourceIndex) => {
                              const metadata = source?.metadata || {};
                              const sourceName =
                                metadata.source || "document.txt";

                              return (
                                <div
                                  className="source-card"
                                  key={sourceIndex}
                                >
                                  <div className="source-file-icon">
                                    {getFileIcon(sourceName)}
                                  </div>

                                  <div className="source-details">
                                    <strong>{sourceName}</strong>
                                    <span>
                                      Chunk {metadata.chunk_id ?? "N/A"}
                                    </span>
                                  </div>

                                  <CheckCircle2
                                    size={17}
                                    className="source-check"
                                  />
                                </div>
                              );
                            })}
                          </div>
                        )}
                    </div>

                    <div className="message-time">
                      {message.time}
                      {message.role === "user" && <span>✓✓</span>}
                    </div>
                  </div>
                </div>
              ))}

              {loading && (
                <div className="message-row assistant">
                  <div className="message-avatar">
                    <Bot size={20} />
                  </div>

                  <div>
                    <div className="thinking-bubble">
                      <span />
                      <span />
                      <span />
                    </div>

                    <div className="message-time">
                      RAG AI is thinking...
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* CHAT INPUT */}
            <div className="input-wrapper">
              <button
                className="attachment-button"
                type="button"
                onClick={() =>
                  document.getElementById("document-upload")?.click()
                }
                title="Upload a document"
                disabled={uploading}
              >
                <Paperclip size={21} />
              </button>

              <input
                type="text"
                value={question}
                placeholder="Ask a question about your documents..."
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    sendQuestion();
                  }
                }}
                disabled={loading}
              />

              <button
                className="send-button"
                onClick={sendQuestion}
                disabled={loading || !question.trim()}
              >
                <Send size={19} />
                <span>Send</span>
              </button>
            </div>

            {/* Hidden upload input */}
            <input
              id="document-upload"
              type="file"
              hidden
              accept={ACCEPT_ATTR}
              onChange={handleFileInput}
              disabled={uploading}
            />
          </section>

          {/* DOCUMENT SIDEBAR */}
          <aside className="documents-section">
            <div className="documents-header">
              <h3>Uploaded Documents</h3>
              <div className="document-count">{files.length}</div>
            </div>

            <div className="document-list">
              {files.length === 0 ? (
                <div className="no-documents">
                  <Database size={31} />
                  <p>No documents uploaded yet.</p>
                  <span>Upload a document to get started.</span>
                </div>
              ) : (
                files.map((file, index) => (
                  <div className="document-item" key={index}>
                    {getFileIcon(file?.name)}

                    <div className="document-info">
                      <strong>{file?.name || "document.txt"}</strong>
                      <span>{file?.chunks ?? 0} chunks</span>
                    </div>

                    <div className="document-status">
                      <CheckCircle2 size={16} />
                      <MoreVertical size={17} />
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="rag-card">
              <div className="rag-card-icon">
                <Zap size={20} />
              </div>

              <div>
                <h4>RAG Powered</h4>
                <p>
                  Documents can be processed, chunked and stored in a
                  vector database for context-aware answers.
                </p>
              </div>
            </div>

            <div className="document-wave">
              <div className="wave-text">
                Better Answers
                <br />
                From Your Documents
              </div>

              <div className="wave wave-one" />
              <div className="wave wave-two" />
            </div>
          </aside>
        </div>
      </main>
    </div>
  );
}

export default App;