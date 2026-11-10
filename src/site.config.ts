export interface Project {
  title: string;
  description: string;
  url: string;
}

export interface ContactLink {
  label: string;
  url: string;
}

// Add only the details and links you want to make public.
export const profile = {
  name: 'Gabriel',
  role: 'Physicist',
  description: 'Gabriel — Physicist. Projects and writing.',
  bio: '',
  links: [] as ContactLink[],
};

export const projects: Project[] = [];
