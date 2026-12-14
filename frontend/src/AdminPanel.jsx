import { useCallback, useEffect, useState } from "react";
import {
  Users,
  FileText,
  MessageSquare,
  Database,
  Activity,
  Shield,
  Search,
  RefreshCw,
  Trash2,
  Eye,
  X,
  CheckCircle2,
  Ban,
  UserCheck,
  Layers,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { apiRequest, formatBytes } from "./api";

export default function AdminPanel({ token, currentUser, onAuthError, onNotice }) {
  const [subTab, setSubTab] = useState("overview");
  const [loading, setLoading] = useState(false);
  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);

  // User detail inspection
  const [selectedUser, setSelectedUser] = useState(null);
  const [userSearch, setUserSearch] = useState("");
  const [docSearch, setDocSearch] = useState("");

  // Chunk & conversation modals
  const [chunkModal, setChunkModal] = useState(null);
  const [convModal, setConvModal] = useState(null);

  // Database viewer state
  const [tables, setTables] = useState([]);
  const [activeTable, setActiveTable] = useState("users");
  const [tableData, setTableData] = useState(null);
  const [tableSearch, setTableSearch] = useState("");
  const [tableOffset, setTableOffset] = useState(0);
  const TABLE_LIMIT = 25;

  const authHeaders = useCallback(
    () => ({ Authorization: `Bearer ${token}` }),
    [token]
  );

  const fetchOverviewData = useCallback(async () => {
    const [statsRes, usersRes, docsRes, auditRes, tablesRes] = await Promise.all([
      apiRequest("/admin/stats", { headers: authHeaders() }),
      apiRequest("/admin/users", { headers: authHeaders() }),
      apiRequest("/admin/documents", { headers: authHeaders() }),
      apiRequest("/admin/audit", { headers: authHeaders() }),
      apiRequest("/admin/database/tables", { headers: authHeaders() }),
    ]);
    return { statsRes, usersRes, docsRes, auditRes, tablesRes };
  }, [authHeaders]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const { statsRes, usersRes, docsRes, auditRes, tablesRes } =
        await fetchOverviewData();
      setStats(statsRes);
      setUsers(usersRes);
      setDocuments(docsRes);
      setAuditLogs(auditRes);
      setTables(tablesRes.tables || []);
    } catch (err) {
      onNotice(onAuthError(err));
    } finally {
      setLoading(false);
    }
  }, [fetchOverviewData, onAuthError, onNotice]);

  const loadTableRows = useCallback(
    async (tableName, offsetVal = 0, searchVal = "") => {
      try {
        const params = new URLSearchParams({
          limit: String(TABLE_LIMIT),
          offset: String(offsetVal),
        });
        if (searchVal.trim()) {
          params.set("search", searchVal.trim());
        }
        const data = await apiRequest(
          `/admin/database/table/${encodeURIComponent(tableName)}?${params.toString()}`,
          { headers: authHeaders() }
        );
        setTableData(data);
      } catch (err) {
        onNotice(onAuthError(err));
      }
    },
    [authHeaders, onAuthError, onNotice]
  );

  useEffect(() => {
    let cancelled = false;
    fetchOverviewData()
      .then(({ statsRes, usersRes, docsRes, auditRes, tablesRes }) => {
        if (cancelled) return;
        setStats(statsRes);
        setUsers(usersRes);
        setDocuments(docsRes);
        setAuditLogs(auditRes);
        setTables(tablesRes.tables || []);
      })
      .catch((err) => {
        if (!cancelled) onNotice(onAuthError(err));
      });
    return () => {
      cancelled = true;
    };
  }, [fetchOverviewData, onAuthError, onNotice]);

  useEffect(() => {
    if (subTab !== "database") return;
    let cancelled = false;
    const params = new URLSearchParams({
      limit: String(TABLE_LIMIT),
      offset: String(tableOffset),
    });
    if (tableSearch.trim()) {
      params.set("search", tableSearch.trim());
    }
    apiRequest(
      `/admin/database/table/${encodeURIComponent(activeTable)}?${params.toString()}`,
      { headers: authHeaders() }
    )
      .then((data) => {
        if (!cancelled) setTableData(data);
      })
      .catch((err) => {
        if (!cancelled) onNotice(onAuthError(err));
      });
    return () => {
      cancelled = true;
    };
  }, [subTab, activeTable, tableOffset, tableSearch, authHeaders, onAuthError, onNotice]);

  const inspectUser = async (userId) => {
    try {
      const detail = await apiRequest(`/admin/users/${userId}`, {
        headers: authHeaders(),
      });
      setSelectedUser(detail);
    } catch (err) {
      onNotice(onAuthError(err));
    }
  };

  const toggleUserActive = async (user) => {
    try {
      await apiRequest(`/admin/users/${user.id}`, {
        method: "PATCH",
        headers: {
          ...authHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ is_active: !user.is_active }),
      });
      onNotice(
        `${user.email} is now ${!user.is_active ? "active" : "deactivated"}.`
      );
      await loadOverview();
      if (selectedUser?.id === user.id) {
        await inspectUser(user.id);
      }
    } catch (err) {
      onNotice(onAuthError(err));
    }
  };

  const toggleUserRole = async (user) => {
    const nextRole = user.role === "admin" ? "user" : "admin";
    try {
      await apiRequest(`/admin/users/${user.id}`, {
        method: "PATCH",
        headers: {
          ...authHeaders(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ role: nextRole }),
      });
      onNotice(`${user.email} role changed to ${nextRole}.`);
      await loadOverview();
      if (selectedUser?.id === user.id) {
        await inspectUser(user.id);
      }
    } catch (err) {
      onNotice(onAuthError(err));
    }
  };

  const inspectDocumentChunks = async (docId) => {
    try {
      const data = await apiRequest(`/admin/documents/${docId}/chunks`, {
        headers: authHeaders(),
      });
      setChunkModal(data);
    } catch (err) {
      onNotice(onAuthError(err));
    }
  };

  const deleteDocument = async (doc) => {
    if (!window.confirm(`Delete "${doc.filename}" and its vector embeddings?`)) {
      return;
    }
    try {
      await apiRequest(`/admin/documents/${doc.id}`, {
        method: "DELETE",
        headers: authHeaders(),
      });
      onNotice(`Deleted document "${doc.filename}".`);
      await loadOverview();
      if (selectedUser?.id === doc.user_id) {
        await inspectUser(doc.user_id);
      }
    } catch (err) {
      onNotice(onAuthError(err));
    }
  };

  const inspectConversation = async (convId) => {
    try {
      const data = await apiRequest(`/admin/conversations/${convId}/messages`, {
        headers: authHeaders(),
      });
      setConvModal(data);
    } catch (err) {
      onNotice(onAuthError(err));
    }
  };

  const filteredUsers = users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      u.email.toLowerCase().includes(q) ||
      (u.full_name || "").toLowerCase().includes(q) ||
      u.role.toLowerCase().includes(q)
    );
  });

  const filteredDocs = documents.filter((d) => {
    const q = docSearch.trim().toLowerCase();
    if (!q) return true;
    return (
      d.filename.toLowerCase().includes(q) ||
      (d.owner_email || "").toLowerCase().includes(q) ||
      (d.owner_name || "").toLowerCase().includes(q)
    );
  });

  return (
    <div className="admin-console">
      <div className="admin-header-bar">
        <div>
          <h3>
            <Shield size={20} /> Admin Console & Database Explorer
          </h3>
          <p>
            View all users, uploaded documents, chat transcripts, vector chunks, and live PostgreSQL tables.
          </p>
        </div>

        <button
          className="admin-refresh-btn"
          onClick={() => {
            loadOverview();
            if (subTab === "database") {
              loadTableRows(activeTable, tableOffset, tableSearch);
            }
          }}
          disabled={loading}
        >
          <RefreshCw size={15} className={loading ? "spin" : ""} />
          <span>Refresh Data</span>
        </button>
      </div>

      <div className="admin-tabs">
        <button
          className={subTab === "overview" ? "active" : ""}
          onClick={() => setSubTab("overview")}
        >
          <Activity size={16} /> Overview
        </button>
        <button
          className={subTab === "users" ? "active" : ""}
          onClick={() => setSubTab("users")}
        >
          <Users size={16} /> Users ({users.length})
        </button>
        <button
          className={subTab === "documents" ? "active" : ""}
          onClick={() => setSubTab("documents")}
        >
          <FileText size={16} /> All Documents ({documents.length})
        </button>
        <button
          className={subTab === "database" ? "active" : ""}
          onClick={() => setSubTab("database")}
        >
          <Database size={16} /> Database Viewer
        </button>
        <button
          className={subTab === "audit" ? "active" : ""}
          onClick={() => setSubTab("audit")}
        >
          <Layers size={16} /> Audit Logs ({auditLogs.length})
        </button>
      </div>

      {/* OVERVIEW */}
      {subTab === "overview" && (
        <div className="admin-section">
          <div className="kpi-grid">
            <div className="kpi-card">
              <span>Total Users</span>
              <strong>{stats?.total_users ?? 0}</strong>
              <small>{stats?.active_users ?? 0} active</small>
            </div>
            <div className="kpi-card">
              <span>Uploaded Documents</span>
              <strong>{stats?.total_documents ?? 0}</strong>
              <small>PostgreSQL tracked</small>
            </div>
            <div className="kpi-card">
              <span>Vector Chunks</span>
              <strong>{stats?.total_vector_chunks ?? 0}</strong>
              <small>ChromaDB indexed</small>
            </div>
            <div className="kpi-card">
              <span>Conversations</span>
              <strong>{stats?.total_conversations ?? 0}</strong>
              <small>Multi-turn sessions</small>
            </div>
            <div className="kpi-card">
              <span>Messages</span>
              <strong>{stats?.total_messages ?? 0}</strong>
              <small>User & AI replies</small>
            </div>
          </div>

          <div className="admin-split">
            <div className="admin-panel-card">
              <div className="panel-card-head">
                <h4>Database Tables Summary</h4>
                <button onClick={() => setSubTab("database")}>Open DB Viewer</button>
              </div>
              <div className="table-summary-list">
                {tables.map((t) => (
                  <div
                    key={t.name}
                    className="table-summary-row"
                    onClick={() => {
                      setActiveTable(t.name);
                      setTableOffset(0);
                      setSubTab("database");
                    }}
                  >
                    <div>
                      <strong>{t.name}</strong>
                      <span className={`source-pill ${t.source}`}>{t.source}</span>
                    </div>
                    <span className="row-count-badge">{t.row_count} rows</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="admin-panel-card">
              <div className="panel-card-head">
                <h4>Recent Admin Audit Logs</h4>
                <button onClick={() => setSubTab("audit")}>View All</button>
              </div>
              {auditLogs.length === 0 ? (
                <p className="empty-hint">No audit actions recorded yet.</p>
              ) : (
                <div className="audit-mini-list">
                  {auditLogs.slice(0, 6).map((log) => (
                    <div key={log.id} className="audit-mini-item">
                      <div>
                        <strong>{log.action}</strong>
                        <span>{log.details || "—"}</span>
                      </div>
                      <small>{new Date(log.timestamp).toLocaleString()}</small>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* USERS */}
      {subTab === "users" && (
        <div className="admin-section">
          <div className="admin-toolbar">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search users by name, email, or role..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
            </div>
          </div>

          <div className={selectedUser ? "users-split" : ""}>
            <div className="admin-table-wrap">
              <table className="admin-table">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>User</th>
                    <th>Role</th>
                    <th>Status</th>
                    <th>Docs</th>
                    <th>Chats</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredUsers.map((u) => (
                    <tr
                      key={u.id}
                      className={selectedUser?.id === u.id ? "selected-row" : ""}
                    >
                      <td>#{u.id}</td>
                      <td>
                        <div className="user-cell">
                          <strong>{u.full_name || "No name"}</strong>
                          <span>{u.email}</span>
                        </div>
                      </td>
                      <td>
                        <span className={`role-badge ${u.role}`}>{u.role}</span>
                      </td>
                      <td>
                        <span
                          className={`status-badge ${
                            u.is_active ? "active" : "inactive"
                          }`}
                        >
                          {u.is_active ? "Active" : "Disabled"}
                        </span>
                      </td>
                      <td>{u.document_count}</td>
                      <td>{u.conversation_count}</td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="icon-action"
                            title="Inspect user documents & chats"
                            onClick={() => inspectUser(u.id)}
                          >
                            <Eye size={15} /> Inspect
                          </button>
                          {u.id !== currentUser?.id && (
                            <>
                              <button
                                className="icon-action"
                                title={u.is_active ? "Disable user" : "Enable user"}
                                onClick={() => toggleUserActive(u)}
                              >
                                {u.is_active ? <Ban size={15} /> : <UserCheck size={15} />}
                              </button>
                              <button
                                className="icon-action"
                                title="Toggle Admin/User role"
                                onClick={() => toggleUserRole(u)}
                              >
                                <Shield size={15} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {selectedUser && (
              <div className="user-detail-drawer">
                <div className="drawer-head">
                  <div>
                    <h4>{selectedUser.full_name || selectedUser.email}</h4>
                    <p>{selectedUser.email}</p>
                  </div>
                  <button
                    className="close-btn"
                    onClick={() => setSelectedUser(null)}
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="drawer-meta">
                  <span className={`role-badge ${selectedUser.role}`}>
                    {selectedUser.role}
                  </span>
                  <span
                    className={`status-badge ${
                      selectedUser.is_active ? "active" : "inactive"
                    }`}
                  >
                    {selectedUser.is_active ? "Active" : "Disabled"}
                  </span>
                  <small>
                    Joined {new Date(selectedUser.created_at).toLocaleDateString()}
                  </small>
                </div>

                <h5>Uploaded Documents ({selectedUser.documents.length})</h5>
                {selectedUser.documents.length === 0 ? (
                  <p className="empty-hint">No documents uploaded by this user.</p>
                ) : (
                  <div className="drawer-list">
                    {selectedUser.documents.map((doc) => (
                      <div key={doc.id} className="drawer-item">
                        <div>
                          <strong>{doc.filename}</strong>
                          <span>
                            {formatBytes(doc.size_bytes)} • {doc.chunk_count} chunks •{" "}
                            {doc.status}
                          </span>
                        </div>
                        <div className="row-actions">
                          <button
                            className="icon-action"
                            onClick={() => inspectDocumentChunks(doc.id)}
                          >
                            <Eye size={14} /> Chunks
                          </button>
                          <button
                            className="icon-action danger"
                            onClick={() => deleteDocument(doc)}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                <h5>Conversations ({selectedUser.conversations.length})</h5>
                {selectedUser.conversations.length === 0 ? (
                  <p className="empty-hint">No conversations yet.</p>
                ) : (
                  <div className="drawer-list">
                    {selectedUser.conversations.map((conv) => (
                      <div key={conv.id} className="drawer-item">
                        <div>
                          <strong>{conv.title || `Conversation #${conv.id}`}</strong>
                          <span>
                            {conv.message_count} messages • lang: {conv.language}
                          </span>
                        </div>
                        <button
                          className="icon-action"
                          onClick={() => inspectConversation(conv.id)}
                        >
                          <MessageSquare size={14} /> Read
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ALL DOCUMENTS */}
      {subTab === "documents" && (
        <div className="admin-section">
          <div className="admin-toolbar">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                placeholder="Search documents by filename or owner email..."
                value={docSearch}
                onChange={(e) => setDocSearch(e.target.value)}
              />
            </div>
          </div>

          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Filename</th>
                  <th>Owner</th>
                  <th>Size</th>
                  <th>Chunks</th>
                  <th>Status</th>
                  <th>Uploaded</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredDocs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="empty-cell">
                      No matching documents found.
                    </td>
                  </tr>
                ) : (
                  filteredDocs.map((doc) => (
                    <tr key={doc.id}>
                      <td>#{doc.id}</td>
                      <td>
                        <strong>{doc.filename}</strong>
                      </td>
                      <td>
                        <div className="user-cell">
                          <strong>{doc.owner_name || "User"}</strong>
                          <span>{doc.owner_email || `User #${doc.user_id}`}</span>
                        </div>
                      </td>
                      <td>{formatBytes(doc.size_bytes)}</td>
                      <td>{doc.chunk_count}</td>
                      <td>
                        <span className={`status-badge ${doc.status === "ready" ? "active" : "inactive"}`}>
                          {doc.status}
                        </span>
                      </td>
                      <td>{new Date(doc.created_at).toLocaleString()}</td>
                      <td>
                        <div className="row-actions">
                          <button
                            className="icon-action"
                            onClick={() => inspectDocumentChunks(doc.id)}
                          >
                            <Eye size={15} /> View Content
                          </button>
                          <button
                            className="icon-action danger"
                            onClick={() => deleteDocument(doc)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* DATABASE VIEWER */}
      {subTab === "database" && (
        <div className="admin-section">
          <div className="db-table-pills">
            {tables.map((t) => (
              <button
                key={t.name}
                className={`db-pill ${activeTable === t.name ? "active" : ""}`}
                onClick={() => {
                  setActiveTable(t.name);
                  setTableOffset(0);
                }}
              >
                <span>{t.name}</span>
                <small>{t.row_count}</small>
              </button>
            ))}
          </div>

          <div className="admin-toolbar">
            <div className="search-box">
              <Search size={16} />
              <input
                type="text"
                placeholder={`Filter rows in ${activeTable}...`}
                value={tableSearch}
                onChange={(e) => {
                  setTableSearch(e.target.value);
                  setTableOffset(0);
                }}
              />
            </div>

            {tableData && (
              <div className="db-pagination">
                <span>
                  Showing {tableData.total === 0 ? 0 : tableOffset + 1}–
                  {Math.min(tableOffset + TABLE_LIMIT, tableData.total)} of{" "}
                  {tableData.total}
                </span>
                <button
                  disabled={tableOffset === 0}
                  onClick={() => setTableOffset((o) => Math.max(0, o - TABLE_LIMIT))}
                >
                  <ChevronLeft size={16} />
                </button>
                <button
                  disabled={tableOffset + TABLE_LIMIT >= tableData.total}
                  onClick={() => setTableOffset((o) => o + TABLE_LIMIT)}
                >
                  <ChevronRight size={16} />
                </button>
              </div>
            )}
          </div>

          <div className="admin-table-wrap db-grid-wrap">
            {tableData && tableData.columns ? (
              <table className="admin-table db-raw-table">
                <thead>
                  <tr>
                    {tableData.columns.map((col) => (
                      <th key={col}>{col}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {tableData.rows.length === 0 ? (
                    <tr>
                      <td colSpan={tableData.columns.length} className="empty-cell">
                        No rows in {activeTable}.
                      </td>
                    </tr>
                  ) : (
                    tableData.rows.map((row, idx) => (
                      <tr key={idx}>
                        {tableData.columns.map((col) => {
                          const val = row[col];
                          const str =
                            val === null || val === undefined
                              ? "NULL"
                              : typeof val === "object"
                                ? JSON.stringify(val)
                                : String(val);
                          return (
                            <td key={col} title={str}>
                              <div className="cell-truncate">{str}</div>
                            </td>
                          );
                        })}
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            ) : (
              <p className="empty-hint">Loading table rows...</p>
            )}
          </div>
        </div>
      )}

      {/* AUDIT LOGS */}
      {subTab === "audit" && (
        <div className="admin-section">
          <div className="admin-table-wrap">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Timestamp</th>
                  <th>Admin</th>
                  <th>Action</th>
                  <th>Target User</th>
                  <th>Target Doc</th>
                  <th>Details</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="empty-cell">
                      No audit logs recorded yet.
                    </td>
                  </tr>
                ) : (
                  auditLogs.map((log) => (
                    <tr key={log.id}>
                      <td>#{log.id}</td>
                      <td>{new Date(log.timestamp).toLocaleString()}</td>
                      <td>{log.admin_email || `Admin #${log.admin_user_id}`}</td>
                      <td>
                        <span className="role-badge admin">{log.action}</span>
                      </td>
                      <td>{log.target_user_id ? `#${log.target_user_id}` : "—"}</td>
                      <td>
                        {log.target_document_id ? `#${log.target_document_id}` : "—"}
                      </td>
                      <td>{log.details || "—"}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* CHUNKS MODAL */}
      {chunkModal && (
        <div className="modal-backdrop" onClick={() => setChunkModal(null)}>
          <div className="modal-card large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h4>Document Content: {chunkModal.document.filename}</h4>
                <p>
                  Owner: {chunkModal.document.owner_email} •{" "}
                  {chunkModal.document.chunk_count} chunks •{" "}
                  {formatBytes(chunkModal.document.size_bytes)}
                </p>
              </div>
              <button className="close-btn" onClick={() => setChunkModal(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              {chunkModal.chunks.length === 0 ? (
                <p className="empty-hint">No chunks stored in ChromaDB for this document.</p>
              ) : (
                chunkModal.chunks.map((c, idx) => (
                  <div key={c.id || idx} className="chunk-preview-card">
                    <div className="chunk-preview-head">
                      <span>Chunk #{c.metadata?.chunk_id ?? idx}</span>
                      <CheckCircle2 size={14} />
                    </div>
                    <pre>{c.document}</pre>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}

      {/* CONVERSATION TRANSCRIPT MODAL */}
      {convModal && (
        <div className="modal-backdrop" onClick={() => setConvModal(null)}>
          <div className="modal-card large" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <div>
                <h4>{convModal.conversation.title || "Conversation Transcript"}</h4>
                <p>
                  User: {convModal.conversation.owner_email} • Language:{" "}
                  {convModal.conversation.language}
                </p>
              </div>
              <button className="close-btn" onClick={() => setConvModal(null)}>
                <X size={18} />
              </button>
            </div>
            <div className="modal-body">
              {convModal.messages.length === 0 ? (
                <p className="empty-hint">No messages in this conversation.</p>
              ) : (
                convModal.messages.map((m) => (
                  <div key={m.id} className={`transcript-msg ${m.sender}`}>
                    <div className="transcript-meta">
                      <strong>{m.sender === "user" ? "User" : "RAG AI"}</strong>
                      <span>
                        {m.language ? `[${m.language}] ` : ""}
                        {m.created_at
                          ? new Date(m.created_at).toLocaleString()
                          : ""}
                      </span>
                    </div>
                    <p>{m.content}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
