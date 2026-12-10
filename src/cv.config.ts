// Replace bracketed text with verified details. Keep draft true until ready.
export const cv = {
  draft: true,
  name: 'Gabriel',
  role: 'Physicist',
  affiliation: '[Current role and institution]',
  location: '[City, country]',
  summary: '[Introduce your research focus, the problems you work on, and the expertise you bring to academic and industry teams.]',
  focus: ['[Research area]', '[Methods and tools]', '[Application area]'],
  pdf: '', // Put the PDF in public/ and set a relative URL, e.g. 'cv.pdf'.
  email: '',
  personalSite: 'https://gabrjjel.github.io/',
  links: [{ label: 'GitHub', url: 'https://github.com/gabriellguimaraes' }],
  projects: [
    {
      category: 'Research', title: '[Selected research project]',
      context: '[Institution or collaboration · Year]',
      problem: '[The question you investigated and why it matters.]',
      contribution: '[Your contribution, approach, and methods.]',
      outcome: '[The result, finding, or output. Include evidence where available.]',
      links: [] as { label: string; url: string }[],
    },
    {
      category: 'Software & applied work', title: '[Selected technical project]',
      context: '[Team or independent work · Year]',
      problem: '[The practical problem this work addresses.]',
      contribution: '[What you designed, implemented, or improved.]',
      outcome: '[The outcome and a link to code, a paper, or a demonstration.]',
      links: [] as { label: string; url: string }[],
    },
  ],
  experience: [
    { period: '[Year–present]', title: '[Current position]', organization: '[Organization · Location]', details: '[Scope of your role, responsibilities, and a significant contribution.]' },
    { period: '[Year–year]', title: '[Previous position]', organization: '[Organization · Location]', details: '[Relevant experience and the work you contributed.]' },
  ],
  education: [
    { period: '[Year–year]', title: '[Most recent degree · Field]', organization: '[University]', details: '[Thesis title, research topic, or relevant distinction.]' },
    { period: '[Year–year]', title: '[Earlier degree · Field]', organization: '[University]', details: '[Relevant academic background.]' },
  ],
  publications: [
    { title: '[Publication or presentation title]', authors: '[Authors in publication order]', venue: '[Journal, conference, or preprint · Year]', url: '' },
  ],
  skills: [
    { label: 'Research methods', details: '[Methods supported by your research experience]' },
    { label: 'Technical tools', details: '[Languages, libraries, and tools you use]' },
    { label: 'Communication', details: '[Languages, teaching, and scientific communication]' },
  ],
};
