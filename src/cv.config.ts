// Verified against public INSPIRE, ORCID and Lattes records on 2026-12-10.
// Master’s completion confirmed by the owner on 2026-12-11.
// See docs/cv-sources.md. Bracketed details still need confirmation.
const researchGroup = { label: 'IFUSP Heavy-Ion Physics Group', url: 'https://group.luzum.org/' };

export const cv = {
  draft: true,
  name: 'Gabriel Alves de Lima Guimarães',
  role: 'Physics PhD student',
  affiliation: 'Instituto de Física · Universidade de São Paulo',
  location: 'São Paulo, Brazil',
  summary: 'I am a Physics PhD student at the University of São Paulo, working on the theory of ultrarelativistic heavy-ion collisions. My research connects Bayesian inference, Gaussian-process emulation, and statistical descriptions of hot QCD matter.',
  focus: ['Heavy-ion collisions', 'Bayesian inference', 'Gaussian processes & emulation', 'Hot QCD matter'],
  pdf: '', // Put the PDF in public/ and set a relative URL, e.g. 'cv.pdf'.
  email: 'gabriel.alg@usp.br',
  personalSite: 'https://gabrjjel.github.io/',
  links: [
    { label: 'INSPIRE', url: 'https://inspirehep.net/authors/3239351' },
    { label: 'ORCID', url: 'https://orcid.org/0000-0001-8383-4868' },
    { label: 'Lattes', url: 'http://lattes.cnpq.br/0735979484980322' },
    { label: 'GitHub', url: 'https://github.com/gabriellguimaraes' },
  ],
  projects: [
    {
      category: 'Research',
      title: 'Constrained functional priors for hot QCD matter',
      context: 'Universidade de São Paulo · 2026',
      problem: 'How can physical constraints be included in functional priors for Bayesian analyses of heavy-ion collisions without relying on restrictive parametrizations?',
      contribution: 'Co-author of a study using Gaussian processes and truncated Karhunen–Loève expansions to represent uncertain functions for emulator-based inference.',
      outcome: 'The preprint compares rejection-based constraints with pushforward constructions and examines their effects on the statistical structure of the priors.',
      links: [
        { label: 'Read the preprint', url: 'https://arxiv.org/abs/2608.28786' },
        { label: 'INSPIRE record', url: 'https://inspirehep.net/literature/3197830' },
      ],
    },
    {
      category: 'Methods & modelling',
      title: 'Transfer learning for efficient emulator training',
      context: 'Universidade de São Paulo · 2025',
      problem: 'Training emulators efficiently for models of relativistic heavy-ion collisions.',
      contribution: 'Work with Matthew William Luzum on transfer learning for emulator training.',
      outcome: 'Conference presentation at the XVI International Workshop on Hadron Physics in 2025.',
      links: [{ label: 'Presentation record on Lattes', url: 'http://lattes.cnpq.br/0735979484980322' }],
    },
  ],
  experience: [
    {
      period: 'Jul 2025–present',
      title: 'Teaching assistant — Graduate Quantum Mechanics I',
      organization: 'Universidade de São Paulo',
      details: 'Teaching assistant (monitor) for the graduate course Mecânica Quântica I. Scholarship-supported appointment, as listed in Lattes.',
    },
  ],
  education: [
    {
      period: '2026–present',
      title: 'PhD in Physics — in progress',
      organization: 'Universidade de São Paulo',
      group: researchGroup,
      details: 'Research in ultrarelativistic heavy-ion collisions and Bayesian inference.',
    },
    {
      period: '2024–September 2026',
      title: 'Master’s degree in Physics',
      organization: 'Universidade de São Paulo',
      group: researchGroup,
      details: 'Research in ultrarelativistic heavy-ion collisions, supervised by Matthew William Luzum. CAPES scholarship.',
    },
    {
      period: '2021–2024',
      title: 'Bachelor’s degree in Physics',
      organization: 'Universidade de São Paulo',
      details: 'FAPESP scholarship recipient.',
    },
  ],
  publications: [
    {
      title: 'Constrained functional priors for Bayesian inference of hot QCD matter',
      authors: 'G. Guimarães, L. Perin, and M. Luzum',
      venue: 'Preprint · arXiv:2608.28786 · 2026',
      url: 'https://arxiv.org/abs/2608.28786',
    },
    {
      title: 'Non-parametric Bayesian inference for heavy ion collisions',
      authors: 'G. A. L. Guimarães and M. W. Luzum',
      venue: 'Conference presentation · XXXIII Reunião de Trabalho sobre Interações Hadrônicas · 2026',
      url: 'http://lattes.cnpq.br/0735979484980322',
    },
    {
      title: 'Quantifying effects of hadronic rescattering in heavy-ion collisions through hierarchical emulation',
      authors: 'G. A. L. Guimarães and M. W. Luzum',
      venue: 'Conference presentation · XXXII Reunião de Trabalho sobre Interações Hadrônicas · 2025',
      url: 'http://lattes.cnpq.br/0735979484980322',
    },
    {
      title: 'Transfer learning for efficient emulator training in relativistic heavy-ion collisions',
      authors: 'G. A. L. Guimarães and M. W. Luzum',
      venue: 'Conference presentation · XVI International Workshop on Hadron Physics · 2025',
      url: 'http://lattes.cnpq.br/0735979484980322',
    },
  ],
  skills: [
    { label: 'Research methods', details: 'Bayesian inference, Gaussian processes, functional priors, and Karhunen–Loève expansions.' },
    { label: 'Technical tools', details: '[Languages, libraries, and tools you use]' },
    { label: 'English', details: 'Good reading, writing, and comprehension; fair speaking (self-reported in Lattes).' },
  ],
};
