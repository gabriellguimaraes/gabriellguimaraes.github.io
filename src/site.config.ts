export interface Project {
  title: string;
  description: string;
  url: string;
}

export interface ContactLink {
  label: string;
  url: string;
}

export const analytics = {
  goatCounterUrl: 'https://gabrijel.goatcounter.com',
};

// Add only the details and links you want to make public.
export const profile = {
  name: 'Gabriel',
  role: 'Physicist',
  description: 'Gabriel — Physicist. Projects and writing.',
  bio: '',
  links: [] as ContactLink[],
};

export const projects: Project[] = [
  {
    title: 'Cell Duel',
    description: 'Place twelve cells and watch life unfold. Outgrow a rival population in a single-player cellular automaton game.',
    url: 'projects/cell-duel/',
  },
  {
    title: 'Pixelator',
    description: 'Turn images and short videos into pixel art. Tune the pixels, palette, grain, and dithering right in your browser.',
    url: 'projects/pixelator/',
  },
];
