// Kilowott onboarding catalogue: service modules, access items, and default templates.
// Placeholders in access instructions: {accessEmail} {mccId} {metaBusinessId} {agencyName}

export const MODULES = [
  { id: 'seo', label: 'SEO', blurb: 'Organic search, content and technical SEO' },
  { id: 'ads', label: 'Paid Ads', blurb: 'Google, Meta, LinkedIn and other paid media' },
  { id: 'social', label: 'Social Media', blurb: 'Organic social content and community' },
  { id: 'website', label: 'Website Build', blurb: 'New site or redesign (WordPress, headless, custom)' },
  { id: 'ecommerce', label: 'E-commerce (Shopify)', blurb: 'Shopify store build, migration or growth' },
  { id: 'crm', label: 'HubSpot / CRM', blurb: 'CRM setup, automation and integrations' },
  { id: 'ai', label: 'AI & Automation', blurb: 'AI-powered tools, agents and workflow automation' },
];

export const ACCESS_ITEMS = [
  // Web foundations
  { id: 'registrar', group: 'Domain & hosting', label: 'Domain registrar', modules: ['website', 'ecommerce', 'seo'], method: 'info',
    why: 'We need to know where your domain is registered so we can plan DNS changes and avoid any downtime.',
    ask: 'Registrar name (e.g. GoDaddy, Namecheap) and the domain(s)',
    steps: ['Tell us which company your domain is registered with and list the domain(s).', 'If we need to make changes, add {accessEmail} as a delegate or account user. If your registrar has no user invites, share the login through a password manager (1Password or Bitwarden), never by email.'] },
  { id: 'dns', group: 'Domain & hosting', label: 'DNS management', modules: ['website', 'ecommerce', 'seo', 'crm'], method: 'invite',
    why: 'Needed to verify tools (Search Console, email sending domains) and to point the domain at the new site at launch.',
    ask: 'DNS provider (e.g. Cloudflare, registrar)',
    steps: ['Find where your DNS is managed (often Cloudflare or your registrar).', 'Cloudflare: Manage Account > Members > Invite {accessEmail} with the "DNS" or "Administrator" role.', 'Other providers: add {accessEmail} as a user, or share access through a password manager.'] },
  { id: 'hosting', group: 'Domain & hosting', label: 'Current website hosting', modules: ['website'], method: 'invite',
    why: 'We need to back up the current site, review its setup and plan the migration.',
    ask: 'Hosting provider and plan',
    steps: ['Tell us who hosts your current website.', 'Add {accessEmail} as a user in the hosting dashboard. If that is not possible, share it through a password manager.'] },
  { id: 'cms', group: 'Website', label: 'Website CMS admin', modules: ['website', 'seo'], method: 'invite',
    why: 'Lets us review content, make on-page SEO changes and plan the build.',
    ask: 'CMS (e.g. WordPress, Webflow) and admin URL',
    steps: ['Log in to your website admin (e.g. yoursite.com/wp-admin).', 'Create a user for {accessEmail}. Role: Administrator for builds, Editor for SEO.', 'Tell us the admin URL below.'] },
  // Google
  { id: 'ga4', group: 'Google', label: 'Google Analytics 4', modules: ['seo', 'ads', 'website', 'ecommerce', 'social'], method: 'invite',
    why: 'Your baseline performance data. It is how we measure everything we do.',
    ask: 'GA4 property ID (optional)',
    steps: ['Open analytics.google.com and select your property.', 'Admin (gear icon) > Property access management > "+" > Add users.', 'Enter {accessEmail}, choose the "Editor" role, and click Add.'] },
  { id: 'gtm', group: 'Google', label: 'Google Tag Manager', modules: ['seo', 'ads', 'website', 'ecommerce'], method: 'invite',
    why: 'Used to manage tracking tags and conversion events without changing site code.',
    ask: 'GTM container ID (GTM-XXXX)',
    steps: ['Open tagmanager.google.com.', 'Admin > User Management > "+" > Add users.', 'Enter {accessEmail}, grant "Publish" permission on the container, then invite.'] },
  { id: 'gsc', group: 'Google', label: 'Google Search Console', modules: ['seo', 'website', 'ecommerce'], method: 'invite',
    why: 'Shows how Google sees and indexes your site. Essential for SEO and migrations.',
    steps: ['Open search.google.com/search-console and pick your property.', 'Settings > Users and permissions > Add user.', 'Enter {accessEmail} with "Full" permission.'] },
  { id: 'gbp', group: 'Google', label: 'Google Business Profile', modules: ['seo', 'social'], method: 'invite',
    why: 'Important for local search visibility and reviews.',
    steps: ['Open business.google.com and select your profile.', 'Menu > Business Profile settings > Managers > Add.', 'Enter {accessEmail} with the "Manager" role.'] },
  { id: 'gads', group: 'Google', label: 'Google Ads', modules: ['ads'], method: 'invite',
    why: 'To manage campaigns we link your account to our manager (MCC) account. You keep full ownership and billing.',
    ask: 'Google Ads customer ID (XXX-XXX-XXXX)',
    steps: ['Share your Google Ads customer ID below. We will send a link request from our MCC ({mccId}).', 'In Google Ads: Admin > Access and security > Managers. Accept the request from {agencyName}.', 'Alternatively add {accessEmail} as a user with "Admin" access.'] },
  { id: 'gmc', group: 'Google', label: 'Google Merchant Center', modules: ['ads', 'ecommerce'], method: 'invite',
    why: 'Needed for Shopping ads and free product listings.',
    ask: 'Merchant Center ID',
    steps: ['Open merchants.google.com.', 'Settings (gear) > People and access > Add person.', 'Enter {accessEmail} with "Admin" access.'] },
  { id: 'bing', group: 'Other search', label: 'Bing Webmaster Tools', modules: ['seo'], method: 'invite',
    why: 'Covers Bing and the search engines that use its index.',
    steps: ['Open bing.com/webmasters.', 'Settings > User management > Add user.', 'Enter {accessEmail} with "Administrator" role. If you do not have an account yet, tell us and we will set it up through Search Console import.'] },
  { id: 'seotools', group: 'Other search', label: 'Existing SEO tools & past reports', modules: ['seo'], method: 'info',
    why: 'Past rankings, audits and reports give us a baseline so we do not start from zero.',
    ask: 'Tools used (Semrush, Ahrefs, etc.) and links to past reports',
    steps: ['List any SEO tools you currently pay for, and any previous agency reports.', 'Share links to reports below (Google Drive, Dropbox, etc.).'] },
  // Meta & social
  { id: 'meta_bm', group: 'Meta', label: 'Meta Business Manager partner access', modules: ['ads', 'social', 'ecommerce'], method: 'invite',
    why: 'Partner access lets us work on your ad account, Page, Instagram and pixel without anyone sharing logins.',
    ask: 'Your Meta Business ID',
    steps: ['Open business.facebook.com > Settings (Business settings).', 'Users > Partners > Add > "Give a partner access to your assets".', 'Enter our Business ID {metaBusinessId} and assign the assets listed below.'] },
  { id: 'meta_adacct', group: 'Meta', label: 'Meta ad account', modules: ['ads'], method: 'invite',
    why: 'Required to build and run Facebook and Instagram campaigns.',
    ask: 'Ad account ID',
    steps: ['In Business settings > Accounts > Ad accounts, select your ad account.', 'Assign partner {agencyName} with "Manage ad account" (full control).'] },
  { id: 'meta_pixel', group: 'Meta', label: 'Meta Pixel / Dataset', modules: ['ads', 'ecommerce'], method: 'invite',
    why: 'Needed for conversion tracking and audiences.',
    steps: ['Business settings > Data sources > Datasets (Pixels).', 'Select the dataset and assign partner {agencyName} with full control.'] },
  { id: 'meta_page', group: 'Meta', label: 'Facebook Page & Instagram account', modules: ['ads', 'social'], method: 'invite',
    why: 'Needed to publish content, run ads from your Page and manage comments.',
    steps: ['Business settings > Accounts > Pages, select your Page and assign partner {agencyName} with full control.', 'Repeat under Accounts > Instagram accounts.'] },
  { id: 'meta_catalog', group: 'Meta', label: 'Meta product catalogue', modules: ['ecommerce', 'ads'], method: 'invite',
    why: 'Needed for dynamic product ads and Instagram Shopping.',
    steps: ['Business settings > Data sources > Catalogues.', 'Assign partner {agencyName} with "Manage catalogue".'] },
  { id: 'linkedin_ads', group: 'LinkedIn', label: 'LinkedIn Campaign Manager', modules: ['ads'], method: 'invite',
    why: 'Needed to run LinkedIn ads.',
    ask: 'Ad account ID',
    steps: ['Open linkedin.com/campaignmanager and select the account.', 'Account settings (gear) > Manage access > Edit > Add user.', 'Add our team member (we will send the profile link) as "Account Manager".'] },
  { id: 'linkedin_page', group: 'LinkedIn', label: 'LinkedIn Company Page admin', modules: ['social', 'ads'], method: 'invite',
    why: 'Needed to publish posts and sponsor content.',
    steps: ['Open your LinkedIn Page as an admin.', 'Settings > Manage admins > Add admin.', 'Add our team member as "Content admin" (or "Super admin" if we manage the Page fully).'] },
  { id: 'other_ads', group: 'Other channels', label: 'Other ad platforms (TikTok, Microsoft Ads, etc.)', modules: ['ads'], method: 'info',
    why: 'If you run ads anywhere else, we will request access the right way for each platform.',
    ask: 'Platforms and account IDs',
    steps: ['List any other ad platforms you use, with account IDs. We will send instructions for each.'] },
  { id: 'social_other', group: 'Other channels', label: 'Other social accounts (X, YouTube, TikTok, Pinterest)', modules: ['social'], method: 'info',
    why: 'So we can plan and publish across every channel you use.',
    ask: 'Channel handles / URLs',
    steps: ['List each account and its URL.', 'For YouTube: Studio > Settings > Permissions > Invite {accessEmail} as "Manager".', 'For accounts with no user roles, share access through a password manager.'] },
  { id: 'scheduler', group: 'Other channels', label: 'Social scheduling tool', modules: ['social'], method: 'info',
    why: 'If you already use a scheduler (Hootsuite, Buffer, Later, Sprout), we will work inside it.',
    ask: 'Tool name (or "none")',
    steps: ['Tell us which tool you use, then invite {accessEmail} as a team member.'] },
  { id: 'ads_billing', group: 'Other channels', label: 'Ad billing confirmation', modules: ['ads'], method: 'info',
    why: 'Ad spend is paid directly by you to each platform. We need to confirm a valid payment method is on each account so campaigns do not stop.',
    ask: 'Confirm payment method is set up',
    steps: ['Check each ad account has a valid card or invoicing set up in your company name.', 'Confirm below.'] },
  { id: 'conversions', group: 'Other channels', label: 'Conversion definitions', modules: ['ads', 'seo'], method: 'info',
    why: 'We need to agree what counts as a lead or sale so we optimise for the right thing.',
    ask: 'What are your main conversions? (e.g. form fill, call, purchase)',
    steps: ['List your key conversion actions and roughly what each is worth to your business.'] },
  // Shopify
  { id: 'shopify', group: 'Shopify', label: 'Shopify collaborator access', modules: ['ecommerce'], method: 'invite',
    why: 'Collaborator access is Shopify\'s recommended way to give an agency access. It does not use one of your staff seats.',
    ask: 'Store URL (yourstore.myshopify.com)',
    steps: ['Share your myshopify.com store URL below. We will send a collaborator request from our Partner account.', 'In Shopify admin: Settings > Users and permissions > Collaborators. Approve the request from {agencyName}.', 'Optionally set a collaborator request code and share it with us.'] },
  { id: 'shopify_apps', group: 'Shopify', label: 'Apps, payments & shipping overview', modules: ['ecommerce'], method: 'info',
    why: 'Helps us understand your current setup and avoid breaking anything critical.',
    ask: 'Key apps, payment gateways, shipping providers',
    steps: ['List the apps you rely on, your payment gateway(s) and shipping/fulfilment setup.'] },
  { id: 'product_data', group: 'Shopify', label: 'Product data export', modules: ['ecommerce'], method: 'info',
    why: 'Needed for migrations, catalogue clean-up and feed setup.',
    ask: 'Link to product export (CSV) or source system',
    steps: ['Shopify: Products > Export > All products (CSV). Other platforms: export your product catalogue.', 'Share the file link below.'] },
  // CRM
  { id: 'hubspot', group: 'CRM', label: 'HubSpot access', modules: ['crm', 'website'], method: 'invite',
    why: 'Needed to set up properties, pipelines, forms, automation and integrations.',
    ask: 'HubSpot portal (Hub) ID',
    steps: ['In HubSpot: Settings (gear) > Users & Teams > Create user.', 'Enter {accessEmail}. For setup work grant Super Admin; otherwise we will confirm the exact permissions needed.'] },
  { id: 'crm_overview', group: 'CRM', label: 'Current CRM & integrations', modules: ['crm'], method: 'info',
    why: 'So we understand what is connected today (forms, ads, ERP, billing) before we change anything.',
    ask: 'Tools connected to your CRM',
    steps: ['List your current CRM (if not HubSpot), integrations, and anything that syncs data in or out.'] },
  { id: 'email_domain', group: 'CRM', label: 'Email sending domain (SPF/DKIM)', modules: ['crm', 'website'], method: 'info',
    why: 'Authenticating your domain keeps marketing and form emails out of spam.',
    ask: 'Who manages your email (Google Workspace, Microsoft 365)?',
    steps: ['Tell us your email provider. We will send exact DNS records to add, or add them ourselves if we have DNS access.'] },
  // AI
  { id: 'ai_accounts', group: 'AI & automation', label: 'AI platform accounts (client-owned)', modules: ['ai'], method: 'vault',
    why: 'AI usage is billed to an account you own, so you keep full control of spend and data. We set usage caps and alerts.',
    ask: 'Which AI platforms are approved for your company?',
    steps: ['Create (or confirm you have) accounts on the platforms listed in the AI usage section.', 'Invite {accessEmail} as a member/developer of each organisation.', 'Never send API keys by email. If a key must be shared, use a password manager share.'] },
  { id: 'ai_systems', group: 'AI & automation', label: 'Systems to connect', modules: ['ai'], method: 'info',
    why: 'Automations need access to the tools they connect (CRM, helpdesk, Drive, Slack, etc.).',
    ask: 'Systems involved and who owns each',
    steps: ['List each system the automation will read from or write to, and the admin contact for each.'] },
  { id: 'ai_data', group: 'AI & automation', label: 'Data handling sign-off', modules: ['ai'], method: 'info',
    why: 'Confirms what data may be processed by AI tools (e.g. no customer personal data without approval).',
    ask: 'Any data that must NOT be sent to AI tools?',
    steps: ['Tell us about any restrictions from your legal/IT team, or confirm there are none.'] },
];

export const DEFAULT_CLAUSES = [
  { id: 'c1', title: 'Parties and engagement', body: 'This Statement of Work ("SOW") is entered into between {clientName} ("Client") and {agencyName} ("Agency") for the services described below. It forms part of, and is governed by, the Master Services Agreement between the parties.' },
  { id: 'c2', title: 'Scope of services', body: 'The Agency will deliver the services and deliverables set out in the Scope section of this onboarding. Any work outside this scope will be handled through the change request process below.' },
  { id: 'c3', title: 'Client responsibilities', body: 'The Client will provide timely access to accounts, content, brand assets and feedback as listed in this onboarding. Delays in access or approvals may move the timeline and are not counted against Agency delivery dates.' },
  { id: 'c4', title: 'Timeline and approvals', body: 'Each phase has a review window of five (5) working days. If no feedback is received within this period, the deliverable will be considered approved so the project can keep moving.' },
  { id: 'c5', title: 'Fees and payment terms', body: 'Fees are invoiced according to the milestone schedule in the Commercials section. Invoices are payable within fifteen (15) days of the invoice date. Prices are exclusive of applicable taxes.' },
  { id: 'c6', title: 'Late payment', body: 'If an invoice remains unpaid fifteen (15) days after its due date, the Agency may pause work until the account is brought up to date. Timelines will be adjusted accordingly.' },
  { id: 'c7', title: 'Third-party costs', body: 'Third-party costs (hosting, software licences, plugins, ad spend, AI platform usage and similar) are out of scope of Agency fees. They are either paid directly by the Client or passed through at cost with prior written approval.' },
  { id: 'c8', title: 'Change requests', body: 'Requests that fall outside the agreed scope will be estimated and confirmed in writing before work begins. Approved changes may affect fees and timelines.' },
  { id: 'c9', title: 'Intellectual property', body: 'On full payment of all fees, ownership of final deliverables transfers to the Client. The Agency retains ownership of its pre-existing tools, frameworks and know-how, and may show the work in its portfolio unless the Client requests otherwise in writing.' },
  { id: 'c10', title: 'Confidentiality and data protection', body: 'Both parties will keep confidential information private and use it only for this engagement. Account access is granted through user invites or partner access wherever possible, and will be removed at the end of the engagement.' },
  { id: 'c11', title: 'Limitation of liability', body: 'Neither party is liable for indirect or consequential losses. The Agency\'s total liability under this SOW is limited to the fees paid for the services in the three (3) months before the claim.' },
  { id: 'c12', title: 'Term and termination', body: 'Either party may terminate this SOW with thirty (30) days\' written notice. Fees for work completed up to the termination date remain payable.' },
  { id: 'c13', title: 'Ways of working', body: 'This is a remote engagement. Meetings and communication take place virtually through Google Meet or Zoom, Slack and email.' },
];

export const PAYMENT_RATIONALE = [
  { title: 'Payments follow delivery', body: 'Each milestone is tied to a clear, visible piece of work. You only pay as the project moves forward, and you always know what each payment covers.' },
  { title: 'Your team stays on your project', body: 'We plan our team\'s time weeks in advance. On-time payments keep your dedicated designers, developers and marketers assigned to your project without interruption.' },
  { title: 'Quality work needs momentum', body: 'Projects that stall lose context and quality. A steady payment rhythm keeps the work moving at the pace we promised.' },
  { title: 'No surprises', body: 'Every milestone, amount and due date is agreed upfront. Anything outside scope is quoted and approved before work starts.' },
];

export const FOOTNOTES = [
  'This is a remote assignment. All interactions and meetings will be done virtually using tools such as Google Meet, Zoom, Slack and email.',
  'All third-party costs are out of scope. Prices are excluding taxes.',
  'This is a ballpark estimate and may vary with changes in requirements or further detailing of requirements.',
  'The shared project proposal and commercials are valid for a period of 1 month. In case of agreement after this period, the quote may be revised.',
];

export const MILESTONE_TEMPLATES = {
  project: [
    { name: 'Project kickoff (advance)', percent: 30, trigger: 'On signing the SOW' },
    { name: 'Design sign-off', percent: 30, trigger: 'On approval of final designs' },
    { name: 'Development complete (UAT)', percent: 30, trigger: 'On handover for user acceptance testing' },
    { name: 'Go-live', percent: 10, trigger: 'On website launch' },
  ],
  retainer: [
    { name: 'Monthly retainer', percent: null, trigger: 'Invoiced monthly in advance, on the 1st of each month' },
  ],
};

export const COST_TEMPLATES = {
  website: [
    { name: 'Website hosting', purpose: 'Managed hosting with backups, SSL and CDN', amount: '', cycle: 'monthly', payer: 'Client pays vendor', owner: 'Client' },
    { name: 'Domain renewal', purpose: 'Annual domain registration', amount: '', cycle: 'annual', payer: 'Client pays vendor', owner: 'Client' },
    { name: 'Premium plugins / licences', purpose: 'Forms, SEO, security, page builder licences as required', amount: '', cycle: 'annual', payer: 'Client pays vendor', owner: 'Client' },
  ],
  ecommerce: [
    { name: 'Shopify plan', purpose: 'Store subscription', amount: '', cycle: 'monthly', payer: 'Client pays vendor', owner: 'Client' },
    { name: 'Shopify theme licence', purpose: 'Premium theme (if used)', amount: '', cycle: 'one-time', payer: 'Client pays vendor', owner: 'Client' },
    { name: 'Shopify apps', purpose: 'Reviews, subscriptions, search, etc.', amount: '', cycle: 'monthly', payer: 'Client pays vendor', owner: 'Client' },
  ],
  ads: [
    { name: 'Media / ad spend', purpose: 'Paid directly to Google, Meta, LinkedIn', amount: '', cycle: 'monthly', payer: 'Client pays vendor', owner: 'Client' },
  ],
  crm: [
    { name: 'HubSpot subscription', purpose: 'Required HubSpot hubs and seats', amount: '', cycle: 'monthly', payer: 'Client pays vendor', owner: 'Client' },
  ],
  seo: [],
  social: [
    { name: 'Social scheduling tool', purpose: 'Scheduling and approvals (if not already in place)', amount: '', cycle: 'monthly', payer: 'Client pays vendor', owner: 'Client' },
  ],
  ai: [
    { name: 'Automation platform', purpose: 'Workflow automation (e.g. n8n, Make, Zapier)', amount: '', cycle: 'monthly', payer: 'Client pays vendor', owner: 'Client' },
  ],
};

export const AI_TEMPLATES = [
  { tool: 'LLM API (e.g. Claude, OpenAI)', useCase: 'Content drafting, analysis, agents and automations', low: '', expected: '', high: '' },
  { tool: 'Image / creative generation', useCase: 'Concepts, ad variations and visual assets', low: '', expected: '', high: '' },
  { tool: 'AI tooling subscriptions', useCase: 'Seats for AI tools used on your project', low: '', expected: '', high: '' },
];

export const AI_BILLING_OPTIONS = [
  'Client-owned accounts, billed directly by the vendor',
  'Passed through at cost, invoiced monthly with a usage report',
  'Included as a fixed monthly AI allowance',
];

export const BRAND_FIELDS = [
  { key: 'assetsLink', label: 'Brand assets folder', hint: 'Link to logos, brand guidelines, fonts and imagery (Google Drive, Dropbox, etc.)', type: 'url' },
  { key: 'guidelines', label: 'Brand guidelines in brief', hint: 'Colours, fonts, anything we must always or never do', type: 'textarea' },
  { key: 'tone', label: 'Tone of voice', hint: 'How should your brand sound? (e.g. expert but friendly)', type: 'textarea' },
  { key: 'audience', label: 'Target audience', hint: 'Who are your ideal customers?', type: 'textarea' },
  { key: 'competitors', label: 'Main competitors', hint: 'Names or websites', type: 'textarea' },
  { key: 'goals', label: 'Goals and KPIs', hint: 'What does success look like in 3, 6 and 12 months?', type: 'textarea' },
  { key: 'pastWork', label: 'Past reports or previous agency work', hint: 'Links to anything that gives us a baseline', type: 'textarea' },
  { key: 'notes', label: 'Anything else we should know', hint: '', type: 'textarea' },
];

export const COMPANY_FIELDS = [
  { key: 'companyName', label: 'Registered company name', required: true },
  { key: 'companyAddress', label: 'Registered company address', type: 'textarea', required: true },
  { key: 'taxId', label: 'Tax / VAT / GST number', hint: 'If applicable' },
  { key: 'billingEmail', label: 'Billing email (invoices go here)', type: 'email', required: true },
  { key: 'secondaryEmail', label: 'Secondary contact email', type: 'email', required: true },
  { key: 'poRequired', label: 'Do you need a PO number on invoices?', type: 'select', options: ['No', 'Yes'] },
  { key: 'poNumber', label: 'PO number', hint: 'If already available' },
  { key: 'signatoryName', label: 'Name of signatory', required: true },
  { key: 'signatoryTitle', label: 'Designation of signatory', required: true },
  { key: 'signatoryEmail', label: 'Email of signatory', type: 'email', required: true },
  { key: 'signatoryAddress', label: 'Address of signatory', type: 'textarea', required: true },
];

export const STAKEHOLDER_ROLES = [
  { key: 'primary', label: 'Day-to-day contact', hint: 'Our main point of contact' },
  { key: 'approver', label: 'Final approver', hint: 'Signs off designs, content and campaigns' },
  { key: 'escalation', label: 'Escalation contact', hint: 'Senior contact if something needs attention' },
  { key: 'finance', label: 'Finance / accounts contact', hint: 'For invoices and payments' },
  { key: 'technical', label: 'IT / technical contact', hint: 'For domain, DNS and system access' },
];

export function buildConfig({ clientName, projectName, modules = [], engagement = 'project', currency = 'USD', agency = {}, scope = '' }) {
  const access = ACCESS_ITEMS.filter((a) => a.modules.some((m) => modules.includes(m))).map((a) => a.id);
  const costs = [];
  modules.forEach((m) => (COST_TEMPLATES[m] || []).forEach((c) => costs.push({ ...c, id: rid() })));
  return {
    clientName, projectName, modules, engagement, currency,
    agency: { name: 'Kilowott', accessEmail: '', mccId: '', metaBusinessId: '', ...agency },
    welcome: `Welcome to Kilowott. This space brings everything we need to get started into one place. Work through each step at your own pace. Your progress saves automatically, and you can come back any time.`,
    scope: scope || '',
    team: [],
    timeline: '',
    totalFee: '',
    milestones: (MILESTONE_TEMPLATES[engagement] || MILESTONE_TEMPLATES.project).map((m) => ({ ...m, id: rid() })),
    paymentTerms: 'Invoices are payable within 15 days of the invoice date.',
    clauses: DEFAULT_CLAUSES.map((c) => ({ ...c })),
    costs,
    ai: modules.includes('ai') ? {
      enabled: true,
      lines: AI_TEMPLATES.map((l) => ({ ...l, id: rid() })),
      billing: AI_BILLING_OPTIONS[1],
      cap: '', alert: '80',
      note: 'AI usage depends on volume and changes month to month. These are estimates based on the planned scope. We review actual usage with you every month and refine the estimate.',
    } : { enabled: false, lines: [], billing: AI_BILLING_OPTIONS[1], cap: '', alert: '80', note: '' },
    access,
    customAccess: [],
    kickoffLink: '',
  };
}

export function rid(n = 8) {
  const a = 'abcdefghijkmnopqrstuvwxyz23456789';
  let s = '';
  const arr = new Uint8Array(n);
  crypto.getRandomValues(arr);
  for (const b of arr) s += a[b % a.length];
  return s;
}

export function fillPlaceholders(text, config) {
  const ag = config.agency || {};
  return String(text || '')
    .replaceAll('{accessEmail}', ag.accessEmail || '[Kilowott access email]')
    .replaceAll('{mccId}', ag.mccId || '[Kilowott MCC ID]')
    .replaceAll('{metaBusinessId}', ag.metaBusinessId || '[Kilowott Meta Business ID]')
    .replaceAll('{agencyName}', ag.name || 'Kilowott')
    .replaceAll('{clientName}', config.clientName || 'the Client');
}

export function accessItemsFor(config) {
  const base = (config.access || []).map((id) => ACCESS_ITEMS.find((a) => a.id === id)).filter(Boolean);
  return [...base, ...(config.customAccess || [])];
}

// Flags text that looks like a password or secret, so the client can be warned before saving it.
const SECRET_PATTERNS = [
  /\b(pass(word|wd)?|pwd|pw|passcode|pin|passord)\s*[:=\-]?\s*\S{4,}/i,
  /\b(api[\s_-]?key|secret|token|private[\s_-]?key|client[\s_-]?secret)\s*[:=]\s*\S{8,}/i,
  /\b(sk|pk|rk)_(live|test)_[A-Za-z0-9]{10,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b(user(name)?|login|email)\s*[:=]\s*\S+\s*[,;/|]?\s*(pass(word)?|pw|pwd)\s*[:=]?\s*\S{4,}/i,
];
export function looksLikeSecret(text) {
  const t = String(text || '');
  if (t.length < 6) return false;
  return SECRET_PATTERNS.some((re) => re.test(t));
}
