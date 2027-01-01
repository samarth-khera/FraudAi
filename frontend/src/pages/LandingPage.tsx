import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight, BarChart3, CheckCircle2, ChevronRight, ChevronDown,
  CircleHelp, FileCheck2, FileSearch, GitBranch, Menu,
  ShieldCheck, Users, X, Network, Search, Wallet, ClipboardList, Layers,
} from 'lucide-react';
import './LandingPage.css';
import analystPhoto from './landing-analyst.jpg';

const sample = '/cases/FS-2001';

const benefits = [
  { title: 'Follow the money', text: 'Trace connected transfers upstream and downstream to see where reported funds may have moved.', to: '/tools/fund-flow' },
  { title: 'Understand the evidence', text: 'Separate recorded facts from model signals and possible interpretations, with explanations for every assessment.', to: '/investigate' },
  { title: 'Keep a review record', text: 'Save verified investigations, record decisions and revisit the evidence without losing the original context.', to: '/cases' },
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

const teamViews = [
  { name: 'Fraud analysts', heading: 'Review reported transactions', bullets: ['Explore reported transfers and connected accounts', 'Inspect model signals alongside observed facts', 'Document the reasoning behind a decision'], to: '/investigate', action: 'Start a review' },
  { name: 'Investigators', heading: 'Follow the fund trail', bullets: ['Trace upstream and downstream transfers', 'Inspect account connections', 'Review the limits of the available records'], to: '/tools/fund-flow', action: 'Explore the trail' },
  { name: 'Risk teams', heading: 'Understand model behaviour', bullets: ['Compare model evaluation results', 'Review risk signals in context', 'Keep human judgement in the loop'], to: '/tools/model', action: 'View model performance' },
  { name: 'Case reviewers', heading: 'Keep investigations reproducible', bullets: ['Revisit saved investigations', 'Inspect the evidence snapshot', 'Record human review decisions'], to: '/cases', action: 'Browse saved cases' },
] as const;

function HeroPreview() {
  return <div className="fs-hero-illustration" aria-label="Illustrative investigation canvas">
    <div className="fs-canvas-toolbar"><span><ShieldCheck size={15} /> FraudShield</span><span>Investigation workspace</span><span className="fs-canvas-share">Review</span></div>
    <div className="fs-canvas">
      <div className="fs-canvas-tools"><Search size={15}/><GitBranch size={15}/><Layers size={15}/><ClipboardList size={15}/><FileSearch size={15}/></div>
      <div className="fs-canvas-flow"><FlowPreview compact /></div>
      <div className="fs-canvas-sticky fs-sticky-yellow">Reported transfer<br/><strong>Start with the evidence</strong></div>
      <div className="fs-canvas-sticky fs-sticky-lilac">Model signal<br/><strong>Review context</strong></div>
      <div className="fs-canvas-sticky fs-sticky-pink">Unknown<br/><strong>Purpose of payment</strong></div>
      <div className="fs-canvas-sticky fs-sticky-green">Observed<br/><strong>Ledger record</strong></div>
      <span className="fs-cursor fs-cursor-one">↖ Analyst</span><span className="fs-cursor fs-cursor-two">↖ Reviewer</span>
    </div>
    <div className="fs-canvas-bottom"><div><img src={analystPhoto} alt="" /><span>Review</span></div><div><BarChart3 size={28}/><span>Model insights</span></div><div><GitBranch size={28}/><span>Fund trail</span></div><div><FileCheck2 size={28}/><span>Case record</span></div></div>
  </div>;
}

function DeviceCollage() {
  return <div className="fs-device-art" aria-label="Illustrative investigation on multiple screens">
    <div className="fs-device-photo"><img src={analystPhoto} alt="Analyst working on a laptop" loading="lazy"/></div>
    <div className="fs-device-orange"><div className="fs-phone"><div className="fs-device-title"><ShieldCheck size={15}/> FraudShield</div><div className="fs-phone-card">Case review<br/><strong>Reported transfer</strong></div><div className="fs-phone-line"/><div className="fs-phone-line"/><div className="fs-phone-card fs-phone-blue">Evidence<br/><strong>Recorded facts</strong></div><div className="fs-phone-line"/><div className="fs-phone-line"/></div></div>
    <div className="fs-device-tan"><div className="fs-tablet"><div className="fs-device-title"><ShieldCheck size={14}/> Fund trail</div><div className="fs-tablet-grid"><span>Origin</span><span>Account</span><span>Transfer</span><span>Review</span><span>Evidence</span><span>Case</span></div><div className="fs-phone-line"/><div className="fs-phone-line"/></div></div>
    <div className="fs-device-icons"><span><Search size={20}/></span><span><FileCheck2 size={20}/></span><span><ShieldCheck size={20}/></span></div>
  </div>;
}

function OrbitPreview() {
  return <div className="fs-integration-art" aria-label="Connected fraud investigation tools">
    <div className="fs-orbit-ring fs-ring-one"/><div className="fs-orbit-ring fs-ring-two"/>
    <div className="fs-orbit-center"><EvidencePreview/></div>
    {[Search, GitBranch, BarChart3, Wallet, FileSearch, ShieldCheck, ClipboardList, Network].map((Icon,i) => <span className={'fs-orbit-app fs-app-'+i} key={i}><Icon size={25}/></span>)}
  </div>;
}

const principles = [
  ['Facts', 'Recorded evidence before interpretations'],
  ['AI', 'Model signals to support investigation'],
  ['Human', 'Human-led review and decisions'],
  ['Trace', 'Upstream and downstream fund paths'],
  ['Audit', 'Review history and case snapshots'],
  ['Demo', 'Synthetic demonstration records'],
] as const;

const useCases = [
  { icon: Search, title: 'Fraud detection', text: 'Trace reported transfers and inspect suspicious account connections without treating a risk score as proof.', to:'/investigate', action:'Investigate a transfer' },
  { icon: BarChart3, title: 'Risk intelligence', text: 'Explore model evaluation, risk signals and their limitations in the model insights workspace.', to:'/tools/model', action:'Explore model insights' },
  { icon: ClipboardList, title: 'Case review', text: 'Keep evidence, findings and a review history together so cases can be revisited and understood.', to:'/cases', action:'View case workspace' },
] as const;

export function LandingPage() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [view, setView] = useState(0);
  const [team, setTeam] = useState(0);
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
  const activeTeam = teamViews[team];
  const closeMenu = () => setMenuOpen(false);
  return (
    <div className="fs-landing" ref={landing}>
      <a href="#landing-main" className="fs-skip">Skip to content</a>
      <header className="fs-header">
        <div className="fs-nav-wrap">
          <Brand />
          <button type="button" className="fs-menu" aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen} aria-controls="landing-nav" onClick={() => setMenuOpen(!menuOpen)}>{menuOpen ? <X size={24} /> : <Menu size={24} />}</button>
          <nav id="landing-nav" aria-label="Landing navigation" className={'fs-nav '+(menuOpen ? 'fs-nav-open' : '')}>
            <a href="#capabilities" onClick={closeMenu}>Product <ChevronDown size={13}/></a>
            <a href="#workflow" onClick={closeMenu}>Solutions <ChevronDown size={13}/></a>
            <a href="#teams" onClick={closeMenu}>Resources <ChevronDown size={13}/></a>
            <Link to="/tools/model" onClick={closeMenu}>Model performance</Link>
            <div className="fs-nav-right"><Link to="/overview" onClick={closeMenu}>Overview</Link><Link to="/cases" onClick={closeMenu}>Cases</Link><Link to="/investigate" className="fs-nav-cta" onClick={closeMenu}>Start investigating <ArrowRight size={16}/></Link></div>
          </nav>
        </div>
      </header>
      <main id="landing-main">
        <section className="fs-hero fs-container">
          <div className="fs-hero-copy" data-landing-reveal>
            <h1>Follow the money.<br/>Find the evidence.</h1>
            <p className="fs-lead">FraudShield AI is your visual investigation platform to trace, analyse, and understand financial transactions — together with the evidence.</p>
            <div className="fs-hero-actions"><Action to={sample} secondary>Open sample case</Action><Action to="/investigate">Start an investigation</Action></div>
            <p className="fs-hero-foot">Synthetic demonstration data · Human-led decisions</p>
            <div className="fs-hero-proof"><div><CheckCircle2 size={22}/><span><strong>Evidence first</strong><small>Review before deciding</small></span></div><div><ShieldCheck size={23}/><span><strong>Human-led</strong><small>AI-assisted review</small></span></div></div>
          </div>
          <HeroPreview/>
        </section>

        <section className="fs-capability-strip fs-container"><p>One workspace for financial investigations</p><div className="fs-strip-inner">{[[GitBranch,'Fund flow'],[Search,'Investigation'],[BarChart3,'Risk intelligence'],[FileCheck2,'Case review'],[ShieldCheck,'Audit']].map(([Icon,label])=>{const Item=Icon as typeof GitBranch; return <span key={String(label)}><Item size={31}/>{String(label)}</span>})}</div></section>

        <section id="capabilities" className="fs-section fs-container fs-benefit-section" data-landing-reveal>
          <div className="fs-section-heading"><h2>Investigate without<br/>constraints</h2><span className="fs-heading-mark" aria-hidden="true"/></div>
          <div className="fs-benefits">{benefits.map(({title,text,to})=><article key={title}><h3>{title}</h3><p>{text} <Link to={to}>Learn more.</Link></p></article>)}</div>
          <div className="fs-center-action"><Action to="/investigate">Explore FraudShield</Action></div>
        </section>

        <section className="fs-container fs-feature-row" data-landing-reveal>
          <div className="fs-feature-copy"><h2>Investigate wherever you work</h2><p>See reported transactions, connected accounts and review progress in one place. Explore the evidence from a desktop or a smaller screen, without losing the context.</p><Link className="fs-text-link" to="/overview">Learn more <ArrowRight size={18}/></Link></div>
          <DeviceCollage/>
        </section>
        <section className="fs-container fs-feature-row fs-feature-reverse" data-landing-reveal>
          <OrbitPreview/>
          <div className="fs-feature-copy"><h2>Connect your tools,<br/>close your tabs</h2><p>From tracing funds to understanding a risk signal, FraudShield brings the tools you need into one investigation workspace.</p><Link className="fs-text-link" to="/tools">Learn more <ArrowRight size={18}/></Link></div>
        </section>
        <section className="fs-container fs-report-wrap" data-landing-reveal>
          <div className="fs-report"><div className="fs-report-art"><span className="fs-report-sun"/><div className="fs-report-paper"><ShieldCheck size={52}/><strong>Evidence<br/>first.</strong><div/><div/><div/></div><div className="fs-report-mini"><GitBranch size={42}/></div><span className="fs-report-mark"><BarChart3 size={34}/></span></div><div className="fs-report-copy"><h3>The investigation</h3><p>How does FraudShield help you follow the evidence?</p><Action to={sample}>View the sample</Action></div></div>
        </section>

        <section id="workflow" className="fs-section fs-container fs-workflow" data-landing-reveal>
          <h2>Built for the way you investigate</h2>
          <div className="fs-view-controls" aria-label="Workspace preview">{views.map(({name},index)=><button type="button" aria-pressed={view===index} key={name} onClick={()=>setView(index)}>{name}</button>)}</div>
          <div className="fs-view-panel"><div className="fs-view-copy"><h3>{activeView.title}</h3><p>{activeView.description}</p><Link className="fs-text-link" to={activeView.to}>{activeView.action} <ArrowRight size={18}/></Link></div><div className="fs-view-art fs-product-stage" key={view}><div className="fs-product-window"><div className="fs-product-header"><ShieldCheck size={18}/> FraudShield <span>Workspace preview</span></div>{view===0?<FlowPreview/>:view===1?<EvidencePreview/>:<CasePreview/>}<div className="fs-product-notes"><span>Recorded evidence</span><span>Review context</span><span>Next steps</span></div></div></div></div>
        </section>

        <section id="teams" className="fs-section fs-container fs-workflow" data-landing-reveal>
          <h2>Built for all kinds of teams</h2>
          <div className="fs-view-controls" aria-label="Team preview">{teamViews.map(({name},index)=><button type="button" aria-pressed={team===index} key={name} onClick={()=>setTeam(index)}>{name}</button>)}</div>
          <div className="fs-view-panel"><div className="fs-view-copy"><h3>{activeTeam.heading}</h3><ul className="fs-check-list">{activeTeam.bullets.map(x=><li key={x}><CheckCircle2 size={19}/>{x}</li>)}</ul><Link className="fs-text-link" to={activeTeam.to}>{activeTeam.action} <ArrowRight size={18}/></Link><p className="fs-tool-caption">Connect your investigation tools</p><div className="fs-tool-icons"><GitBranch/><FileSearch/><BarChart3/><ShieldCheck/></div></div><div className="fs-view-art fs-team-stage" key={team}><div className="fs-team-window"><div className="fs-product-header"><ShieldCheck size={18}/> FraudShield <span>Team workspace</span></div><div className="fs-team-cards"><div><small>Case review</small><strong>FS-2001</strong><span>Illustrative</span></div><div><small>Evidence</small><strong>Review context</strong><span>Human-led</span></div></div>{team===1?<FlowPreview compact/>:team===3?<CasePreview/>:<EvidencePreview/>}</div></div></div>
        </section>

        <section className="fs-trust" data-landing-reveal><div className="fs-container fs-trust-inner"><h2>Why evidence-led<br/>investigation matters</h2><Link to="/tools/model">Explore how the models work</Link><div className="fs-trust-grid">{principles.map(([title,body])=><div key={title}><strong>{title}</strong><p>{body}</p></div>)}</div></div></section>

        <section className="fs-container fs-stories fs-section" data-landing-reveal><h2>Designed for the people behind the review</h2><div className="fs-center-action"><Action to="/overview" secondary>Explore the workspace</Action></div><div className="fs-story-grid">{useCases.map(({icon:Icon,title,text,to,action})=><article key={title}><div className="fs-story-title"><Icon size={29}/><h3>{title}</h3></div><p>{text}</p><Link className="fs-text-link" to={to}>{action} <ArrowRight size={16}/></Link></article>)}</div></section>

        <section className="fs-container fs-final-wrap" data-landing-reveal><div className="fs-final"><h2>Ready to follow the trail?</h2><p>Start with a synthetic account or explore a prepared sample case.</p><Action to="/investigate">Start investigating</Action></div></section>
      </main>
      <footer className="fs-footer"><div className="fs-container fs-footer-inner"><div><h3>Product</h3><Link to="/overview">Overview</Link><Link to="/investigate">Investigate</Link><Link to="/cases">Cases</Link><Link to="/tools">Tools</Link></div><div><h3>Solutions</h3><Link to="/tools/fund-flow">Fund-flow explorer</Link><Link to="/tools/accounts">Accounts</Link><Link to="/tools/model">Model insights</Link><Link to="/tools/audit">Audit log</Link></div><div><h3>Resources</h3><a href="#capabilities">Capabilities</a><a href="#workflow">Workflow</a><a href="#teams">Teams</a><Link to={sample}>Sample investigation</Link></div><div><h3>Investigation</h3><Link to="/investigate">Start a review</Link><Link to="/cases">Saved cases</Link><Link to="/tools/model">Model performance</Link></div><div><h3>About the demo</h3><p>Synthetic records only. Investigation support, not an automated decision system.</p></div></div><div className="fs-container fs-footer-bottom"><Brand/><span>© FraudShield AI</span><span>Evidence · Transparency · Human judgement</span></div></footer>
    </div>
  );
}
