import { Check } from 'lucide-react';
import { GYM_PLAN_CATALOG, GYM_PLAN_CODES } from '../../backend/src/config/gymPlanCatalog';

const currency = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
});
const count = new Intl.NumberFormat('en-IN');

const planFeatures = {
  starter: [
    'Member directory and status',
    'Check-ins, check-outs, and attendance history',
    'Trainer assignments and assigned-member rosters',
  ],
  growth: [
    'Everything in Starter',
    'Member growth dashboard',
    'Attendance trends and peak-hour analytics',
  ],
  pro: [
    'Everything in Growth',
    'Member retention and repeat visits',
    'Trainer caseload and assignment analytics',
  ],
};

export function GymPricing() {
  return (
    <section id="pricing" className="landing-pricing" aria-labelledby="pricing-title">
      <div className="landing-container">
        <h2 id="pricing-title">Monthly gym plans</h2>
        <p className="landing-pricing-intro">Proposed launch pricing in INR per gym. Plan activation is pending.</p>
        <div className="landing-pricing-grid">
          {GYM_PLAN_CODES.map(code => {
            const plan = GYM_PLAN_CATALOG[code];
            return (
              <article className="landing-plan" key={code}>
                <h3>{plan.name}</h3>
                <p className="landing-plan-price">
                  <strong>{currency.format(plan.monthlyPriceMinor / 100)}</strong> <span>/ month</span>
                </p>
                <p className="landing-plan-capacity">
                  Up to <strong>{count.format(plan.activeMemberLimit)} active members</strong> and <strong>{plan.trainerLimit} trainers</strong>
                </p>
                <ul className="landing-plan-features">
                  {planFeatures[code].map(feature => (
                    <li key={feature}><Check size={17} aria-hidden="true" />{feature}</li>
                  ))}
                </ul>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
