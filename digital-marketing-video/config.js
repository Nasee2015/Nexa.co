// Customize your 2D Digital Marketing Promo Video here, then run: npm run render
window.VIDEO_CONFIG = {
  width: 1080,
  height: 1920,
  fps: 30,
  duration: 30, // seconds

  // Brand & Copy (edit freely!)
  eyebrowHook: 'DIGITAL MARKETING',
  hookLines: ['STILL', 'INVISIBLE', 'ONLINE?'],
  hookSearchText: 'best agency near me',
  hookSubtext: 'Your audience is searching right now.',

  promiseLines: ['GROW YOUR', 'BUSINESS', 'ONLINE'],
  promiseBadges: [
    { value: '+312%', label: 'Organic Reach', color: '#10B981' },
    { value: '4.9 ★', label: 'Client Rating', color: '#F59E0B' },
    { value: '+148', label: 'New Leads / Mo', color: '#FF5A36' },
  ],

  servicesEyebrow: 'WHAT WE DO',
  servicesTitle: ['EVERY CHANNEL.', 'ONE GROWTH ENGINE.'],
  services: [
    { id: 'seo', title: 'SEO & Search', subtitle: 'Rank #1 on Google', accent: '#10B981' },
    { id: 'social', title: 'Social Media', subtitle: 'Scroll-Stopping Content', accent: '#FF5A36' },
    { id: 'ads', title: 'Paid Ads (PPC)', subtitle: 'High-ROI Campaigns', accent: '#F59E0B' },
    { id: 'email', title: 'Email & Content', subtitle: 'Automated Nurturing', accent: '#06B6D4' },
  ],
  servicesFooter: 'STRATEGY   •   CREATIVE   •   PERFORMANCE',

  funnelEyebrow: 'THE GROWTH SYSTEM',
  funnelTitle: ['TURN CLICKS INTO', 'CUSTOMERS'],
  funnelStages: [
    { num: '01', label: 'AWARENESS', color: '#4F46E5' },
    { num: '02', label: 'ENGAGEMENT', color: '#06B6D4' },
    { num: '03', label: 'CONVERSION', color: '#10B981' },
  ],

  resultsEyebrow: 'PROVEN IMPACT',
  resultsTitle: ['REAL DATA.', 'REAL GROWTH.'],
  kpis: [
    { value: 3.8, prefix: '', suffix: 'x', decimals: 1, label: 'AVG. ROAS', color: '#FF5A36' },
    { value: 245, prefix: '+', suffix: '%', decimals: 0, label: 'TRAFFIC', color: '#10B981' },
    { value: 94, prefix: '', suffix: '%', decimals: 0, label: 'RETENTION', color: '#06B6D4' },
  ],

  ctaAgencyTag: 'DIGITAL GROWTH AGENCY',
  ctaHeadline: ['READY TO', 'SCALE?'],
  ctaSubtitle: 'Book Your Free Digital Strategy Audit',
  ctaButton: 'START GROWING TODAY  →',
  ctaFooterPill: "LINK IN BIO   •   DM 'GROW'",
  ctaWebsite: 'www.youragency.com',
};
