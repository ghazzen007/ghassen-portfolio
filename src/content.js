// Everything the site says about Ghassen, from his CV. Edit here, not in the markup.
export const profile = {
  name: 'Ghassen Jdidi',
  short: 'GHASSEN',
  title: 'Full-Stack Developer & AI Automation Engineer',
  metalTitle: ['FULL-STACK', 'AI ENGINEER'],
  oneLiner: 'I build web and mobile products, then wire AI and automation into them. From Ariana, Tunisia.',
  availability: 'Open to a 4–6 month end-of-studies internship from 1 February 2027 · remote, hybrid or on-site · Tunisia or Europe',
  location: 'Ariana, Tunisia',
  email: 'ghassen.jdidi04@gmail.com',
  phone: '+216 92 346 056',
  linkedin: 'https://www.linkedin.com/in/ghassen-jd-5638bb377',
  github: 'https://github.com/ghazzen007',
  cv: 'ghassen-jdidi-cv.pdf',
};

export const about = [
  'Final-year Business Computing student at Esprit School of Business (15/20, with honors) and a full-stack developer across web and mobile: Angular, TypeScript, Node.js, PostgreSQL, Java / Spring Boot and Android.',
  'I built J.A.R.V.I.S., a voice AI assistant that lives on my phone, with Claude Code. I also started CrediShield AI, a credit-risk tool with one rule: AI may explain a number, never calculate it. On the side I built a streetwear brand whose product video reached 1.3M views, so I care about how things look and land, not only how they run.',
];

export const stats = [
  { n: '1.3M', l: 'views on a product video I made' },
  { n: '145', l: 'internship offers caught on PFE Digest’s first run' },
  { n: '20', l: 'unit tests on the CrediShield AI ratio engine, all passing' },
  { n: '3', l: 'hackathon and competition wins' },
];

export const projects = [
  {
    name: 'CrediShield AI', year: '2026', tag: 'Credit-risk SaaS · In progress',
    text: 'A credit-risk analysis tool for financial teams. Working today: a financial-ratio engine with 20 unit tests, a multi-tenant data model and JWT login. Next: Excel import, AI-written notes and the dashboard. The AI will explain the figures, never calculate them.',
    stack: ['TypeScript', 'Node.js', 'Express', 'PostgreSQL', 'Drizzle', 'JWT', 'Vitest'],
    img: 'proj-credishield.jpg', feature: true, reel: 'Credit ratios you can check', reelName: 'CrediShield AI',
  },
  {
    name: 'J.A.R.V.I.S.', year: '2026', tag: 'AI assistant · PWA',
    text: 'A personal assistant installed on the phone: voice in and out, tasks, reminders, Gmail and Calendar, research with sources, study flashcards, and a Client Hunter that finds local businesses without a website and drafts the pitch. Runs on Claude, Gemini or Groq. Built with Claude Code.',
    stack: ['TypeScript', 'Three.js', 'Vite', 'LLMs', 'Web Speech', 'PWA'],
    img: 'proj-jarvis.jpg', feature: true, reel: 'My AI assistant, living on my phone',
  },
  {
    name: 'SENTINELLE', year: '2026', tag: 'National hackathon · AI & public finance',
    text: 'A five-step pipeline: OCR on balance sheets, anomaly detection, a compliance risk score, an AI-written audit note and a risk-ranked dashboard.',
    stack: ['Python', 'PyMuPDF', 'Tesseract', 'SQLite', 'Groq API'], img: 'proj-sentinelle.jpg', reel: 'Finds the anomaly in a balance sheet',
  },
  {
    name: 'SilentLink', year: 'Award', tag: 'Accessibility AI',
    text: 'An AI bridge between deaf and hearing people. Won at the Esprit Project Fair.',
    stack: ['AI', 'Accessibility'], img: 'proj-silentlink.jpg', reel: 'AI bridge between deaf and hearing people',
  },
  {
    name: 'PFE Digest', year: '2026', tag: 'Automation',
    text: 'Tracks internship offers every day and sends the top 10 to Telegram through GitHub Actions. 145 offers on its first run.',
    stack: ['GitHub Actions', 'Telegram Bot', 'Python'], img: 'proj-pfedigest.jpg', reel: 'The top 10 internship offers, every day',
  },
  {
    name: 'SmartSpace', year: '2026', tag: 'REST API · team of 5',
    text: 'A Spring Boot REST API for booking campus rooms and equipment, six entities, with an automatic waitlist and a trust score. Tested with Postman, with an Angular front end.',
    stack: ['Spring Boot', 'JPA / Hibernate', 'MySQL', 'Angular', 'Postman'], img: 'proj-smartspace.jpg', reel: 'Book a campus room with one request',
  },
];

export const moreProjects = [
  'MediAI: a health AI for symptoms and pharmacy questions',
  'CampusLink: Android student app in a team of 6',
  'StockManagerAI and Cabinet Merzgui: Python desktop software',
  'AliStockManager and Pharmacie de Quartier: PHP / MySQL',
  'SDL Story Game in C: Best Story Game award',
  'A 1 min 46 s Blender motion-graphics film on ERP systems',
];

export const experience = [
  { role: 'Full-Stack Development Intern', org: 'Auspify Technologies', when: '2026', text: 'Real-time web projects with the development team: technical research, documentation and project support.' },
  { role: 'AI Automation Developer', org: 'Freelance', when: '2025 – now', text: 'n8n workflows in Docker with Telegram and the Groq API, such as abandoned-cart reminders. Swapped WhatsApp/Twilio, unavailable in Tunisia, for a Telegram bot to keep running costs at zero.' },
  { role: 'Software Developer', org: 'Desktop & business apps', when: '2025 – now', text: 'Python desktop software (Tkinter, SQLite): accounting for Cabinet Merzgui, inventory with StockManagerAI.' },
  { role: 'Founder & Product Lead', org: 'SWEVEN Streetwear', when: '2024 – now', text: 'Built the brand end to end: identity, production, Shopify store and marketing. One product video reached 1.3M views.' },
  { role: 'Intern', org: 'Attijari Bank', when: '2025', text: '' },
  { role: 'Intern', org: 'CNAM, national health insurance fund', when: '2024', text: 'Administrative processes, technical environments and workflows of a public organization.' },
];

export const skills = [
  { k: 'Languages', v: ['JavaScript', 'TypeScript', 'Java', 'Python', 'PHP', 'SQL', 'C', 'HTML5', 'CSS3'] },
  { k: 'Front end & mobile', v: ['Angular', 'React', 'Next.js', 'Android (Java)', 'Responsive design', 'UI/UX in Figma'] },
  { k: 'Back end & APIs', v: ['Node.js', 'Express', 'Spring Boot', 'Jakarta EE', 'JPA / Hibernate', 'REST', 'JWT', 'Drizzle ORM'] },
  { k: 'Data', v: ['PostgreSQL (Neon)', 'MySQL', 'SQLite'] },
  { k: 'AI & automation', v: ['LLMs (Claude, Gemini, Groq)', 'Claude Code', 'Prompt engineering', 'AI agents', 'OCR', 'Machine learning', 'n8n', 'Telegram bots'] },
  { k: 'DevOps & tools', v: ['Git', 'GitHub Actions', 'Docker', 'Vercel', 'Linux', 'Postman', 'Agile / Scrum', 'Blender'] },
];

export const education = [
  { what: 'Bachelor’s in Business Computing', where: 'Esprit School of Business · Honoris United Universities', when: '2023 – 2027', note: 'Final year, 15/20 with honors' },
  { what: 'Baccalaureate in Economics & Management', where: 'Tunisia', when: '2023', note: 'With honors' },
];

export const awards = [
  'Winner, AI & Blockchain Hackathon',
  'Best Story Game, SDL Game Competition',
  'SilentLink, Esprit Project Fair',
  'START’APII incubator · AI & Robotics Bootcamp · MASSAI Summer School speaker',
];

export const certs = [
  'Hedera Business Foundation · Hashgraph Developer Course',
  'SAP Analytics Cloud · SAP Cloud Platform Integration · Joule Studio',
  'EF SET English 71/100 (C2)',
  'Honoris SDG certification',
];

export const languages = [
  { l: 'Arabic', v: 'Native', p: 100 },
  { l: 'English', v: 'C1', p: 85 },
  { l: 'French', v: 'B2', p: 70 },
  { l: 'Spanish', v: 'A2', p: 35 },
];
