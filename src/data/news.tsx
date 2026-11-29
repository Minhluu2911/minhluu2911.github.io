import type { ReactNode } from "react";

// News items, newest first. The home page shows the first five; the News page shows all.

function Ext({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener">
      <strong>{children}</strong>
    </a>
  );
}

export const news: { date: string; text: ReactNode }[] = [
  {
    date: "Jun 2026",
    text: (
      <>
        I joined <Ext href="https://www.apple.com/">Apple</Ext> as a Research Intern for Summer 2026.
      </>
    ),
  },
  {
    date: "Aug 2025",
    text: (
      <>
        I started my M.S. in Computer Science at the{" "}
        <Ext href="https://siebelschool.illinois.edu/">University of Illinois Urbana-Champaign (UIUC)</Ext>.
      </>
    ),
  },
  {
    date: "Jul 2025",
    text: (
      <>
        <Ext href="https://arxiv.org/abs/2408.11747">OE-3DIS</Ext> accepted to the OpenSUN3D workshop at ICCV 2025.
      </>
    ),
  },
  {
    date: "Jul 2025",
    text: (
      <>
        <Ext href="https://arxiv.org/abs/2507.13984">CSD-VAR</Ext> accepted to ICCV 2025.
      </>
    ),
  },
  {
    date: "Feb 2025",
    text: (
      <>
        <Ext href="https://arxiv.org/abs/2411.16183">Any3DIS</Ext> accepted to CVPR 2025.
      </>
    ),
  },
  {
    date: "Nov 2024",
    text: (
      <>
        New preprints <Ext href="https://arxiv.org/abs/2411.18135">ModeDreamer</Ext> and{" "}
        <Ext href="https://arxiv.org/abs/2411.16183">Any3DIS</Ext> are out.
      </>
    ),
  },
  {
    date: "Aug 2024",
    text: (
      <>
        New preprint <Ext href="https://arxiv.org/abs/2408.11747">OE-3DIS</Ext> is out.
      </>
    ),
  },
  {
    date: "Jul 2024",
    text: (
      <>
        <Ext href="https://diversedream.github.io/">DiverseDream</Ext> accepted to ECCV 2024.
      </>
    ),
  },
  {
    date: "Nov 2023",
    text: (
      <>
        I earned my B.Eng. in Computer Science from{" "}
        <a href="https://hcmut.edu.vn/en" target="_blank" rel="noopener">
          HCMUT
        </a>
        .
      </>
    ),
  },
  {
    date: "Feb 2023",
    text: (
      <>
        I joined{" "}
        <a href="https://www.vinai.io/" target="_blank" rel="noopener">
          VinAI Research
        </a>{" "}
        as an AI Research Resident.
      </>
    ),
  },
];
