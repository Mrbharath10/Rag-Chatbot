import { useCallback, useEffect, useRef, useState } from "react";
import Auth from "./Auth.jsx";
import AdminPanel from "./AdminPanel.jsx";
import DocuMindLogo from "./DocuMindLogo.jsx";
import { apiRequest, formatBytes, LANGUAGE_OPTIONS } from "./api.js";

import {
  Bot,
  MessageCircle,
  FileText,
  Settings,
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
  Trash2,
  Plus,
  Globe2,
  Shield,
  MessageSquare,
} from "lucide-react";

import "./App.css";

const ALLOWED_EXTENSIONS = [
  ".pdf",
  ".json",
  ".xlsx",
  ".xlsm",
  ".docx",
  ".txt",
  ".md",
  ".csv",
];

const ACCEPT_ATTR = ALLOWED_EXTENSIONS.join(",");
const MAX_FILE_SIZE = 10 * 1024 * 1024;

function getGreeting() {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function getTime(isoString) {
  const date = isoString ? new Date(isoString) : new Date();
  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function getSuggestionsForLanguage(lang) {
  if (lang === "tanglish") {
    return [
      "Indha document-oda summary enna?",
      "Idhula irukura mukkiyamana points ellam sollu",
      "Indha file-la dates, numbers or key details enna iruku?",
    ];
  }
  if (lang === "ta") {
    return [
      "இந்த ஆவணத்தின் சுருக்கம் என்ன?",
      "முக்கியமான தகவல்களை பட்டியலிடுங்கள்",
    ];
  }
  if (lang === "hi") {
    return [
      "इस दस्तावेज़ का सारांश क्या है?",
      "मुख्य बिंदु बताएं",
    ];
  }
  return [
    "What is this document about?",
    "Summarize the key points",
    "Indha document-oda summary Tanglish-la sollu",
  ];
}

function App() {
  const [token, setToken] = useState(() => localStorage.getItem("token"));
  const [currentUser, setCurrentUser] = useState(null);
  const [activeTab, setActiveTab] = useState("chat"); // "chat" | "admin"
  const [settingsOpen, setSettingsOpen] = useState(false);

  const [question, setQuestion] = useState("");
  const [messages, setMessages] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeConversationId, setActiveConversationId] = useState(null);

  const [language, setLanguage] = useState(
    () => localStorage.getItem("rag_language") || "auto"
  );
  const [topK, setTopK] = useState(
    () => Number(localStorage.getItem("rag_top_k") || "5")
  );
  const [health, setHealth] = useState(null);

  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [files, setFiles] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notice, setNotice] = useState("");

  const messagesEndRef = useRef(null);

  useEffect(() => {
    localStorage.setItem("rag_language", language);
  }, [language]);

  useEffect(() => {
    localStorage.setItem("rag_top_k", String(topK));
  }, [topK]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const addMessage = (message) =>
    setMessages((previous) => [
      ...previous,
      { ...message, time: message.time || getTime() },
    ]);

  const logout = useCallback(() => {
    localStorage.removeItem("token");
    setToken(null);
    setCurrentUser(null);
    setMessages([]);
    setConversations([]);
    setActiveConversationId(null);
    setFiles([]);
    setActiveTab("chat");
    setNotice("");
  }, []);

  const handleApiError = useCallback(
    (error) => {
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
    },
    [logout]
  );

  useEffect(() => {
    if (!token) return;
    let cancelled = false;
    Promise.all([
      apiRequest("/auth/me", {
        headers: { Authorization: `Bearer ${token}` },
      }),
      apiRequest("/documents", {
        headers: { Authorization: `Bearer ${token}` },
      }),
      apiRequest("/conversations", {
        headers: { Authorization: `Bearer ${token}` },
      }),
      apiRequest("/health").catch(() => null),
    ])
      .then(([me, docs, convs, healthRes]) => {
        if (cancelled) return;
        setCurrentUser(me);
        setFiles(Array.isArray(docs) ? docs : []);
        setConversations(Array.isArray(convs) ? convs : []);
        if (healthRes) setHealth(healthRes);
      })
      .catch((err) => {
        if (cancelled) return;
        const msg = handleApiError(err);
        if (msg) setNotice(msg);
      });
    return () => {
      cancelled = true;
    };
  }, [token, handleApiError]);

  const openConversation = async (convId) => {
    try {
      const msgs = await apiRequest(`/conversations/${convId}/messages`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      setActiveConversationId(convId);
      setActiveTab("chat");
      setSidebarOpen(false);
      setMessages(
        (msgs || []).map((m) => ({
          role: m.sender,
          content: m.content,
          sources: m.sources || [],
          language: m.language,
          time: getTime(m.created_at),
        }))
      );
    } catch (err) {
      setNotice(handleApiError(err));
    }
  };

  const startNewChat = () => {
    setActiveConversationId(null);
    setMessages([]);
    setActiveTab("chat");
    setSidebarOpen(false);
  };

  const deleteConversation = async (event, convId) => {
    event.stopPropagation();
    try {
      await apiRequest(`/conversations/${convId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      setConversations((prev) => prev.filter((c) => c.id !== convId));
      if (activeConversationId === convId) {
        setActiveConversationId(null);
        setMessages([]);
      }
    } catch (err) {
      setNotice(handleApiError(err));
    }
  };

  const deleteDocument = async (docId, filename) => {
    try {
      await apiRequest(`/documents/${docId}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${token}` },
      });
      setFiles((prev) => prev.filter((f) => f.id !== docId));
      setNotice(`Removed "${filename}" from database and vector store.`);
    } catch (err) {
      setNotice(handleApiError(err));
    }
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

  const sendQuestion = async () => {
    if (!question.trim() || loading) return;

    const currentQuestion = question.trim();
    addMessage({ role: "user", content: currentQuestion, language });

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
        body: JSON.stringify({
          question: currentQuestion,
          conversation_id: activeConversationId,
          language,
          top_k: topK,
        }),
      });

      if (data.conversation_id) {
        setActiveConversationId(data.conversation_id);
        setConversations((prev) => {
          const exists = prev.some((c) => c.id === data.conversation_id);
          const updatedItem = {
            id: data.conversation_id,
            title: data.conversation_title || currentQuestion.slice(0, 70),
            language: data.language || language,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          };
          if (exists) {
            return [
              updatedItem,
              ...prev.filter((c) => c.id !== data.conversation_id),
            ];
          }
          return [updatedItem, ...prev];
        });
      }

      addMessage({
        role: "assistant",
        content: data.answer || "I could not generate an answer.",
        sources: Array.isArray(data.sources) ? data.sources : [],
        language: data.language || language,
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

  const processFile = async (selectedFile) => {
    if (!selectedFile || uploading) return;

    const extension =
      "." + (selectedFile.name.split(".").pop() || "").toLowerCase();

    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      setNotice(
        "Unsupported file type. Upload PDF, DOCX, TXT, MD, JSON, CSV, or XLSX."
      );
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

      const docEntry = {
        id: data.document_id,
        filename: data.filename || selectedFile.name,
        chunk_count: data.chunks_created ?? 0,
        size_bytes: data.size_bytes ?? selectedFile.size,
        mime_type: data.mime_type || selectedFile.type,
        status: data.status || "ready",
        created_at: data.created_at || new Date().toISOString(),
      };

      setFiles((previous) => [docEntry, ...previous]);
      setNotice(
        `Uploaded "${docEntry.filename}" (${docEntry.chunk_count} chunks indexed).`
      );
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

  const displayName =
    currentUser?.full_name?.trim() ||
    currentUser?.email?.split("@")[0] ||
    "User";
  const avatarLetter = displayName.charAt(0).toUpperCase();
  const isAdmin = currentUser?.role === "admin";
  const selectedLangObj =
    LANGUAGE_OPTIONS.find((l) => l.code === language) || LANGUAGE_OPTIONS[0];
  const suggestions = getSuggestionsForLanguage(language);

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
            <DocuMindLogo size={36} />
          </div>

          <div className="brand-text">
            <h1>DocuMind AI</h1>
          </div>
        </div>

        <nav className="navigation">
          <button
            className={`nav-item ${activeTab === "chat" ? "active" : ""}`}
            onClick={() => {
              setActiveTab("chat");
              setSidebarOpen(false);
            }}
          >
            <MessageCircle size={20} />
            <span>Chat Workspace</span>
          </button>

          <button
            className="nav-item"
            onClick={() => {
              setActiveTab("chat");
              setSidebarOpen(false);
              setTimeout(() => {
                document
                  .querySelector(".documents-section")
                  ?.scrollIntoView({ behavior: "smooth" });
              }, 50);
            }}
          >
            <FileText size={20} />
            <span>My Documents ({files.length})</span>
          </button>

          {isAdmin && (
            <button
              className={`nav-item ${activeTab === "admin" ? "active" : ""}`}
              onClick={() => {
                setActiveTab("admin");
                setSidebarOpen(false);
              }}
            >
              <Shield size={20} />
              <span>Admin &amp; DB Viewer</span>
            </button>
          )}

          <button
            className="nav-item"
            onClick={() => {
              setSettingsOpen(true);
              setSidebarOpen(false);
            }}
          >
            <Settings size={20} />
            <span>Settings</span>
          </button>
        </nav>

        <div className="sidebar-divider" />

        {/* PERSISTENT CONVERSATIONS */}
        <div className="sidebar-chats">
          <div className="sidebar-chats-head">
            <span>Chat History</span>
            <button
              className="new-chat-btn"
              onClick={startNewChat}
              title="Start new conversation"
            >
              <Plus size={14} /> New
            </button>
          </div>

          <div className="chat-history-list">
            {conversations.length === 0 ? (
              <p className="chat-history-empty">No saved chats yet.</p>
            ) : (
              conversations.map((conv) => (
                <div
                  key={conv.id}
                  className={`chat-history-item ${
                    activeConversationId === conv.id && activeTab === "chat"
                      ? "active"
                      : ""
                  }`}
                  onClick={() => openConversation(conv.id)}
                >
                  <MessageSquare size={14} />
                  <span>{conv.title || `Chat #${conv.id}`}</span>
                  <button
                    className="chat-del-btn"
                    onClick={(e) => deleteConversation(e, conv.id)}
                    title="Delete chat"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              ))
            )}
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

            <h2>
              {activeTab === "admin"
                ? "Admin & Database Console"
                : "DocuMind AI"}
            </h2>
            <p>
              {activeTab === "admin"
                ? "Inspect users, documents, conversations, and live database tables."
                : "Upload documents and chat in English, Tanglish, Tamil, Hindi & more."}
            </p>
          </div>

          <div className="profile">
            {isAdmin && <span className="admin-top-badge">ADMIN</span>}
            <div className="profile-avatar">{avatarLetter}</div>
            <div className="profile-meta">
              <span>{displayName}</span>
              <small>{currentUser?.email || ""}</small>
            </div>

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

        {activeTab === "admin" && isAdmin ? (
          <AdminPanel
            token={token}
            currentUser={currentUser}
            onAuthError={handleApiError}
            onNotice={setNotice}
          />
        ) : (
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
                    <p>PDF, JSON, Excel, DOCX, TXT, MD, CSV (max 10 MB)</p>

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
                  <Upload size={28} />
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

              {/* MULTILINGUAL + TANGLISH TOOLBAR */}
              <div className="language-bar">
                <div className="language-bar-label">
                  <Globe2 size={16} />
                  <span>Response Language:</span>
                </div>

                <div className="language-pills">
                  {["auto", "tanglish", "en", "ta", "hi"].map((code) => {
                    const opt = LANGUAGE_OPTIONS.find((l) => l.code === code);
                    return (
                      <button
                        key={code}
                        type="button"
                        className={`lang-pill ${language === code ? "active" : ""}`}
                        onClick={() => setLanguage(code)}
                      >
                        {opt?.label}
                      </button>
                    );
                  })}

                  <select
                    className="lang-select"
                    aria-label="More languages"
                    value={language}
                    onChange={(e) => setLanguage(e.target.value)}
                  >
                    {LANGUAGE_OPTIONS.map((opt) => (
                      <option key={opt.code} value={opt.code}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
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
                      Chat naturally in <strong>English</strong>,{" "}
                      <strong>Tanglish</strong> (e.g.{" "}
                      <em>&ldquo;Indha file-la enna iruku?&rdquo;</em>),{" "}
                      <strong>தமிழ்</strong>, <strong>हिन्दी</strong>, and more.
                    </p>

                    <div className="suggestion-row">
                      {suggestions.map((text, idx) => (
                        <button key={idx} onClick={() => setQuestion(text)}>
                          {text}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((message, index) => (
                  <div key={index} className={`message-row ${message.role}`}>
                    {message.role === "assistant" && (
                      <div className="message-avatar">
                        <Bot size={20} />
                      </div>
                    )}

                    <div className="message-wrapper">
                      <div className={`message-bubble ${message.role}`}>
                        <div className="message-name">
                          <span>
                            {message.role === "user" ? displayName : "DocuMind AI"}
                          </span>
                          {message.language && (
                            <span className="msg-lang-tag">
                              {message.language.toUpperCase()}
                            </span>
                          )}
                        </div>

                        <p>{message.content}</p>

                        {Array.isArray(message.sources) &&
                          message.sources.length > 0 && (
                            <div className="sources-box">
                              <div className="sources-heading">
                                <BookOpen size={16} />
                                <span>Sources ({message.sources.length})</span>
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
                                        Chunk #{metadata.chunk_id ?? "N/A"}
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
                        DocuMind AI is thinking...
                      </div>
                    </div>
                  </div>
                )}

                <div ref={messagesEndRef} />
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
                  <Paperclip size={20} />
                </button>

                <input
                  type="text"
                  value={question}
                  placeholder={selectedLangObj.hint}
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
                  <Send size={18} />
                  <span>Send</span>
                </button>
              </div>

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
                  files.map((file) => (
                    <div className="document-item" key={file.id || file.filename}>
                      {getFileIcon(file?.filename)}

                      <div className="document-info">
                        <strong>{file?.filename || "document.txt"}</strong>
                        <span>
                          {file?.chunk_count ?? 0} chunks •{" "}
                          {formatBytes(file?.size_bytes)} • {file?.status || "ready"}
                        </span>
                      </div>

                      <div className="document-status">
                        <CheckCircle2 size={16} />
                        {file?.id && (
                          <button
                            className="doc-delete-btn"
                            title="Delete document"
                            onClick={() =>
                              deleteDocument(file.id, file.filename)
                            }
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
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
                  <h4>PostgreSQL + ChromaDB Active</h4>
                  <p>
                    Your documents, vector embeddings, and multilingual chat
                    history are saved persistently.
                  </p>
                </div>
              </div>
            </aside>
          </div>
        )}
      </main>

      {/* SETTINGS MODAL */}
      {settingsOpen && (
        <div
          className="modal-backdrop"
          onClick={() => setSettingsOpen(false)}
        >
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h4>Workspace Settings</h4>
                <p>Configure language, retrieval depth, and view system status.</p>
              </div>
              <button
                className="close-btn"
                onClick={() => setSettingsOpen(false)}
              >
                <X size={18} />
              </button>
            </div>

            <div className="modal-body settings-body">
              <div className="setting-row">
                <label>Default Chat Language</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                >
                  {LANGUAGE_OPTIONS.map((opt) => (
                    <option key={opt.code} value={opt.code}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="setting-row">
                <label>Retrieved Context Chunks (Top-K): {topK}</label>
                <input
                  type="range"
                  min={2}
                  max={10}
                  value={topK}
                  onChange={(e) => setTopK(Number(e.target.value))}
                />
              </div>

              <div className="setting-status-box">
                <h5>Account &amp; Database Status</h5>
                <p>
                  <strong>User:</strong> {displayName} ({currentUser?.email})
                </p>
                <p>
                  <strong>Role:</strong> {currentUser?.role}
                </p>
                <p>
                  <strong>PostgreSQL:</strong>{" "}
                  {health?.postgresql || "connected"}
                </p>
                <p>
                  <strong>ChromaDB Vectors:</strong>{" "}
                  {health?.chromadb_chunks ?? "—"} chunks
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;