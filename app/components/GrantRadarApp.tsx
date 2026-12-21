"use client";

import {
  AlertTriangle,
  ArrowUpRight,
  BadgeEuro,
  Bell,
  Building2,
  Check,
  CheckCircle2,
  ChevronRight,
  CircleDollarSign,
  Clock3,
  Copy,
  Database,
  Download,
  ExternalLink,
  FileUp,
  Filter,
  Globe2,
  Info,
  LayoutDashboard,
  Link2,
  Mail,
  Menu,
  Plus,
  RefreshCw,
  ScanSearch,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Target,
  Workflow,
  X,
  Zap,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  Lead,
  Scan,
  LeadListResponse,
  ScanListResponse,
  LeadUpdateResponse,
  ImportResponse,
  ScanResponse,
} from "../api/contracts";

type View = "dashboard" | "leads" | "sources" | "automation" | "settings";

const navItems: Array<{ id: View; label: string; icon: typeof LayoutDashboard }> = [
  { id: "dashboard", label: "Pulpit", icon: LayoutDashboard },
  { id: "leads", label: "Baza firm", icon: Building2 },
  { id: "sources", label: "Źródła danych", icon: Database },
  { id: "automation", label: "Automatyzacje", icon: Workflow },
  { id: "settings", label: "Ustawienia", icon: Settings },
];

const sourceCards = [
  {
    name: "Fundusze Europejskie 2021–2027",
    tag: "Źródło bazowe",
    status: "Plik cykliczny",
    description:
      "Najszersza oficjalna lista projektów w Polsce. Zawiera beneficjenta, opis, program i kwotę dofinansowania UE.",
    coverage: "33 000+ projektów",
    access: "XLSX / CSV",
    quality: 96,
    href: "https://funduszeeuropejskie.gov.pl/raporty-i-analizy-lista-projektow-realizowanych-z-funduszy-europejskich-w-polsce-w-latach-2021-2027/",
  },
  {
    name: "CORDIS / EURIO",
    tag: "Najlepsze API",
    status: "Online",
    description:
      "Oficjalny graf wiedzy Komisji Europejskiej. Dostarcza projekty AI, uczestnika, VAT ID i kwotę przypisaną firmie.",
    coverage: "Horizon / FP7",
    access: "SPARQL API",
    quality: 99,
    href: "https://cordis.europa.eu/about/sparql",
  },
  {
    name: "PARP — wyniki naborów",
    tag: "Szybki sygnał",
    status: "Monitoring",
    description:
      "Listy rankingowe pojawiają się często wcześniej niż w centralnym zbiorze. Format bywa niespójny: HTML, PDF lub XLSX.",
    coverage: "FENG / FERS / FEPW",
    access: "HTML + pliki",
    quality: 82,
    href: "https://www.parp.gov.pl/component/grants/grants",
  },
  {
    name: "Dane.gov.pl",
    tag: "Katalog danych",
    status: "Online",
    description:
      "API metadanych pomaga wykrywać nowe wersje zasobów i archiwalne listy beneficjentów publikowane przez instytucje.",
    coverage: "Administracja publiczna",
    access: "REST API",
    quality: 86,
    href: "https://api.dane.gov.pl/1.4/doc?urls.primaryName=DANE.GOV.PL+RDF+API",
  },
];

const enrichmentSources = [
  ["CEIDG API", "NIP, publiczny e-mail i WWW dla jednoosobowych działalności", "Wymaga tokenu"],
  ["Strona firmy", "Role-based e-mail z kontaktu lub polityki prywatności, z dopasowaniem NIP", "Automatyczny crawl"],
  ["GUS BIR / Biała lista", "Walidacja statusu i danych rejestrowych po znanym NIP", "API urzędowe"],
  ["Walidator kontaktu", "Składnia, domena, MX i zgodność domeny z witryną firmy", "Bez wysyłania maila"],
];

const stages = ["nowy", "do weryfikacji", "zakwalifikowany", "archiwalny"];

function money(value: number, currency: string) {
  return new Intl.NumberFormat("pl-PL", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}

function initials(name: string) {
  return name
    .replace(/sp\. z o\.o\.|s\.a\.|spółka/gi, "")
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((word) => word[0])
    .join("")
    .toUpperCase();
}

function csvCell(value: unknown) {
  return `"${String(value ?? "").replaceAll('"', '""')}"`;
}

async function readJson<T extends object>(response: Response, fallback: string): Promise<T> {
  const payload: unknown = await response.json().catch(() => null);
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    throw new Error(fallback);
  }
  if (!response.ok) {
    const message = "error" in payload && typeof payload.error === "string"
      ? payload.error
      : fallback;
    throw new Error(message);
  }
  return payload as T;
}

export function GrantRadarApp() {
  const [activeView, setActiveView] = useState<View>("dashboard");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [scans, setScans] = useState<Scan[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState("wszystkie");
  const [minScore, setMinScore] = useState(0);
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [drawerLead, setDrawerLead] = useState<Lead | null>(null);
  const [scanModal, setScanModal] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);
  const [scanRunning, setScanRunning] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => setToast(null), 3600);
  }, []);

  const loadData = useCallback(async () => {
    setError(null);
    try {
      const [leadResponse, scanResponse] = await Promise.all([
        fetch("/api/leads", { cache: "no-store" }),
        fetch("/api/scans", { cache: "no-store" }),
      ]);
      const leadPayload = await readJson<LeadListResponse>(leadResponse, "Błąd bazy leadów");
      setLeads(leadPayload.leads ?? []);
      if (scanResponse.ok) {
        const scanPayload = await readJson<ScanListResponse>(scanResponse, "Błąd historii skanów");
        setScans(scanPayload.scans ?? []);
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Nie udało się pobrać danych");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    // Pobranie danych jest jedynym źródłem prawdy dla widoku po montażu.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadData();
  }, [loadData]);

  const filtered = useMemo(() => {
    const query = search.trim().toLocaleLowerCase("pl");
    return leads.filter((lead) => {
      const haystack = `${lead.companyName} ${lead.projectName} ${lead.nip ?? ""} ${lead.email ?? ""}`.toLocaleLowerCase("pl");
      return (
        (!query || haystack.includes(query)) &&
        (stageFilter === "wszystkie" || lead.stage === stageFilter) &&
        lead.score >= minScore
      );
    });
  }, [leads, minScore, search, stageFilter]);

  const summary = useMemo(() => {
    const withEmail = leads.filter((lead) => lead.email).length;
    const qualified = leads.filter((lead) => lead.stage === "zakwalifikowany").length;
    const totalEur = leads
      .filter((lead) => lead.currency === "EUR")
      .reduce((sum, lead) => sum + lead.grantAmount, 0);
    return { withEmail, qualified, totalEur, avgScore: leads.length ? Math.round(leads.reduce((s, l) => s + l.score, 0) / leads.length) : 0 };
  }, [leads]);

  async function runCordisScan() {
    setScanRunning(true);
    try {
      const response = await fetch("/api/scans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source: "cordis" }),
      });
      const payload = await readJson<ScanResponse>(response, "Skan nie powiódł się");
      showToast(`Skan zakończony: ${payload.imported} rekordów zsynchronizowanych`);
      setScanModal(false);
      await loadData();
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : "Błąd skanowania");
    } finally {
      setScanRunning(false);
    }
  }

  async function updateLead(id: number, values: Partial<Pick<Lead, "stage" | "consentStatus">>) {
    try {
      const response = await fetch(`/api/leads/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      const payload = await readJson<LeadUpdateResponse>(response, "Nie udało się zapisać zmiany");
      setLeads((current) => current.map((lead) => (lead.id === id ? payload.lead : lead)));
      setDrawerLead((current) => (current?.id === id ? payload.lead : current));
      showToast("Status został zapisany");
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : "Nie udało się zapisać zmiany");
    }
  }

  function toggleSelected(id: number) {
    setSelected((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function exportCsv() {
    const rows = selected.size ? leads.filter((lead) => selected.has(lead.id)) : filtered;
    const headers = ["Firma", "E-mail", "NIP", "Kwota grantu", "Waluta", "Projekt", "Program", "Źródło", "Status zgody"];
    const content = [
      headers.map(csvCell).join(";"),
      ...rows.map((lead) =>
        [
          lead.companyName,
          lead.email,
          lead.nip,
          lead.grantAmount,
          lead.currency,
          lead.projectName,
          lead.program,
          lead.sourceUrl,
          lead.consentStatus,
        ]
          .map(csvCell)
          .join(";"),
      ),
    ].join("\n");
    const url = URL.createObjectURL(new Blob(["\uFEFF", content], { type: "text/csv;charset=utf-8" }));
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `grant-radar-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    showToast(`Wyeksportowano ${rows.length} rekordów`);
  }

  async function importJson(file: File) {
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      const rows = Array.isArray(parsed)
        ? parsed
        : typeof parsed === "object" && parsed && "leads" in parsed
          ? (parsed as { leads: unknown[] }).leads
          : [];
      const response = await fetch("/api/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leads: rows }),
      });
      const payload = await readJson<ImportResponse>(response, "Import nie powiódł się");
      showToast(`Zaimportowano ${payload.imported} rekordów`);
      await loadData();
    } catch (cause) {
      showToast(cause instanceof Error ? cause.message : "Nieprawidłowy plik JSON");
    }
  }

  const title = navItems.find((item) => item.id === activeView)?.label ?? "Pulpit";

  return (
    <div className="app-shell">
      <aside id="workspace-navigation" className={`sidebar ${mobileNav ? "sidebar-open" : ""}`}>
        <div className="brand-row">
          <div className="brand-mark"><ScanSearch size={20} strokeWidth={2.4} /></div>
          <div><div className="brand-name">GrantRadar</div><div className="brand-sub">AI & digital leads</div></div>
          <button className="icon-button sidebar-close" onClick={() => setMobileNav(false)} aria-label="Zamknij menu"><X size={18} /></button>
        </div>

        <nav className="sidebar-nav" aria-label="Nawigacja główna">
          <div className="nav-caption">PRZESTRZEŃ ROBOCZA</div>
          {navItems.slice(0, 4).map((item) => (
            <button
              key={item.id}
              className={`nav-item ${activeView === item.id ? "active" : ""}`}
              aria-current={activeView === item.id ? "page" : undefined}
              onClick={() => { setActiveView(item.id); setMobileNav(false); }}
            >
              <item.icon size={18} /><span>{item.label}</span>
              {item.id === "leads" && <span className="nav-count">{leads.length}</span>}
            </button>
          ))}
          <div className="nav-caption nav-caption-spaced">SYSTEM</div>
          {navItems.slice(4).map((item) => (
            <button key={item.id} className={`nav-item ${activeView === item.id ? "active" : ""}`} aria-current={activeView === item.id ? "page" : undefined} onClick={() => { setActiveView(item.id); setMobileNav(false); }}>
              <item.icon size={18} /><span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="sidebar-status">
          <div className="status-icon"><Zap size={16} /></div>
          <div><strong>Tryb demonstracyjny</strong><span>Źródło skanów: CORDIS</span></div>
          <span className="live-dot" aria-hidden="true" />
        </div>
        <div className="sidebar-user">
          <div className="avatar" aria-hidden="true">DE</div>
          <div><strong>Użytkownik demo</strong><span>Administrator</span></div>
          <ChevronRight size={16} />
        </div>
      </aside>

      {mobileNav && <button className="sidebar-backdrop" aria-label="Zamknij menu" onClick={() => setMobileNav(false)} />}

      <main className="main-area">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon-button menu-button" onClick={() => setMobileNav(true)} aria-label="Otwórz menu" aria-controls="workspace-navigation" aria-expanded={mobileNav}><Menu size={20} /></button>
            <span className="crumb-muted">GrantRadar</span><ChevronRight size={14} /><strong>{title}</strong>
          </div>
          <div className="topbar-actions">
            <button className="icon-button notification-button" aria-label="Powiadomienia"><Bell size={18} /><span /></button>
            <div className="top-avatar" aria-hidden="true">DE</div>
          </div>
        </header>

        <div className="content-wrap">
          {error && (
            <div className="error-banner"><AlertTriangle size={18} /><span>{error}</span><button onClick={() => void loadData()}>Spróbuj ponownie</button></div>
          )}

          {(activeView === "dashboard" || activeView === "leads") && (
            <>
              <section className="page-heading">
                <div>
                  <div className="eyebrow"><Sparkles size={14} /> INTELIGENTNY PROSPECTING</div>
                  <h1>{activeView === "dashboard" ? "Firmy z grantami na AI i cyfryzację" : "Baza firm i kontaktów"}</h1>
                  <p>{activeView === "dashboard" ? "Oficjalne źródła grantów, wiarygodne NIP-y i publiczne kontakty w jednym miejscu." : "Filtruj, kwalifikuj i eksportuj rekordy z pełnym śladem pochodzenia danych."}</p>
                </div>
                <div className="heading-actions">
                  <button className="button secondary" onClick={exportCsv}><Download size={17} /> Eksportuj</button>
                  <button className="button primary" onClick={() => setScanModal(true)}><Plus size={17} /> Uruchom skan</button>
                </div>
              </section>

              {activeView === "dashboard" && (
                <DashboardSummary leads={leads} summary={summary} scans={scans} loading={loading} onOpenLeads={() => setActiveView("leads")} onScan={() => setScanModal(true)} />
              )}

              <LeadDatabase
                compact={activeView === "dashboard"}
                leads={filtered}
                allLeads={leads}
                loading={loading}
                search={search}
                stageFilter={stageFilter}
                minScore={minScore}
                selected={selected}
                onSearch={setSearch}
                onStageFilter={setStageFilter}
                onScore={setMinScore}
                onToggle={toggleSelected}
                onToggleAll={() => setSelected(selected.size === filtered.length ? new Set() : new Set(filtered.map((lead) => lead.id)))}
                onOpen={setDrawerLead}
                onExport={exportCsv}
                onOpenAll={() => setActiveView("leads")}
              />
            </>
          )}

          {activeView === "sources" && <SourcesView onImport={() => importRef.current?.click()} />}
          {activeView === "automation" && <AutomationView scans={scans} onScan={() => setScanModal(true)} onImport={() => importRef.current?.click()} />}
          {activeView === "settings" && <SettingsView />}
        </div>
      </main>

      <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={(event) => { const file = event.target.files?.[0]; if (file) void importJson(file); event.target.value = ""; }} />

      {drawerLead && <LeadDrawer lead={drawerLead} onClose={() => setDrawerLead(null)} onUpdate={(values) => void updateLead(drawerLead.id, values)} />}
      {scanModal && <ScanModal running={scanRunning} onClose={() => !scanRunning && setScanModal(false)} onRun={() => void runCordisScan()} onImport={() => { setScanModal(false); importRef.current?.click(); }} />}
      {toast && <div className="toast"><CheckCircle2 size={18} />{toast}</div>}
    </div>
  );
}

function DashboardSummary({ leads, summary, scans, loading, onOpenLeads, onScan }: { leads: Lead[]; summary: { withEmail: number; qualified: number; totalEur: number; avgScore: number }; scans: Scan[]; loading: boolean; onOpenLeads: () => void; onScan: () => void }) {
  const cards = [
    { label: "Firmy w bazie", value: leads.length, note: `${summary.qualified} zakwalifikowanych`, icon: Building2, tone: "blue" },
    { label: "Publiczne e-maile", value: summary.withEmail, note: `${leads.length ? Math.round((summary.withEmail / leads.length) * 100) : 0}% pokrycia bazy`, icon: Mail, tone: "mint" },
    { label: "Granty w EUR", value: new Intl.NumberFormat("pl-PL", { notation: "compact", maximumFractionDigits: 1 }).format(summary.totalEur), note: "Kwoty przypisane firmom", icon: CircleDollarSign, tone: "violet" },
    { label: "Średni lead score", value: `${summary.avgScore}/100`, note: "Dane + dopasowanie", icon: Target, tone: "amber" },
  ];
  const latest = scans[0];
  return (
    <>
      <section className="metric-grid">
        {cards.map((card) => (
          <article className="metric-card" key={card.label}>
            <div className={`metric-icon ${card.tone}`}><card.icon size={19} /></div>
            <span>{card.label}</span>
            <strong>{loading ? "—" : card.value}</strong>
            <small><ArrowUpRight size={13} /> {card.note}</small>
          </article>
        ))}
      </section>

      <section className="overview-grid">
        <article className="panel automation-card">
          <div className="panel-heading"><div><span className="panel-kicker">PIPELINE</span><h2>Automatyzacja danych</h2></div><button className="text-button" onClick={onScan}>Uruchom teraz <ChevronRight size={15} /></button></div>
          <div className="pipeline-row">
            {[
              ["1", "Źródła grantów", "CORDIS + lista FE", "done"],
              ["2", "Dopasowanie", "AI / cyfryzacja", "done"],
              ["3", "Wzbogacanie", "NIP + kontakt", "active"],
              ["4", "Kwalifikacja", "Lead scoring", "queued"],
            ].map(([number, title, subtitle, state], index) => (
              <div className="pipeline-step" key={number}>
                <div className={`step-node ${state}`}>{state === "done" ? <Check size={15} /> : number}</div>
                {index < 3 && <div className={`step-line ${state === "done" ? "filled" : ""}`} />}
                <strong>{title}</strong><span>{subtitle}</span>
              </div>
            ))}
          </div>
          <div className="scan-summary">
            <div className="scan-pulse"><RefreshCw size={16} /></div>
            <div><strong>{latest ? `Ostatni skan: ${latest.source}` : "Gotowe do pierwszego skanu"}</strong><span>{latest?.message ?? "Uruchom synchronizację z oficjalnym API CORDIS."}</span></div>
            <div className="scan-time"><Clock3 size={14} /> {latest ? new Date(latest.startedAt).toLocaleDateString("pl-PL") : "teraz"}</div>
          </div>
        </article>

        <article className="panel quality-card">
          <div className="panel-heading"><div><span className="panel-kicker">JAKOŚĆ BAZY</span><h2>Gotowość kontaktów</h2></div><button className="icon-button" onClick={onOpenLeads} aria-label="Otwórz bazę"><ArrowUpRight size={17} /></button></div>
          <div className="quality-score"><div><strong>{summary.avgScore}</strong><span>/100</span></div><p>średni wynik<br />kwalifikacji</p></div>
          <div className="quality-bars">
            <QualityBar label="NIP znaleziony" value={leads.length ? Math.round((leads.filter((lead) => lead.nip).length / leads.length) * 100) : 0} />
            <QualityBar label="E-mail publiczny" value={leads.length ? Math.round((summary.withEmail / leads.length) * 100) : 0} />
            <QualityBar label="Źródło kwoty" value={leads.length ? 100 : 0} />
          </div>
        </article>
      </section>
    </>
  );
}

function QualityBar({ label, value }: { label: string; value: number }) {
  return <div className="quality-bar"><div><span>{label}</span><strong>{value}%</strong></div><div className="bar-track"><span style={{ width: `${value}%` }} /></div></div>;
}

function LeadDatabase({ compact, leads, allLeads, loading, search, stageFilter, minScore, selected, onSearch, onStageFilter, onScore, onToggle, onToggleAll, onOpen, onExport, onOpenAll }: { compact: boolean; leads: Lead[]; allLeads: Lead[]; loading: boolean; search: string; stageFilter: string; minScore: number; selected: Set<number>; onSearch: (value: string) => void; onStageFilter: (value: string) => void; onScore: (value: number) => void; onToggle: (id: number) => void; onToggleAll: () => void; onOpen: (lead: Lead) => void; onExport: () => void; onOpenAll: () => void }) {
  const displayed = compact ? leads.slice(0, 6) : leads;
  return (
    <section className="panel leads-panel">
      <div className="panel-heading leads-heading">
        <div><span className="panel-kicker">BAZA PROSPEKTÓW</span><h2>Najnowsze firmy <span className="record-count">{allLeads.length}</span></h2></div>
        {compact ? <button className="text-button" onClick={onOpenAll}>Zobacz całą bazę <ChevronRight size={15} /></button> : <button className="button secondary small" onClick={onExport}><Download size={16} /> Eksportuj {selected.size ? `(${selected.size})` : ""}</button>}
      </div>
      <div className="filter-row">
        <label className="search-box"><Search size={17} /><input value={search} onChange={(event) => onSearch(event.target.value)} placeholder="Szukaj firmy, NIP-u, e-maila lub projektu…" aria-label="Szukaj w bazie" />{search && <button onClick={() => onSearch("")} aria-label="Wyczyść wyszukiwanie"><X size={15} /></button>}</label>
        <label className="select-wrap"><Filter size={15} /><select value={stageFilter} onChange={(event) => onStageFilter(event.target.value)} aria-label="Filtr statusu"><option value="wszystkie">Wszystkie statusy</option>{stages.map((stage) => <option value={stage} key={stage}>{stage}</option>)}</select></label>
        {!compact && <label className="score-filter"><span>Score ≥ {minScore}</span><input type="range" min="0" max="90" step="10" value={minScore} onChange={(event) => onScore(Number(event.target.value))} /></label>}
      </div>

      <div className="table-wrap">
        <table className="lead-table">
          <thead><tr><th><input type="checkbox" aria-label="Zaznacz wszystkie" checked={displayed.length > 0 && displayed.every((lead) => selected.has(lead.id))} onChange={onToggleAll} /></th><th>Firma</th><th>Kontakt</th><th>Grant</th><th>Źródło</th><th>Lead score</th><th>Status</th><th /></tr></thead>
          <tbody>
            {loading ? Array.from({ length: 5 }).map((_, index) => <tr className="skeleton-row" key={index}><td colSpan={8}><span /></td></tr>) : displayed.map((lead) => (
              <tr key={lead.id} onClick={() => onOpen(lead)}>
                <td onClick={(event) => event.stopPropagation()}><input type="checkbox" checked={selected.has(lead.id)} onChange={() => onToggle(lead.id)} aria-label={`Zaznacz ${lead.companyName}`} /></td>
                <td><div className="company-cell"><div className="company-logo">{initials(lead.companyName)}</div><div><strong>{lead.companyName}</strong><span>NIP {lead.nip ?? "do ustalenia"} · {lead.region}</span></div></div></td>
                <td><div className={`contact-cell ${lead.email ? "verified" : "missing"}`}>{lead.email ? <><span><Mail size={13} /> {lead.email}</span><small><CheckCircle2 size={12} /> adres publiczny</small></> : <><span><AlertTriangle size={13} /> brak e-maila</span><small>oczekuje na wzbogacenie</small></>}</div></td>
                <td><div className="grant-cell"><strong>{money(lead.grantAmount, lead.currency)}</strong><span>{lead.projectName}</span></div></td>
                <td><a className="source-chip" href={lead.sourceUrl} target="_blank" rel="noreferrer" onClick={(event) => event.stopPropagation()}>{lead.source}<ExternalLink size={12} /></a></td>
                <td><div className="score-cell"><div className={`score-ring ${lead.score >= 90 ? "high" : lead.score >= 75 ? "medium" : "low"}`}>{lead.score}</div><span>{lead.score >= 90 ? "Wysoki" : lead.score >= 75 ? "Dobry" : "Do analizy"}</span></div></td>
                <td><StagePill value={lead.stage} /></td>
                <td><button className="row-arrow" aria-label={`Otwórz ${lead.companyName}`}><ChevronRight size={17} /></button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {!loading && displayed.length === 0 && <div className="empty-state"><Search size={24} /><strong>Brak wyników</strong><span>Zmień filtry lub uruchom nowy skan.</span></div>}
      {!compact && <div className="table-footer"><span>Wyświetlono {displayed.length} z {allLeads.length} rekordów</span><span>Każdy rekord zawiera źródło pochodzenia danych.</span></div>}

      <div className="mobile-lead-list">
        {displayed.map((lead) => <button className="mobile-lead-card" key={lead.id} onClick={() => onOpen(lead)}><div className="mobile-card-top"><div className="company-logo">{initials(lead.companyName)}</div><div><strong>{lead.companyName}</strong><span>{lead.topic}</span></div><div className="score-ring high">{lead.score}</div></div><div className="mobile-card-data"><span><BadgeEuro size={14} />{money(lead.grantAmount, lead.currency)}</span><span className={lead.email ? "has-email" : "no-email"}><Mail size={14} />{lead.email ?? "brak kontaktu"}</span></div><div className="mobile-card-bottom"><StagePill value={lead.stage} /><ChevronRight size={16} /></div></button>)}
      </div>
    </section>
  );
}

function StagePill({ value }: { value: string }) {
  return <span className={`stage-pill stage-${value.replaceAll(" ", "-")}`}><span />{value}</span>;
}

function SourcesView({ onImport }: { onImport: () => void }) {
  return <>
    <section className="page-heading"><div><div className="eyebrow"><Database size={14} /> RESEARCH ŹRÓDEŁ</div><h1>Źródła danych i strategia pozyskania</h1><p>Priorytet mają źródła urzędowe, maszynowe formaty i dane możliwe do zweryfikowania.</p></div><button className="button primary" onClick={onImport}><FileUp size={17} /> Importuj wynik skanera</button></section>
    <section className="source-grid">{sourceCards.map((source) => <article className="panel source-card" key={source.name}><div className="source-top"><div className="source-icon"><Globe2 size={19} /></div><span className="source-status"><span />{source.status}</span></div><div className="source-tag">{source.tag}</div><h2>{source.name}</h2><p>{source.description}</p><div className="source-meta"><div><span>Zasięg</span><strong>{source.coverage}</strong></div><div><span>Dostęp</span><strong>{source.access}</strong></div></div><QualityBar label="Jakość źródła" value={source.quality} /><a href={source.href} target="_blank" rel="noreferrer">Otwórz źródło <ExternalLink size={14} /></a></article>)}</section>
    <section className="two-column-section">
      <article className="panel enrichment-panel"><div className="panel-heading"><div><span className="panel-kicker">WZBOGACANIE</span><h2>Jak pozyskujemy NIP i e-mail</h2></div><Link2 size={20} /></div><div className="enrichment-list">{enrichmentSources.map(([name, desc, tag], index) => <div className="enrichment-item" key={name}><div className="number-badge">{index + 1}</div><div><strong>{name}</strong><span>{desc}</span></div><small>{tag}</small></div>)}</div></article>
      <article className="panel compliance-card"><div className="compliance-icon"><ShieldCheck size={25} /></div><span className="panel-kicker">COMPLIANCE BY DESIGN</span><h2>Kontakt to nie zgoda marketingowa</h2><p>Publiczny adres e-mail może zostać zapisany jako dana kontaktowa, ale automatyzacja nie oznacza prawa do wysyłki informacji handlowej.</p><div className="law-note"><Info size={17} /><span>Art. 398 Prawa komunikacji elektronicznej wymaga uprzedniej zgody abonenta lub użytkownika końcowego na przesyłanie informacji handlowej, w tym marketingu bezpośredniego.</span></div><a href="https://isap.sejm.gov.pl/isap.nsf/download.xsp/WDU20240001221/O/D20241221.pdf" target="_blank" rel="noreferrer">Zobacz podstawę prawną <ExternalLink size={14} /></a></article>
    </section>
  </>;
}

function AutomationView({ scans, onScan, onImport }: { scans: Scan[]; onScan: () => void; onImport: () => void }) {
  return <>
    <section className="page-heading"><div><div className="eyebrow"><Workflow size={14} /> PIPELINE DANYCH</div><h1>Automatyzacje</h1><p>Skanowanie, klasyfikacja, wzbogacanie i kontrola jakości w jednym przepływie.</p></div><div className="heading-actions"><button className="button secondary" onClick={onImport}><FileUp size={17} /> Import JSON</button><button className="button primary" onClick={onScan}><Zap size={17} /> Uruchom skan</button></div></section>
    <section className="automation-layout"><article className="panel flow-panel"><div className="panel-heading"><div><span className="panel-kicker">AKTYWNY WORKFLOW</span><h2>Grant discovery pipeline</h2></div><span className="source-status"><span />Aktywny</span></div><div className="vertical-flow">{[
      [Database, "Pobranie danych", "Centralna lista FE + CORDIS SPARQL", "Źródło"],
      [Sparkles, "Klasyfikacja tematyczna", "AI, ML, automatyzacja, Przemysł 4.0", "Reguły"],
      [Building2, "Identyfikacja firmy", "Normalizacja nazwy + walidacja NIP", "Rejestry"],
      [Mail, "Wzbogacenie kontaktu", "Publiczny e-mail rolowy + źródło strony", "Kontakt"],
      [Target, "Lead scoring", "Kwota, temat, jakość danych, typ podmiotu", "Wynik"],
    ].map(([Icon, title, desc, tag], index) => <div className="flow-step" key={String(title)}><div className="flow-icon"><Icon size={18} /></div><div><strong>{String(title)}</strong><span>{String(desc)}</span></div><small>{String(tag)}</small>{index < 4 && <div className="flow-connector" />}</div>)}</div></article>
    <article className="panel history-panel"><div className="panel-heading"><div><span className="panel-kicker">HISTORIA</span><h2>Ostatnie uruchomienia</h2></div><Clock3 size={19} /></div>{scans.length ? <div className="scan-list">{scans.map((scan) => <div className="scan-item" key={scan.id}><div className={`scan-state ${scan.status === "błąd" ? "failed" : ""}`}>{scan.status === "błąd" ? <AlertTriangle size={16} /> : <Check size={16} />}</div><div><strong>{scan.source}</strong><span>{scan.message ?? "Synchronizacja danych"}</span><small>{new Date(scan.startedAt).toLocaleString("pl-PL")}</small></div><b>{scan.imported}</b></div>)}</div> : <div className="empty-state compact"><Clock3 size={23} /><strong>Brak uruchomień</strong><span>Pierwszy skan pojawi się tutaj.</span></div>}</article></section>
  </>;
}

function SettingsView() {
  const connectors = [
    ["CORDIS SPARQL", "Połączono", true, "Skan AI bez klucza API"],
    ["Fundusze Europejskie", "Gotowe", true, "Import wyniku skanera lokalnego"],
    ["CEIDG API", "Wymaga tokenu", false, "CEIDG_API_TOKEN"],
    ["Brave Search API", "Opcjonalne", false, "BRAVE_SEARCH_API_KEY"],
  ];
  return <>
    <section className="page-heading"><div><div className="eyebrow"><Settings size={14} /> KONFIGURACJA</div><h1>Ustawienia źródeł</h1><p>Kontroluj integracje wykorzystywane do wzbogacania i weryfikacji leadów.</p></div></section>
    <section className="settings-grid"><article className="panel settings-panel"><div className="panel-heading"><div><span className="panel-kicker">INTEGRACJE</span><h2>Połączenia danych</h2></div><Link2 size={19} /></div><div className="connector-list">{connectors.map(([name, status, ready, detail]) => <div className="connector" key={String(name)}><div className={`connector-icon ${ready ? "ready" : ""}`}>{ready ? <Check size={17} /> : <Settings size={17} />}</div><div><strong>{String(name)}</strong><span>{String(detail)}</span></div><small className={ready ? "ready-text" : ""}>{String(status)}</small></div>)}</div></article>
    <article className="panel settings-panel"><div className="panel-heading"><div><span className="panel-kicker">ZASADY</span><h2>Bezpieczeństwo kampanii</h2></div><ShieldCheck size={19} /></div><div className="rule-list"><label><span><strong>Eksport tylko ze źródłem</strong><small>Każdy kontakt zachowuje URL pozyskania.</small></span><input type="checkbox" defaultChecked /></label><label><span><strong>Blokada kontaktów ze sprzeciwem</strong><small>Rekordy ze sprzeciwem nie trafiają do eksportu kampanii.</small></span><input type="checkbox" defaultChecked /></label><label><span><strong>Preferuj skrzynki rolne</strong><small>office@, kontakt@, biuro@ przed adresami osobowymi.</small></span><input type="checkbox" defaultChecked /></label></div></article></section>
  </>;
}

function LeadDrawer({ lead, onClose, onUpdate }: { lead: Lead; onClose: () => void; onUpdate: (values: Partial<Pick<Lead, "stage" | "consentStatus">>) => void }) {
  return <div className="drawer-layer"><button className="drawer-backdrop" aria-label="Zamknij szczegóły" onClick={onClose} /><aside className="lead-drawer" aria-label={`Szczegóły ${lead.companyName}`}><div className="drawer-header"><div className="company-logo large">{initials(lead.companyName)}</div><div><span>Szczegóły leada</span><h2>{lead.companyName}</h2></div><button className="icon-button" onClick={onClose} aria-label="Zamknij"><X size={19} /></button></div><div className="drawer-content"><div className="score-hero"><div className="score-ring high large-score">{lead.score}</div><div><strong>{lead.score >= 90 ? "Lead o wysokim potencjale" : "Lead do dalszej kwalifikacji"}</strong><span>Wynik na podstawie danych źródłowych, kwoty i kompletności kontaktu.</span></div></div>
    <section className="drawer-section"><h3>Dane firmy</h3><div className="detail-grid"><Detail label="NIP" value={lead.nip ?? "Do ustalenia"} copy /><Detail label="Region" value={lead.region} /><Detail label="E-mail" value={lead.email ?? "Brak"} copy={Boolean(lead.email)} /><Detail label="Strona WWW" value={lead.website ?? "Brak"} href={lead.website} /></div></section>
    <section className="drawer-section"><h3>Grant</h3><div className="grant-highlight"><BadgeEuro size={20} /><div><span>Kwota przypisana firmie</span><strong>{money(lead.grantAmount, lead.currency)}</strong></div></div><div className="project-box"><span>{lead.program} · {lead.projectRef}</span><strong>{lead.projectName}</strong><small>{lead.topic}</small></div></section>
    <section className="drawer-section"><h3>Pochodzenie danych</h3><a className="provenance-row" href={lead.sourceUrl} target="_blank" rel="noreferrer"><div className="source-icon small"><Database size={16} /></div><div><strong>Kwota i beneficjent</strong><span>{lead.source}</span></div><ExternalLink size={15} /></a>{lead.emailSourceUrl && <a className="provenance-row" href={lead.emailSourceUrl} target="_blank" rel="noreferrer"><div className="source-icon small"><Globe2 size={16} /></div><div><strong>Publiczny e-mail</strong><span>Witryna firmy</span></div><ExternalLink size={15} /></a>}</section>
    <section className="drawer-section"><h3>Status pracy</h3><div className="drawer-selects"><label>Etap<select value={lead.stage} onChange={(event) => onUpdate({ stage: event.target.value })}>{stages.map((stage) => <option key={stage}>{stage}</option>)}</select></label><label>Status zgody<select value={lead.consentStatus} onChange={(event) => onUpdate({ consentStatus: event.target.value })}><option>niezweryfikowana</option><option>zgoda potwierdzona</option><option>sprzeciw</option><option>brak kontaktu</option></select></label></div><div className="drawer-warning"><AlertTriangle size={17} /><span>Publiczny e-mail nie oznacza zgody na przesyłanie informacji handlowej.</span></div></section>
    </div></aside></div>;
}

function Detail({ label, value, copy, href }: { label: string; value: string; copy?: boolean; href?: string | null }) {
  return <div className="detail-item"><span>{label}</span>{href ? <a href={href} target="_blank" rel="noreferrer">{value}<ExternalLink size={13} /></a> : <strong>{value}</strong>}{copy && <button onClick={() => void navigator.clipboard.writeText(value)} aria-label={`Kopiuj ${label}`}><Copy size={13} /></button>}</div>;
}

function ScanModal({ running, onClose, onRun, onImport }: { running: boolean; onClose: () => void; onRun: () => void; onImport: () => void }) {
  return <div className="modal-layer"><button className="modal-backdrop" aria-label="Zamknij" onClick={onClose} /><div className="scan-modal" role="dialog" aria-modal="true" aria-labelledby="scan-title"><div className="modal-header"><div className="source-icon"><ScanSearch size={20} /></div><div><span>Nowa synchronizacja</span><h2 id="scan-title">Uruchom skan grantów</h2></div><button className="icon-button" onClick={onClose} disabled={running} aria-label="Zamknij"><X size={19} /></button></div><div className="modal-body"><label className="source-option selected"><input type="radio" defaultChecked name="source" /><div className="source-icon small"><Globe2 size={16} /></div><div><strong>CORDIS / EURIO SPARQL</strong><span>Firmy z Polski, projekty sklasyfikowane jako AI, VAT ID i kwota udziału.</span></div><small>Online</small></label><button className="source-option" onClick={onImport}><div className="radio-fake" /><div className="source-icon small"><FileUp size={16} /></div><div><strong>Wynik skanera krajowego</strong><span>Zaimportuj JSON z pełnej listy Funduszy Europejskich 2021–2027.</span></div><small>Import</small></button><div className="scan-config"><div><span>Zakres</span><strong>Firmy komercyjne · Polska</strong></div><div><span>Temat</span><strong>Artificial intelligence</strong></div><div><span>Limit</span><strong>60 rekordów / skan</strong></div></div><div className="modal-note"><ShieldCheck size={17} /><span>Skan zapisze tylko dane publiczne wraz z adresem źródła. Nie wysyła żadnych wiadomości.</span></div></div><div className="modal-footer"><button className="button secondary" onClick={onClose} disabled={running}>Anuluj</button><button className="button primary" onClick={onRun} disabled={running}>{running ? <><RefreshCw className="spin" size={17} /> Skanowanie…</> : <><Zap size={17} /> Uruchom skan</>}</button></div></div></div>;
}
