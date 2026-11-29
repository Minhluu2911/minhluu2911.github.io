// Facts about the site owner that several pages share.
export const site = {
  name: "Minh Luu",
  position: "M.S. student in Computer Science, UIUC",
  email: "hoangminh291101@gmail.com",
  url: "https://minhluu2911.github.io",
  description:
    "Minh Luu is an M.S. student in Computer Science at the University of Illinois Urbana-Champaign, interested in world models, generative models, 3D vision, and embodied AI.",
  scholar: "https://scholar.google.com/citations?user=Q7C_mlIAAAAJ",
  github: "https://github.com/Minhluu2911",
  x: "https://x.com/minhluu291101",
  // Where this site's files are kept. Photos added on the Travel page are saved here.
  repo: { owner: "Minhluu2911", name: "minhluu2911.github.io", branch: "master" },
  // "Sign in with GitHub" for the owner tools. Both values come from the one-time setup in worker/README.md:
  // the GitHub App's client ID, and the address of the sign-in Worker. While they are empty, the tools ask
  // for an access token instead.
  signIn: { clientId: "" as string, worker: "" as string },
} as const;
