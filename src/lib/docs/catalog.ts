// Product documents shown in the portal under /product. The files in docs/ are the single source of
// truth: edit them in GitHub, push, and the portal shows the new version after the next deploy.

export interface ProductDoc { slug: string; file: string; title: string; summary: string }

export const PRODUCT_DOCS: ProductDoc[] = [
  { slug: 'competitive', file: 'COMPETITIVE.md', title: 'Competition',
    summary: 'KidHub vs msphere, Illumine, Transparent Classroom, Brightwheel and others, with gaps and positioning.' },
  { slug: 'montessori-prd', file: 'PRD-MONTESSORI.md', title: 'What we’re building',
    summary: 'The Montessori PRD: principles, parity table, milestones and every requirement.' },
  { slug: 'roadmap', file: 'COMMERCIALIZATION.md', title: 'Roadmap',
    summary: 'From prototype to a commercial product: phases, security, privacy, scale.' },
  { slug: 'switching', file: 'MIGRATION.md', title: 'Switching guide',
    summary: 'Moving from Brightwheel, Tadpoles and WatchMeGrow, including cameras.' },
  { slug: 'naming', file: 'NAMING.md', title: 'Naming',
    summary: '“KidHub” is taken: the shortlist of new names, what was checked, and how to clear one.' },
];

export const docBySlug = (slug: string) => PRODUCT_DOCS.find((d) => d.slug === slug);
export const docByFile = (file: string) => PRODUCT_DOCS.find((d) => d.file === file);

/** Where the source lives, for "view/edit on GitHub" links and links to files not shown in the portal. */
export const REPO_BLOB_URL = `https://github.com/${process.env.VERCEL_GIT_REPO_OWNER ?? 'maddyt'}/${process.env.VERCEL_GIT_REPO_SLUG ?? 'kidhub'}/blob/main/`;
