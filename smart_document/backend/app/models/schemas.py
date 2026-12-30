from pydantic import BaseModel, Field
from typing import List, Literal, Optional

# --- LLM JSON Schema Models (Input to Agents) ---

class LLMSummary(BaseModel):
    main_summary: str = Field(description="A comprehensive summary of the legal document.")
    key_points: List[str] = Field(default_factory=list, description="List of key points extracted from the document.")

class LLMRisk(BaseModel):
    title: str = Field(description="Name or category of the risk.")
    description: str = Field(description="Detailed explanation of the risk.")
    severity: str = Field(description="Severity level of the risk (High, Medium, Low).")
    mitigation: Optional[str] = Field(default="", description="Suggested change or mitigation strategy for this risk.")
    impact: Optional[str] = Field(default="", description="Potential business or legal consequence of this risk.")

class LLMClause(BaseModel):
    title: str = Field(description="Title of the clause.")
    content: str = Field(description="Exact content or context of the clause.")
    type: str = Field(description="Type of the clause (e.g. Standard, Non-Standard).")

class LLMMetadata(BaseModel):
    document_type: str = Field(description="The type of the legal document (e.g. NDA, MSA, Lease Agreement).")
    parties: List[str] = Field(default_factory=list, description="Parties involved in the contract.")
    effective_date: str = Field(description="Effective date of the document.")
    document_text: Optional[str] = Field(default=None, description="The full extracted text of the document.")
    group_id: Optional[str] = Field(default=None, description="Linked document group ID.")
    linked_docs: Optional[List[dict]] = Field(default_factory=list, description="Other documents in the linked group.")
    cross_contradictions: Optional[dict] = Field(default=None, description="Batch cross-document contradictions report.")

# --- Inconsistency Detection Models ---

class InconsistencyItem(BaseModel):
    title: str = Field(description="Brief title of the inconsistency.")
    description: str = Field(description="Detailed explanation of the inconsistency found.")
    severity: str = Field(default="Medium", description="Severity: High, Medium, or Low.")
    affected_sections: List[str] = Field(default_factory=list, description="Document sections affected.")


class LLMResponse(BaseModel):
    """The raw structured response expected from the LLM."""
    summary: LLMSummary
    risks: List[LLMRisk] = Field(default_factory=list)
    clauses: List[LLMClause] = Field(default_factory=list)
    metadata: LLMMetadata
    inconsistencies: List[InconsistencyItem] = Field(default_factory=list)


# --- Final Structured Response Models (Output from Agents / API Response) ---

class FinalSummary(BaseModel):
    main_summary: str
    tldr: str
    key_points: List[str]

class FinalRisk(BaseModel):
    title: str
    description: str
    severity: str
    severity_weight: int  # High -> 3, Medium -> 2, Low -> 1
    is_critical: bool     # True if severity is High (weight == 3)
    mitigation: Optional[str] = ""
    impact: Optional[str] = ""

class FinalClauses(BaseModel):
    standard_clauses: List[LLMClause]
    non_standard_clauses: List[LLMClause]


class FinalAnalysisResponse(BaseModel):
    document_id: str
    summary: FinalSummary
    risks: List[FinalRisk]
    clauses: FinalClauses
    metadata: LLMMetadata
    inconsistency_score: float = Field(default=0.0, description="Inconsistency score 0-10.")
    inconsistencies: List[InconsistencyItem] = Field(default_factory=list)


# --- API Request Models ---

class AnalyzeTextRequest(BaseModel):
    input_type: Literal["text"]
    content: str


# --- Notes Models ---

class NoteCreate(BaseModel):
    content: str
    document_id: Optional[str] = None

class NoteUpdate(BaseModel):
    content: str

class NoteResponse(BaseModel):
    id: int
    document_id: Optional[str] = None
    user_id: str
    content: str
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


# --- Deal Bundle Models ---

class DealCreate(BaseModel):
    name: str
    description: Optional[str] = ""
    document_ids: List[str] = Field(default_factory=list)

class DealResponse(BaseModel):
    id: str
    user_id: str
    name: str
    description: Optional[str] = ""
    document_ids: List[str]
    inconsistency_report: Optional[dict] = None
    created_at: Optional[str] = None


# --- Semantic Diff Models ---

class SemanticDiffBlock(BaseModel):
    title: str
    type: str # "added" | "removed" | "modified" | "unchanged"
    doc_a_text: Optional[str] = ""
    doc_b_text: Optional[str] = ""
    change_explanation: Optional[str] = ""
    risk_impact: str # "escalation" | "mitigation" | "neutral"
    severity: str # "High" | "Medium" | "Low" | "None"

class SemanticDiffResponse(BaseModel):
    overall_change_summary: str
    risk_impact_summary: str
    diff_blocks: List[SemanticDiffBlock]


# --- AI Negotiation Models ---

class NegotiateStartRequest(BaseModel):
    document_id: str
    clause_title: str
    clause_text: str
    counterparty_name: str
    personality_profile: str

class NegotiateChatRequest(BaseModel):
    document_id: str
    clause_title: str
    clause_text: str
    counterparty_name: str
    personality_profile: str
    history: List[dict]
    user_message: str

class NegotiateChatResponse(BaseModel):
    reply: str
    agreement_percentage: int
    counter_proposal: Optional[str] = None
    points_of_contention: List[str]


# --- Portfolio Analytics Models ---

class RiskSeverityDistribution(BaseModel):
    high: int
    medium: int
    low: int

class AnalyticsTrendPoint(BaseModel):
    month: str
    count: int
    avg_risk: float

class CounterpartyRiskItem(BaseModel):
    name: str
    contract_count: int
    avg_risk: float

class PortfolioAnalyticsResponse(BaseModel):
    total_contracts: int
    avg_portfolio_risk: float
    risk_distribution: RiskSeverityDistribution
    risk_category_radar: dict
    trends: List[AnalyticsTrendPoint]
    counterparty_rankings: List[CounterpartyRiskItem]
