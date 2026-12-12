import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AppRouter } from '../router';

vi.mock('../context/AuthContext', () => {
  throw new Error('The public homepage should render without initializing staff authentication');
});

describe('public homepage', () => {
  it('renders the gym landing page with both sign-in links', () => {
    const page = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/']}><AppRouter /></MemoryRouter>,
    );

    expect(page).toContain('Run your gym.');
    expect(page).toContain('id="features"');
    expect(page).toContain('Trainer assignments');
    expect(page).toContain('id="staff-access"');
    expect(page).toContain('href="/login"');
    expect(page).toContain('href="/member/login"');
  });

  it('shows the three monthly per-gym plans and their capacity and feature differences', () => {
    const page = renderToStaticMarkup(
      <MemoryRouter initialEntries={['/']}><AppRouter /></MemoryRouter>,
    );

    expect(page).toContain('href="#pricing"');
    expect(page).toContain('Proposed launch pricing in INR per gym. Plan activation is pending.');
    const cards = [...page.matchAll(/<article class="landing-plan">([\s\S]*?)<\/article>/g)]
      .map(([, contents]) => contents);
    expect(cards).toHaveLength(3);
    expect(cards[0]).toMatch(/Starter.*₹999.*150 active members.*2 trainers.*attendance history/);
    expect(cards[1]).toMatch(/Growth.*₹1,999.*500 active members.*8 trainers.*Member growth dashboard/);
    expect(cards[2]).toMatch(/Pro.*₹3,499.*1,500 active members.*20 trainers.*Trainer caseload/);
  });
});
