import { Building2, CalendarCheck2, ClipboardList, UserRoundCheck, UsersRound } from 'lucide-react';
import { Link } from 'react-router-dom';
import { GymPricing } from './GymPricing';
import './landing.css';

const features = [
  {
    title: 'Member records',
    description: 'Find members, review their status, and see recent activity from one roster.',
    Icon: UsersRound,
  },
  {
    title: 'Attendance',
    description: 'Record check-ins and check-outs, see who’s on the floor, and review attendance history.',
    Icon: CalendarCheck2,
  },
  {
    title: 'Trainer assignments',
    description: 'Assign members to trainers and see how work is distributed across your team.',
    Icon: UserRoundCheck,
  },
];

export function LandingPage() {
  return (
    <div className="landing">
      <header className="landing-header">
        <div className="landing-container landing-header-inner">
          <Link className="landing-brand" to="/" aria-label="STRIVA home">
            <span className="landing-brand-icon"><Building2 aria-hidden="true" size={19} /></span>
            STRIVA
          </Link>
          <nav className="landing-nav" aria-label="Main navigation">
            <a className="landing-nav-desktop" href="#features">Features</a>
            <a className="landing-nav-pricing" href="#pricing">Pricing</a>
            <a className="landing-nav-desktop" href="#staff-access">Sign in</a>
          </nav>
          <Link className="landing-button landing-button-outline" to="/member/login">Member sign-in</Link>
        </div>
      </header>

      <main>
        <section className="landing-container landing-hero" aria-labelledby="landing-title">
          <div className="landing-hero-copy">
            <p className="landing-label">Gym management software</p>
            <h1 id="landing-title">Run your gym.<br /><span>Keep your team in sync.</span></h1>
            <p className="landing-intro">
              Manage member records, trainer assignments, and attendance. Members can check their own records and plans online.
            </p>
            <div className="landing-actions">
              <Link className="landing-button landing-button-primary" to="/login">Gym Owner sign-in</Link>
              <Link className="landing-button landing-button-plain" to="/member/login">Member sign-in</Link>
            </div>
          </div>

          <div className="landing-visual">
            <img
              className="landing-hero-image"
              src="/gym-floor-hero.jpg"
              alt=""
              fetchPriority="high"
            />
            <div className="landing-preview" aria-label="Attendance workspace example">
              <div className="landing-preview-header">
                <span className="landing-preview-icon"><ClipboardList size={22} aria-hidden="true" /></span>
                <div>
                  <p className="landing-preview-label">Workspace example</p>
                  <p className="landing-preview-title">Today’s attendance</p>
                </div>
              </div>
              <ul className="landing-preview-list">
                <li><span>Maya Patel</span><span>Checked in</span></li>
                <li><span>Alex Rivera</span><span>Checked out</span></li>
              </ul>
            </div>
          </div>
        </section>

        <section id="features" className="landing-features" aria-labelledby="features-title">
          <div className="landing-container">
            <h2 id="features-title">Tools for daily gym operations</h2>
            <div className="landing-feature-grid">
              {features.map(({ title, description, Icon }) => (
                <article className="landing-feature" key={title}>
                  <Icon size={26} aria-hidden="true" />
                  <div><h3>{title}</h3><p>{description}</p></div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <GymPricing />

        <section id="staff-access" className="landing-container landing-access" aria-labelledby="access-title">
          <div>
            <h2 id="access-title">Your STRIVA workspace</h2>
            <Link className="landing-button landing-button-primary" to="/login">Gym Owner sign-in</Link>
            <Link className="landing-button landing-button-plain" to="/member/login">Member sign-in</Link>
          </div>
          <dl className="landing-roles">
            <div>
              <dt>Gym owners</dt>
              <dd>Oversee member records, trainers, attendance, and gym analytics.</dd>
            </div>
            <div>
              <dt>Gym members</dt>
              <dd>View your membership, dues, visits, and workout and diet plans.</dd>
            </div>
          </dl>
        </section>
      </main>

      <footer className="landing-footer">
        <div className="landing-container landing-footer-inner">
          <Link className="landing-brand" to="/" aria-label="STRIVA home">STRIVA</Link>
          <a href="#landing-title">Back to top</a>
        </div>
      </footer>
    </div>
  );
}
