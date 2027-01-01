import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowDown, ArrowRight, ArrowUpRight, BarChart3, CheckCircle2, ChevronRight,
  CircleHelp, FileCheck2, FileSearch, GitBranch, LayoutDashboard, Menu,
  ShieldCheck, Users, X,
} from 'lucide-react';
import './LandingPage.css';

const sample = '/cases/FS-2001';

const benefits = [
  { icon: GitBranch, title: 'Follow the money', text: 'Trace connected transfers upstream and downstream to see where reported funds may have moved.' },
  { icon: FileSearch, title: 'Understand the evidence', text: 'Separate recorded facts from model signals and possible interpretations, with explanations for every assessment.' },
  { icon: FileCheck2, title: 'Keep a review record', text: 'Save verified investigations, record decisions and revisit the evidence without losing the original context.' },
];

const views = [
  { name: 'Trace transfers', icon: GitBranch, title: 'See the path, not just the payment.', description: 'Explore the connections around a reported transfer, then inspect the records behind each step.', to: '/tools/fund-flow', action: 'Explore fund flow' },
  { name: 'Review evidence', icon: FileSearch, title: 'Know what a risk signal means.', description: 'Review factors, recorded facts and uncertainties together. A model score is a reason to investigate, never a conclusion.', to: '/investigate', action: 'Start an investigation' },
  { name: 'Manage cases', icon: FileCheck2, title: 'Make the investigation reproducible.', description: 'Return to saved cases, view the investigation snapshot and keep an audit trail of human review decisions.', to: '/cases', action: 'Open investigations' },
] as const;

function Brand() {
  return <Link to="/" className="fs-brand" aria-label="FraudShield AI home"><span className="fs-brand-icon"><ShieldCheck size={23} strokeWidth={2.2} /></span><span>FraudShield<span className="fs-brand-ai"> AI</span></span></Link>;
}

function Action({ to, children, secondary = false }: { to: string; children: React.ReactNode; secondary?: boolean }) {
  return <Link to={to} className={secondary ? 'fs-action fs-action-secondary' : 'fs-action fs-action-primary'}>{children}<ArrowRight size={17} aria-hidden="true" /></Link>;
}

function FlowPreview({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`fs-flow-preview ${compact ? 'fs-flow-compact' : ''}`} aria-label="Illustrative fund flow showing a reported transfer, connected account, and two downstream accounts">
      <div className="fs-preview-top"><span><span className="fs-dot" /> Fund trail</span><span className="fs-preview-tag">Illustrative</span></div>
      <div className="fs-flow-grid">
        <div className="fs-flow-node fs-flow-origin"><span className="fs-node-icon"><Users size={17} /></span><strong>Reporting account</strong><small>Reported transfer</small></div>
        <div className="fs-flow-connector"><span /><ArrowRight size={17} /></div>
        <div className="fs-flow-node fs-flow-middle"><span className="fs-node-icon"><GitBranch size={17} /></span><strong>Connected account</strong><small>Review context</small></div>
        <div className="fs-flow-branch"><i /><i /></div>
        <div className="fs-flow-end"><div className="fs-flow-node"><strong>Account A</strong><small>Recorded transfer</small></div><div className="fs-flow-node"><strong>Account B</strong><small>Recorded transfer</small></div></div>
      </div>
      <div className="fs-flow-note"><CircleHelp size={15} /><span>Receiving funds alone does not imply wrongdoing.</span></div>
    </div>
  );
}

function EvidencePreview() {
  return <div className="fs-evidence-preview">
    <div className="fs-preview-top"><span><span className="fs-dot" /> Evidence review</span><span className="fs-preview-tag">Illustrative</span></div>
    <div className="fs-evidence-row"><span className="fs-evidence-icon fs-evidence-record"><CheckCircle2 size={20} /></span><div><strong>Recorded fact</strong><small>Transfer exists in the ledger</small></div><span className="fs-evidence-label">Observed</span></div>
    <div className="fs-evidence-row"><span className="fs-evidence-icon fs-evidence-model"><BarChart3 size={20} /></span><div><strong>Model signal</strong><small>Account behaviour warrants review</small></div><span className="fs-evidence-label">Advisory</span></div>
    <div className="fs-evidence-row"><span className="fs-evidence-icon fs-evidence-unknown"><CircleHelp size={20} /></span><div><strong>Unknown context</strong><small>Reason for payment not established</small></div><span className="fs-evidence-label">Unverified</span></div>
  </div>;
}

function CasePreview() {
  return <div className="fs-evidence-preview">
    <div className="fs-preview-top"><span><span className="fs-dot" /> Case workspace</span><span className="fs-preview-tag">Illustrative</span></div>
    {['Review reported transfer', 'Inspect connected accounts', 'Record a human decision'].map((label, i) => <div className="fs-evidence-row" key={label}><span className="fs-evidence-icon fs-evidence-record"><span>{i + 1}</span></span><div><strong>{label}</strong><small>{['Compare report and ledger', 'Read evidence and limitations', 'Preserve review history'][i]}</small></div><ChevronRight size={18} className="fs-muted" /></div>)}
  </div>;
}

function HeroPreview() {
  return <div className="fs-hero-illustration">
    <div className="fs-orbit fs-orbit-one" /><div className="fs-orbit fs-orbit-two" />
    <div className="fs-board">
      <div className="fs-board-bar"><span><span className="fs-board-logo"><ShieldCheck size={15} /></span> Investigation workspace</span><span className="fs-preview-tag">Demo preview</span></div>
      <div className="fs-board-content">
        <div className="fs-board-side"><LayoutDashboard size={19} /><GitBranch size={19} className="fs-side-active" /><Users size={19} /><FileCheck2 size={19} /></div>
        <div className="fs-board-main"><div className="fs-board-heading"><div><small>Case investigation</small><strong>Follow the reported transfer</strong></div><span className="fs-board-pill">For review</span></div><FlowPreview compact /><div className="fs-board-bottom"><div><span className="fs-mini-icon"><FileSearch size={15} /></span><strong>Recorded evidence</strong><small>Inspect underlying records</small></div><div><span className="fs-mini-icon"><ShieldCheck size={15} /></span><strong>Human review</strong><small>Decisions stay with you</small></div></div></div>
      </div>
    </div>
    <div className="fs-floating-note"><span><CheckCircle2 size={21} /></span><div><strong>Evidence, not assumptions</strong><small>Investigate before deciding</small></div></div>
  </div>;
}

export function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [view, setView] = useState(0);
  const landing = useRef<HTMLDivElement>(null);
  useEffect(() => {
    document.title = 'FraudShield AI — Follow the money. Find the evidence.';
    window.scrollTo?.({ top: 0 });
    if (!('IntersectionObserver' in window) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) if (entry.isIntersecting) {
        entry.target.classList.add('fs-entered');
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.13 });
    landing.current?.querySelectorAll('[data-landing-reveal]').forEach((node) => observer.observe(node));
    return () => observer.disconnect();
  }, []);

  const activeView = views[view];
  return (
    <div className="fs-landing" ref={landing}>
      <a href="#landing-main" className="fs-skip">Skip to content</a>
      <header className="fs-header">
        <div className="fs-nav-wrap">
          <Brand />
          <button type="button" className="fs-menu" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} aria-controls="landing-nav" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={24} /> : <Menu size={24} />}</button>
          <nav id="landing-nav" aria-label="Landing navigation" className={`fs-nav ${menuOpen ? 'fs-nav-open' : ''}`}>
            <a href="#capabilities" onClick={() => setMenuOpen(false)}>Capabilities</a>
            <a href="#workflow" onClick={() => setMenuOpen(false)}>How it works</a>
            <Link to="/tools/model" onClick={() => setMenuOpen(false)}>Model performance</Link>
            <Link to="/overview" className="fs-nav-workspace" onClick={() => setMenuOpen(false)}>Overview <ArrowUpRight size={14} /></Link>
            <Link to="/investigate" className="fs-nav-cta" onClick={() => setMenuOpen(false)}>Start investigating <ArrowRight size={16} /></Link>
          </nav>
        </div>
      </header>
      <main id="landing-main">
        <section className="fs-hero fs-container">
          <div className="fs-hero-copy" data-landing-reveal>
            <p className="fs-eyebrow"><span /> AI-assisted financial investigations</p>
            <h1>Follow the money.<br />Find the <em>evidence.</em></h1>
            <p className="fs-lead">FraudShield AI helps you trace reported transfers, understand account behaviour and make informed review decisions — without assuming guilt.</p>
            <div className="fs-hero-actions"><Action to="/investigate">Start an investigation</Action><Action to={sample} secondary>Open sample case</Action></div>
            <p className="fs-hero-foot"><ShieldCheck size={16} /> Synthetic demonstration data · Human-led decisions</p>
          </div>
          <HeroPreview />
          <a href="#capabilities" className="fs-scroll-link" aria-label="Explore capabilities"><ArrowDown size={18} /></a>
        </section>
        <div className="fs-capability-strip"><div className="fs-container fs-strip-inner"><span>Built for evidence-led investigation</span><span><GitBranch size={21} /> Fund tracing</span><span><BarChart3 size={21} /> Risk intelligence</span><span><FileCheck2 size={21} /> Case review</span></div></div>
        <section id="capabilities" className="fs-section fs-container">
          <div className="fs-section-heading" data-landing-reveal><p className="fs-eyebrow">The investigation workspace</p><h2>From reported transfer<br />to a clearer picture.</h2><p>One place to follow funds, inspect the evidence and decide what deserves closer attention.</p></div>
          <div className="fs-benefits" data-landing-reveal>{benefits.map(({ icon: Icon, title, text }) => <article key={title}><span className="fs-feature-icon"><Icon size={27} /></span><h3>{title}</h3><p>{text}</p></article>)}</div>
        </section>
        <section className="fs-showcase-envelope">
          <div className="fs-container fs-feature-row" data-landing-reveal>
            <div className="fs-feature-copy"><p className="fs-eyebrow">Fund intelligence</p><h2>Understand where the money goes.</h2><p>Move beyond a single transaction. Explore downstream and upstream connections, inspect the recorded transfers and see where the trail ends.</p><Link className="fs-text-link" to="/tools/fund-flow">Explore fund flow <ArrowRight size={18} /></Link></div>
            <div className="fs-art-stage fs-art-flow"><FlowPreview /></div>
          </div>
          <div className="fs-container fs-feature-row fs-feature-reverse" data-landing-reveal>
            <div className="fs-art-stage fs-art-evidence"><EvidencePreview /></div>
            <div className="fs-feature-copy"><p className="fs-eyebrow">Explainable intelligence</p><h2>Look closer before drawing conclusions.</h2><p>Models surface behaviour worth examining. FraudShield makes the distinction between records, risk signals and unknowns clear, so no risk score becomes a verdict.</p><Link className="fs-text-link" to="/tools/model">See model performance <ArrowRight size={18} /></Link></div>
          </div>
        </section>
        <section id="workflow" className="fs-section fs-container fs-workflow">
          <div className="fs-section-heading" data-landing-reveal><p className="fs-eyebrow">Your investigation, in context</p><h2>Work the way you investigate.</h2><p>Switch between tools without losing the purpose of your review.</p></div>
          <div className="fs-view-controls" aria-label="Workspace preview">
            {views.map(({ name, icon: Icon }, index) => <button type="button" aria-pressed={view === index} key={name} onClick={() => setView(index)}><Icon size={19} /> {name}</button>)}
          </div>
          <div className="fs-view-panel" data-landing-reveal>
            <div className="fs-view-copy"><h3>{activeView.title}</h3><p>{activeView.description}</p><Link className="fs-text-link" to={activeView.to}>{activeView.action} <ArrowRight size={18} /></Link></div>
            <div className="fs-view-art" key={view}>{view === 0 ? <FlowPreview /> : view === 1 ? <EvidencePreview /> : <CasePreview />}</div>
          </div>
        </section>
        <section className="fs-trust"><div className="fs-container fs-trust-inner" data-landing-reveal>
          <div><span className="fs-trust-icon"><ShieldCheck size={30} /></span><h2>Intelligence you can question.</h2><p>Designed to support investigators, not replace them.</p></div>
          <div className="fs-trust-grid"><div><strong>Evidence first</strong><p>Recorded transactions are separated from possible interpretations.</p></div><div><strong>Human review</strong><p>No account is automatically frozen or declared fraudulent.</p></div><div><strong>Synthetic data</strong><p>Demo results are not proof of real-world model accuracy.</p></div></div>
        </div></section>
        <section className="fs-container fs-final" data-landing-reveal><div><h2>Ready to follow the trail?</h2><p>Start with a synthetic account or explore the prepared sample case.</p></div><div className="fs-hero-actions"><Action to="/investigate">Start investigating</Action><Action to={sample} secondary>View sample case</Action></div></section>
      </main>
      <footer className="fs-footer"><div className="fs-container fs-footer-inner"><div><Brand /><p>AI-assisted financial investigations.<br />Built for evidence, transparency and human judgement.</p></div><div><h3>Workspace</h3><Link to="/overview">Overview</Link><Link to="/investigate">Investigate</Link><Link to="/cases">Cases</Link></div><div><h3>Reference</h3><Link to="/tools/accounts">Accounts</Link><Link to="/tools/fund-flow">Fund-flow explorer</Link><Link to="/tools/model">Model performance</Link><Link to="/tools/audit">Audit log</Link></div><div><h3>About the demo</h3><p>Synthetic records only. No real customer data is used.</p></div></div><div className="fs-container fs-footer-bottom"><span>FraudShield AI</span><span>Investigation support, not an automated decision system.</span></div></footer>
    </div>
  );
}
