// A clearly-labelled demo onboarding so the team can see the full flow.
export function sampleOnboarding() {
  const id = () => Math.random().toString(36).slice(2, 10);
  return {
    clientName: 'Sample Client (Demo)',
    projectName: 'Shopify store rebuild + SEO + Paid Ads',
    modules: ['ecommerce', 'seo', 'ads', 'ai'],
    engagement: 'project',
    currency: 'USD',
    prefill: {
      scope: 'Phase 1: Shopify store redesign and rebuild (theme customisation, up to 12 templates, product migration, app setup).\nPhase 2: Technical SEO foundation and on-page optimisation for top 50 pages.\nPhase 3: Google and Meta ads setup, tracking and first 3 months of management.\nAI-assisted product description rewrite for up to 800 products.',
      timeline: 'Approx. 12 weeks from kickoff to launch, followed by ongoing SEO and ads management.',
      totalFee: '24000',
      team: [
        { name: 'Account Manager', role: 'Your day-to-day contact' },
        { name: 'Project Lead', role: 'Delivery, timelines and quality' },
        { name: 'SEO Lead', role: 'Search strategy and reporting' },
        { name: 'Paid Media Lead', role: 'Google and Meta campaigns' },
      ],
      costs: [
        { id: id(), name: 'Shopify plan (Grow)', purpose: 'Store subscription, billed by Shopify', amount: '105', cycle: 'monthly', payer: 'Client pays vendor', owner: 'Client' },
        { id: id(), name: 'Premium Shopify theme', purpose: 'Base theme we customise', amount: '380', cycle: 'one-time', payer: 'Client pays vendor', owner: 'Client' },
        { id: id(), name: 'Reviews app', purpose: 'Product reviews and UGC', amount: '15', cycle: 'monthly', payer: 'Client pays vendor', owner: 'Client' },
        { id: id(), name: 'Media / ad spend', purpose: 'Paid directly to Google and Meta', amount: '3000', cycle: 'monthly', payer: 'Client pays vendor', owner: 'Client' },
      ],
      ai: {
        enabled: true,
        lines: [
          { id: id(), tool: 'LLM API (Claude / OpenAI)', useCase: 'Product description rewrites, SEO metadata, ad copy variations', low: '80', expected: '150', high: '250' },
          { id: id(), tool: 'Image generation', useCase: 'Ad creative concepts and lifestyle imagery', low: '30', expected: '60', high: '120' },
          { id: id(), tool: 'AI tooling seats', useCase: 'Seats for AI tools used by the project team', low: '40', expected: '40', high: '60' },
        ],
        billing: 'Passed through at cost, invoiced monthly with a usage report',
        cap: '400', alert: '80',
        note: 'AI usage depends on volume and changes month to month. These are estimates based on the planned scope. We review actual usage with you every month and refine the estimate.',
      },
    },
  };
}
