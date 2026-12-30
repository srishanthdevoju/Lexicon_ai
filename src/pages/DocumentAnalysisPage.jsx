import React, { useState, useEffect, useRef } from "react";
import { useParams, useNavigate } from "react-router-dom";
import Shell from "@/components/layout/Shell";
import { useAuth } from "@/lib/AuthContext";
import { useTranslation } from "@/lib/LanguageContext";
import { 
  getAnalysis, 
  getAnalysisText, 
  downloadReport, 
  getNotes, 
  saveNote, 
  deleteNote,
  uploadDocument,
  chatWithDocument
} from "@/lib/api";
import { 
  ZoomIn, 
  ZoomOut, 
  Download, 
  Search, 
  Sparkles, 
  MessageSquare,
  RefreshCw,
  FileText,
  ArrowRight,
  AlertCircle,
  Columns,
  Trash2,
  Plus,
  X,
  CheckCircle2,
  Send,
  Bot,
  User,
  Clock,
  ChevronRight,
  Activity,
  Maximize2
} from "lucide-react";

const renderFormattedContent = (content) => {
  if (!content) return null;
  
  const lines = content.split('\n');
  const elements = [];
  
  let inCodeBlock = false;
  let codeBlockLines = [];
  let codeLanguage = '';
  
  const renderInlineFormatting = (text) => {
    // 1. Process inline code `code`
    const codeParts = text.split(/(`[^`]+`)/g);
    return codeParts.flatMap((cp, cpIdx) => {
      if (cp.startsWith('`') && cp.endsWith('`')) {
        return (
          <code key={`code-${cpIdx}`} className="bg-slate-100 text-risk-red px-1.5 py-0.5 rounded font-mono text-[11px] border border-slate-200">
            {cp.slice(1, -1)}
          </code>
        );
      }
      
      // 2. Process bold **bold**
      const boldParts = cp.split(/(\*\*.*?\*\*)/g);
      return boldParts.flatMap((bp, bpIdx) => {
        if (bp.startsWith('**') && bp.endsWith('**')) {
          return (
            <strong key={`bold-${bpIdx}`} className="font-bold">
              {bp.slice(2, -2)}
            </strong>
          );
        }
        
        // 3. Process italic *italic* or _italic_
        const italicParts = bp.split(/(\*.*?\*|_.*?_)/g);
        return italicParts.map((ip, ipIdx) => {
          if ((ip.startsWith('*') && ip.endsWith('*')) || (ip.startsWith('_') && ip.endsWith('_'))) {
            return (
              <em key={`italic-${ipIdx}`} className="italic opacity-90">
                {ip.slice(1, -1)}
              </em>
            );
          }
          return ip;
        });
      });
    });
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    
    // Check for code block boundary
    if (line.trim().startsWith('```')) {
      if (inCodeBlock) {
        const codeText = codeBlockLines.join('\n');
        elements.push(
          <div key={`code-block-${i}`} className="my-3 rounded-lg overflow-hidden border border-slate-700/30 bg-slate-900 shadow-sm font-mono text-[12px]">
            {codeLanguage && (
              <div className="bg-slate-800 text-slate-450 px-4 py-1.5 text-[10px] font-bold border-b border-slate-700/50 uppercase select-none">
                {codeLanguage}
              </div>
            )}
            <pre className="p-4 overflow-x-auto text-slate-100 select-text whitespace-pre leading-normal">
              <code>{codeText}</code>
            </pre>
          </div>
        );
        inCodeBlock = false;
        codeBlockLines = [];
        codeLanguage = '';
      } else {
        inCodeBlock = true;
        codeLanguage = line.trim().slice(3).trim();
      }
      continue;
    }
    
    if (inCodeBlock) {
      codeBlockLines.push(line);
      continue;
    }
    
    const trimmedLine = line.trimStart();
    const leadingSpaces = line.length - trimmedLine.length;
    
    // Check for blockquote
    if (trimmedLine.startsWith('>')) {
      const quoteText = trimmedLine.slice(1).trim();
      elements.push(
        <blockquote key={i} className="border-l-4 border-slate-300 pl-3 italic opacity-80 my-2 leading-relaxed text-[12.5px]">
          {renderInlineFormatting(quoteText)}
        </blockquote>
      );
      continue;
    }
    
    // Check for lists (numbered, bullet, or asterisk)
    const listMatch = trimmedLine.match(/^(\d+\.|\*|-|•)\s+(.*)/);
    if (listMatch) {
      const bullet = listMatch[1];
      const rest = listMatch[2];
      
      const isUnordered = bullet === '*' || bullet === '-' || bullet === '•';
      
      if (isUnordered) {
        elements.push(
          <div 
            key={i} 
            className="flex items-start gap-2 my-1.5 leading-relaxed text-[12.5px]"
            style={{ marginLeft: `${leadingSpaces > 0 ? (leadingSpaces * 8) + 16 : 16}px` }}
          >
            <span className="shrink-0 mt-2 w-1.5 h-1.5 rounded-full bg-current opacity-60" />
            <span className="flex-1">{renderInlineFormatting(rest)}</span>
          </div>
        );
      } else {
        elements.push(
          <div 
            key={i} 
            className="flex items-start gap-2 my-1.5 leading-relaxed text-[12.5px]"
            style={{ marginLeft: `${leadingSpaces > 0 ? (leadingSpaces * 8) + 16 : 16}px` }}
          >
            <span className="font-semibold shrink-0 select-none min-w-[15px] opacity-80">{bullet}</span>
            <span className="flex-1">{renderInlineFormatting(rest)}</span>
          </div>
        );
      }
      continue;
    }
    
    // Handle horizontal line
    if (trimmedLine === '---' || trimmedLine === '***' || trimmedLine === '___') {
      elements.push(<hr key={i} className="my-4 border-t border-border/85" />);
      continue;
    }
    
    // Handle empty line spacing
    if (line.trim() === '') {
      elements.push(<div key={i} className="h-2" />);
      continue;
    }
    
    // Standard paragraph
    elements.push(
      <p key={i} className="my-1.5 leading-relaxed text-[12.5px]">
        {renderInlineFormatting(line)}
      </p>
    );
  }
  
  return elements;
};

export default function DocumentAnalysisPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { lang, t } = useTranslation();
  
  // Split Screen Adjustable Width state
  const [leftWidth, setLeftWidth] = useState(50); // percentage
  const containerRef = useRef(null);

  // Active Document states
  const [activeId, setActiveId] = useState(id);
  const [zoom, setZoom] = useState(100);
  const [activeHighlight, setActiveHighlight] = useState(null);
  const [analysis, setAnalysis] = useState(null);
  const [documentText, setDocumentText] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // Tabs state
  const [activeTab, setActiveTab] = useState("overview"); // overview, chatbot, notes, clauses

  // Notes state
  const [notes, setNotes] = useState([]);
  const [newNote, setNewNote] = useState("");
  const [loadingNotes, setLoadingNotes] = useState(false);

  // Related upload states
  const [uploadingRelated, setUploadingRelated] = useState(false);
  const [uploadError, setUploadError] = useState("");

  // Chatbot states (contextual to document)
  const [botMessages, setBotMessages] = useState([
    {
      id: 1,
      role: "assistant",
      content: "Hello! I am your AI Contract Assistant. I've analyzed this contract. Ask me any questions about its liability clauses, termination periods, risk parameters, or other specific legal details.",
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [botInput, setBotInput] = useState("");
  const [botTyping, setBotTyping] = useState(false);
  const botEndRef = useRef(null);

  // Scroll to bottom helper
  const scrollToRef = (ref) => {
    ref.current?.scrollIntoView({ behavior: "smooth" });
  };

  // Drag resizing handler
  const startResize = (e) => {
    e.preventDefault();
    const onMouseMove = (moveEvent) => {
      if (!containerRef.current) return;
      const rect = containerRef.current.getBoundingClientRect();
      const newWidth = ((moveEvent.clientX - rect.left) / rect.width) * 100;
      if (newWidth > 25 && newWidth < 75) {
        setLeftWidth(newWidth);
      }
    };
    const onMouseUp = () => {
      document.removeEventListener("mousemove", onMouseMove);
      document.removeEventListener("mouseup", onMouseUp);
    };
    document.addEventListener("mousemove", onMouseMove);
    document.addEventListener("mouseup", onMouseUp);
  };

  // Fetch document analysis data
  const fetchDocDetails = async (docId) => {
    setLoading(true);
    setError("");
    try {
      const [analysisData, textData] = await Promise.all([
        getAnalysis(docId),
        getAnalysisText(docId).catch(() => ""),
      ]);
      setAnalysis(analysisData);
      setDocumentText(textData || "");
    } catch (err) {
      console.error("Failed to fetch analysis details:", err);
      setError("Failed to load analysis. Please check your network connection.");
    } finally {
      setLoading(false);
    }
  };

  // Fetch shared notes
  const fetchSharedNotes = async () => {
    setLoadingNotes(true);
    try {
      const notesData = await getNotes(activeId);
      setNotes(notesData || []);
    } catch (err) {
      console.error("Failed to load notes:", err);
    } finally {
      setLoadingNotes(false);
    }
  };

  // Trigger loads on ID change
  useEffect(() => {
    if (activeId) {
      fetchDocDetails(activeId);
    }
  }, [activeId]);

  // Tab trigger loads
  useEffect(() => {
    if (activeTab === "notes" && activeId) {
      fetchSharedNotes();
    }
  }, [activeTab, activeId]);

  // Auto scroll chat interfaces
  useEffect(() => {
    if (activeTab === "chatbot") scrollToRef(botEndRef);
  }, [botMessages, botTyping, activeTab]);

  // Handle Note Addition
  const handleAddNote = async (e) => {
    e.preventDefault();
    if (!newNote.trim()) return;
    try {
      await saveNote(activeId, newNote);
      setNewNote("");
      fetchSharedNotes();
    } catch (err) {
      console.error("Failed to save note:", err);
    }
  };

  // Handle Note Deletion
  const handleDeleteNote = async (noteId) => {
    if (!window.confirm(t("deleteNoteConfirm", "analysis"))) return;
    try {
      await deleteNote(noteId);
      fetchSharedNotes();
    } catch (err) {
      console.error("Failed to delete note:", err);
    }
  };

  // Handle Related PDF Upload
  const handleRelatedUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".pdf")) {
      setUploadError(t("onlyPdfAccepted", "analysis"));
      return;
    }
    setUploadingRelated(true);
    setUploadError("");
    try {
      // 1. Upload the related file
      const result = await uploadDocument(file);
      
      // 2. Link it in metadata with the current group ID
      const groupId = analysis?.metadata?.group_id || (window.crypto?.randomUUID ? window.crypto.randomUUID() : Math.random().toString(36).substring(2) + Date.now().toString(36));
      const updatedLinkedDocs = [
        ...(analysis?.metadata?.linked_docs || []),
        { document_id: result.document_id, filename: result.metadata?.document_type || "Related NDA" }
      ];
      
      const newMetadata = {
        ...(analysis?.metadata || {}),
        group_id: groupId,
        linked_docs: updatedLinkedDocs
      };

      // Save updated links for both active and new document
      const db_agent = supabase;
      await db_agent.from("analyses").update({ metadata: newMetadata }).eq("document_id", activeId);
      
      const siblingLinkedDocs = [
        ...(analysis?.metadata?.linked_docs || []),
        { document_id: activeId, filename: analysis?.metadata?.document_type || "Linked NDA" }
      ].filter(d => d.document_id !== result.document_id);

      const siblingMetadata = {
        ...(result.metadata || {}),
        group_id: groupId,
        linked_docs: siblingLinkedDocs
      };
      await db_agent.from("analyses").update({ metadata: siblingMetadata }).eq("document_id", result.document_id);

      // Re-trigger load for linked list update
      fetchDocDetails(activeId);
      alert(`${file.name} ${t("linkPdfSuccess", "analysis")}`);
    } catch (err) {
      console.error("Related upload failed:", err);
      setUploadError(t("relatedUploadFailed", "analysis"));
    } finally {
      setUploadingRelated(false);
    }
  };

  // Handle AI Chatbot send
  const handleBotSend = async (e) => {
    e.preventDefault();
    if (!botInput.trim() || botTyping) return;

    const userMsg = {
      id: botMessages.length + 1,
      role: "user",
      content: botInput,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setBotMessages(prev => [...prev, userMsg]);
    setBotInput("");
    setBotTyping(true);

    try {
      const llmResponse = await chatWithDocument(activeId, userMsg.content);

      const botMsg = {
        id: botMessages.length + 2,
        role: "assistant",
        content: llmResponse.answer || "No response received.",
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      };
      setBotMessages(prev => [...prev, botMsg]);
    } catch (err) {
      console.error("Bot chat failed:", err);
      const errMsg = {
        id: botMessages.length + 2,
        role: "assistant",
        content: "I encountered an error retrieving contract details. Please make sure the backend server is active.",
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        isError: true
      };
      setBotMessages(prev => [...prev, errMsg]);
    } finally {
      setBotTyping(false);
    }
  };

  // Primary loader states
  if (loading && !analysis) {
    return (
      <Shell>
        <div className="flex items-center justify-center py-32 bg-background">
          <div className="flex flex-col items-center gap-3">
            <RefreshCw className="w-6 h-6 text-primary animate-spin" />
            <span className="text-[13px] text-text-secondary">{t("activeDocLoading", "common")}</span>
          </div>
        </div>
      </Shell>
    );
  }

  const { summary, risks, clauses, metadata } = analysis || {};
  const totalRisks = risks?.length || 0;
  const riskScore = totalRisks > 0
    ? ((risks.reduce((sum, r) => sum + (r.severity_weight || 1), 0) / (totalRisks * 3)) * 10).toFixed(1)
    : "0.0";

  return (
    <Shell>
      <div className="flex flex-col h-[calc(100vh-120px)] space-y-4">
        
        {/* Workspace Toolbar */}
        <div className="flex flex-wrap items-center justify-between p-4 bg-white border border-border rounded-lg shadow-sm gap-4 shrink-0">
          <div className="flex flex-wrap items-center gap-3">
            <button 
              onClick={() => downloadReport(activeId)}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white border border-border hover:bg-slate-50 rounded text-[11px] font-semibold text-text-secondary hover:text-primary transition-colors shadow-xs"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{t("downloadReport", "analysis")}</span>
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-[10px] text-risk-blue font-bold uppercase tracking-wider bg-primary-100/50 px-2 py-1 rounded">
              <span className="w-1.5 h-1.5 rounded-full bg-risk-green"></span>
              <span>{t("syncActive", "analysis")}</span>
            </span>
          </div>
        </div>

        {/* DRAGGABLE SPLIT SCREEN CONTAINER */}
        <div 
          ref={containerRef} 
          className="flex-1 flex border border-border bg-white rounded-lg overflow-hidden shadow-sm relative min-h-0 select-none"
        >
          {/* LEFT PANEL: Document View + Group Linking */}
          <div 
            style={{ width: `${leftWidth}%` }}
            className="flex flex-col h-full min-w-0"
          >
            {/* Left Panel Header */}
            <div className="p-3 bg-slate-50 border-b border-border flex items-center justify-between shrink-0 select-none">
              <div className="flex items-center gap-2 min-w-0">
                <FileText className="w-4 h-4 text-primary shrink-0" />
                <span className="text-[12px] font-bold text-primary truncate uppercase tracking-tight">
                  {metadata?.document_type || t("legalContract", "common")}
                </span>
              </div>
              
              <div className="flex items-center gap-3 shrink-0">
                {/* Related Document Uploader */}
                <input
                  type="file"
                  id="related-pdf-upload"
                  className="hidden"
                  accept=".pdf"
                  onChange={handleRelatedUpload}
                  disabled={uploadingRelated}
                />
                <label
                  htmlFor="related-pdf-upload"
                  className="cursor-pointer text-[10px] font-bold text-text-secondary hover:text-primary flex items-center gap-1 bg-white border border-border px-2 py-1 rounded shadow-xs"
                >
                  {uploadingRelated ? (
                    <RefreshCw className="w-3 h-3 animate-spin text-primary" />
                  ) : (
                    <Plus className="w-3 h-3 text-primary" />
                  )}
                  <span>{uploadingRelated ? t("linking", "analysis") : t("linkPdf", "analysis")}</span>
                </label>
              </div>
            </div>

            {/* Linked Documents Batch strip */}
            {metadata?.linked_docs && metadata.linked_docs.length > 0 && (
              <div className="px-4 py-2.5 bg-slate-100/70 border-b border-border/60 flex items-center gap-2 overflow-x-auto shrink-0 select-none">
                <span className="text-[9px] font-bold text-text-secondary uppercase tracking-wider shrink-0">{t("linkedSet", "analysis")}</span>
                <button
                  onClick={() => setActiveId(id)}
                  className={`px-2.5 py-1 text-[11px] font-semibold border rounded-md transition-colors shrink-0 ${
                    activeId === id 
                      ? "bg-primary text-white border-primary" 
                      : "bg-white text-text-secondary border-border hover:text-primary"
                  }`}
                >
                  {t("mainContract", "analysis")}
                </button>
                {metadata.linked_docs.map((doc) => (
                  <button
                    key={doc.document_id}
                    onClick={() => setActiveId(doc.document_id)}
                    className={`px-2.5 py-1 text-[11px] font-semibold border rounded-md transition-colors shrink-0 ${
                      activeId === doc.document_id 
                        ? "bg-primary text-white border-primary" 
                        : "bg-white text-text-secondary border-border hover:text-primary"
                    }`}
                  >
                    {doc.filename}
                  </button>
                ))}
              </div>
            )}

            {/* File display text area */}
            <div className="flex-1 overflow-y-auto p-10 font-serif text-[13.5px] leading-[1.8] text-primary select-text whitespace-pre-line relative selection:bg-primary-100">
              <div className="flex justify-between items-center text-[9px] text-text-muted font-sans border-b border-border/40 pb-3 mb-6 font-semibold uppercase tracking-wider select-none">
                <span>{t("analysisWorkspace", "analysis")}</span>
                <span>{metadata?.document_type || "NDA"}</span>
              </div>
              
              {documentText ? (
                <p className="text-justify">{documentText}</p>
              ) : (
                <p className="text-text-secondary text-center italic mt-16 font-sans text-xs">{t("noTextPreview", "analysis")}</p>
              )}

              <div className="h-24"></div>

              <div className="absolute bottom-6 left-10 right-10 flex justify-between items-center text-[9px] text-text-muted font-sans border-t border-border/40 pt-3 select-none">
                <span>{t("parties", "analysis")}: {metadata?.parties?.join(", ") || "Unknown"}</span>
                <span>{t("effective", "analysis")}: {metadata?.effective_date || "Unknown"}</span>
              </div>
            </div>
          </div>

          {/* RESIZABLE DIVIDER DRAGGER */}
          <div 
            onMouseDown={startResize}
            className="w-1.5 hover:w-2 bg-border hover:bg-primary cursor-col-resize flex items-center justify-center shrink-0 transition-all group z-30 relative select-none"
          >
            <div className="absolute top-1/2 -translate-y-1/2 w-1.5 h-10 bg-slate-400 group-hover:bg-white rounded-full"></div>
          </div>

          {/* RIGHT PANEL: Tab Portal */}
          <div 
            style={{ width: `${100 - leftWidth}%` }}
            className="flex flex-col h-full min-w-0 bg-slate-50 border-l border-border"
          >
            {/* Tabs Selector Bar */}
            <div className="flex border-b border-border bg-white shrink-0 overflow-x-auto select-none">
              {[
                { id: "overview", label: t("overview", "analysis"), icon: AlertCircle },
                { id: "chatbot", label: t("chatbot", "analysis"), icon: Bot },
                { id: "notes", label: t("notes", "analysis"), icon: FileText },
                { id: "clauses", label: t("clauses", "analysis"), icon: Activity }
              ].map(tab => {
                const Icon = tab.icon;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    className={`px-4 py-3 text-[12px] font-semibold flex items-center gap-1.5 border-b-2 transition-colors shrink-0 ${
                      activeTab === tab.id
                        ? "border-primary text-primary font-bold bg-slate-50"
                        : "border-transparent text-text-secondary hover:text-primary hover:bg-slate-50/50"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Tab Body Contents */}
            <div className="flex-1 overflow-y-auto p-5 min-h-0 flex flex-col">
              
              {/* TAB 1: OVERVIEW & RISKS */}
              {activeTab === "overview" && (
                <div className="space-y-6">
                  {/* Executive Tl;dr */}
                  <div className="bg-white border border-border rounded-lg p-5 shadow-xs space-y-3">
                    <div className="flex items-center justify-between">
                      <h4 className="text-[10px] font-bold text-text-secondary uppercase tracking-wider">{t("executiveSummary", "analysis")}</h4>
                      <span className="text-[10px] bg-primary-100 text-primary font-bold px-2 py-0.5 rounded">
                        {t("riskLevel", "analysis")}: {riskScore}/10.0
                      </span>
                    </div>
                    <p className="text-[12.5px] leading-relaxed text-primary">
                      {summary?.tldr || summary?.main_summary || t("noSummary", "analysis")}
                    </p>
                  </div>

                  {/* Multi-Document Cross Contradictions Findings */}
                  {metadata?.cross_contradictions?.inconsistencies && metadata.cross_contradictions.inconsistencies.length > 0 && (
                    <div className="bg-amber-50/40 border border-amber-200/50 rounded-lg p-5 space-y-3">
                      <div className="flex items-center justify-between border-b border-amber-200/40 pb-2">
                        <h4 className="text-[11px] font-bold text-amber-800 uppercase tracking-wider flex items-center gap-1.5">
                          <AlertCircle className="w-4 h-4 text-amber-600" />
                          <span>{t("linkedContradictions", "analysis")}</span>
                        </h4>
                        <span className="text-[10px] font-bold text-amber-700 bg-amber-100 px-1.5 py-0.5 rounded">
                          {t("conflictIndex", "analysis")}: {metadata.cross_contradictions.inconsistency_score}/10
                        </span>
                      </div>
                      
                      <div className="space-y-2.5">
                        {metadata.cross_contradictions.inconsistencies.map((inc, index) => (
                          <div key={index} className="bg-white p-3 border border-border rounded-md shadow-xs">
                            <div className="flex items-center justify-between">
                              <span className="text-[12px] font-bold text-primary">{inc.title}</span>
                              <span className="text-[8px] font-bold px-1.5 py-0.5 bg-amber-50 text-amber-800 border border-amber-200/30 rounded uppercase">
                                {inc.severity}
                              </span>
                            </div>
                            <p className="text-[11.5px] text-text-secondary mt-1 leading-relaxed">{inc.description}</p>
                            {inc.affected_sections && (
                              <p className="text-[9.5px] text-text-muted mt-2">{t("affectedSections", "splitView")} {inc.affected_sections.join(", ")}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Risks List */}
                  <div className="space-y-3">
                    <h4 className="text-[11px] font-bold text-text-secondary uppercase tracking-wider">{t("identifiedRisks", "analysis")}</h4>
                    {risks && risks.length > 0 ? (
                      risks.map((risk, index) => {
                        const isHigh = risk.severity?.toLowerCase() === "high";
                        const isMed = risk.severity?.toLowerCase() === "medium";
                        const riskColor = isHigh ? "risk-red" : isMed ? "risk-amber" : "risk-green";
                        return (
                          <div 
                            key={index}
                            className="bg-white border border-border p-4 rounded-lg shadow-xs space-y-2 border-l-4"
                            style={{ borderLeftColor: `var(--color-${riskColor})` }}
                          >
                            <div className="flex justify-between items-start">
                              <h5 className="font-bold text-[12.5px] text-primary">{risk.title}</h5>
                              <span className={`text-[8.5px] font-extrabold px-1.5 py-0.5 rounded border uppercase tracking-wider bg-${riskColor}-light text-${riskColor} border-${riskColor}/15`}>
                                {risk.severity}
                              </span>
                            </div>
                            <p className="text-[12px] text-text-secondary leading-relaxed">{risk.description}</p>
                          </div>
                        );
                      })
                    ) : (
                      <p className="text-xs text-text-muted italic">{t("noRisksFlagged", "analysis")}</p>
                    )}
                  </div>
                </div>
              )}

              {/* TAB 2: AI CHATBOT (Dual-sided Document AI) */}
              {activeTab === "chatbot" && (
                <div className="flex-1 flex flex-col min-h-0">
                  {/* Chat feed */}
                  <div className="flex-1 overflow-y-auto space-y-4 pr-1 mb-4 bg-white border border-border rounded-lg p-4 min-h-0 select-text">
                    {botMessages.map(msg => (
                      <div key={msg.id} className={`flex gap-2.5 max-w-[85%] ${msg.role === "assistant" ? "self-start" : "ml-auto flex-row-reverse"}`}>
                        <div className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border ${
                          msg.role === "assistant" ? "bg-primary-100 border-primary/10 text-primary" : "bg-primary text-white border-primary"
                        }`}>
                          {msg.role === "assistant" ? <Bot className="w-3.5 h-3.5" /> : <User className="w-3.5 h-3.5" />}
                        </div>
                        <div className="space-y-1">
                          <div className={`p-3 rounded-md text-[12px] leading-relaxed shadow-xs ${
                            msg.role === "assistant" 
                              ? "bg-slate-50 border border-border text-primary rounded-tl-none" 
                              : "bg-primary text-white rounded-tr-none"
                          }`}>
                            {msg.isError ? t("errorConnecting", "chatbot") : (msg.id === 1 ? t("chatbotGreeting", "analysis") : renderFormattedContent(msg.content))}
                          </div>
                          <div className={`text-[9px] text-text-muted ${msg.role === "assistant" ? "" : "text-right"}`}>{msg.time}</div>
                        </div>
                      </div>
                    ))}
                    {botTyping && (
                      <div className="flex gap-2.5 max-w-[85%] self-start">
                        <div className="w-7 h-7 rounded-full flex items-center justify-center bg-primary-100 border border-primary/10 text-primary">
                          <Bot className="w-3.5 h-3.5" />
                        </div>
                        <div className="p-3 bg-slate-50 border border-border rounded rounded-tl-none flex items-center gap-1">
                          <div className="w-1 h-1 bg-text-secondary rounded-full animate-bounce"></div>
                          <div className="w-1 h-1 bg-text-secondary rounded-full animate-bounce [animation-delay:0.2s]"></div>
                          <div className="w-1 h-1 bg-text-secondary rounded-full animate-bounce [animation-delay:0.4s]"></div>
                        </div>
                      </div>
                    )}
                    <div ref={botEndRef} />
                  </div>

                  {/* Chat input form */}
                  <form onSubmit={handleBotSend} className="flex gap-2 shrink-0 select-none">
                    <input
                      type="text"
                      placeholder={t("chatbotPlaceholder", "analysis")}
                      value={botInput}
                      onChange={(e) => setBotInput(e.target.value)}
                      disabled={botTyping}
                      className="flex-1 px-3 py-2 border border-border rounded text-[13px] bg-white focus:outline-none focus:border-primary disabled:opacity-50"
                    />
                    <button
                      type="submit"
                      disabled={!botInput.trim() || botTyping}
                      className="px-3 py-2 bg-primary hover:bg-primary-light text-white rounded transition-colors disabled:opacity-50"
                    >
                      <Send className="w-4 h-4" />
                    </button>
                  </form>
                </div>
              )}

              {/* TAB 3: NOTES */}
              {activeTab === "notes" && (
                <div className="flex flex-col flex-1 min-h-0 space-y-4">
                  {/* Notes Feed */}
                  <div className="flex-1 overflow-y-auto space-y-3 pr-1 bg-white border border-border rounded-lg p-4 min-h-0 select-text">
                    {loadingNotes ? (
                      <div className="text-center py-6 text-xs text-text-secondary">{t("fetchingNotes", "notes")}</div>
                    ) : notes.length === 0 ? (
                      <div className="text-center py-10 text-text-muted italic text-[11px]">
                        {t("notesShared", "analysis")}
                      </div>
                    ) : (
                      notes.map(note => (
                        <div key={note.id} className="p-3 bg-slate-50 border border-border rounded-lg relative group shadow-xs">
                          <p className="text-[12.5px] leading-relaxed text-primary whitespace-pre-wrap pr-6">{note.content}</p>
                          <div className="flex items-center gap-1.5 mt-2 text-[10px] text-text-muted font-sans border-t border-border/20 pt-1.5 select-none">
                            <span>{t("author", "analysis")}: {note.user_id === user?.id ? t("me", "analysis") : t("partner", "analysis")}</span>
                            <span>•</span>
                            <span>{note.created_at ? new Date(note.created_at).toLocaleDateString() : ""}</span>
                          </div>
                          {note.user_id === user?.id && (
                            <button
                              onClick={() => handleDeleteNote(note.id)}
                              className="absolute right-2 top-2 text-text-muted hover:text-risk-red opacity-0 group-hover:opacity-100 transition-opacity"
                              title={t("delete", "notes")}
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  {/* Add note input */}
                  <form onSubmit={handleAddNote} className="space-y-2 shrink-0 select-none">
                    <textarea
                      placeholder={t("notesNotepad", "analysis")}
                      value={newNote}
                      onChange={(e) => setNewNote(e.target.value)}
                      rows={2}
                      className="w-full px-3 py-2 border border-border rounded text-[12.5px] bg-white focus:outline-none focus:border-primary resize-none transition-all"
                    />
                    <button
                      type="submit"
                      disabled={!newNote.trim()}
                      className="w-full py-1.5 bg-primary hover:bg-primary-light text-white text-[11px] font-bold rounded flex items-center justify-center gap-1 disabled:opacity-50"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>{t("saveNoteBtn", "analysis")}</span>
                    </button>
                  </form>
                </div>
              )}

              {/* TAB 5: CLAUSES */}
              {activeTab === "clauses" && (
                <div className="space-y-5 select-text">
                  {/* Standard Clauses */}
                  <div className="space-y-3">
                    <h4 className="text-[11px] font-bold text-text-secondary uppercase tracking-wider">{t("standardClauses", "analysis")}</h4>
                    {clauses?.standard_clauses && clauses.standard_clauses.length > 0 ? (
                      clauses.standard_clauses.map((c, idx) => (
                        <div key={idx} className="bg-white border border-border p-3.5 rounded-lg shadow-xs space-y-1.5">
                          <h5 className="font-semibold text-xs text-primary">{c.title}</h5>
                          <p className="text-[11.5px] text-text-secondary leading-relaxed bg-slate-50 p-2 rounded border border-border/40 font-serif whitespace-pre-wrap">{c.content}</p>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-text-muted italic">{t("noStdClauses", "analysis")}</p>
                    )}
                  </div>

                  {/* Non-Standard Clauses */}
                  <div className="space-y-3">
                    <h4 className="text-[11px] font-bold text-text-secondary uppercase tracking-wider text-risk-amber">{t("nonStandardClauses", "analysis")}</h4>
                    {clauses?.non_standard_clauses && clauses.non_standard_clauses.length > 0 ? (
                      clauses.non_standard_clauses.map((c, idx) => (
                        <div key={idx} className="bg-white border border-border p-3.5 rounded-lg shadow-xs space-y-1.5 border-l-4 border-l-risk-amber">
                          <h5 className="font-semibold text-xs text-primary">{c.title}</h5>
                          <p className="text-[11.5px] text-text-secondary leading-relaxed bg-slate-50 p-2 rounded border border-border/40 font-serif whitespace-pre-wrap">{c.content}</p>
                        </div>
                      ))
                    ) : (
                      <p className="text-xs text-text-muted italic">{t("noNonStdClauses", "analysis")}</p>
                    )}
                  </div>
                </div>
              )}

            </div>
          </div>
        </div>

      </div>

    </Shell>
  );
}
