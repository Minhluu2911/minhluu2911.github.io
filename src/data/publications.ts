// Publications shown on the home page and the CV page.
// To add a paper: add any new co-authors to `people`, then add an entry to `publications`.

type Person = { name: string; website?: string; me?: boolean };

export const people = {
  minh: { name: "Minh Luu", me: true },
  uy: { name: "Uy Dieu Tran" },
  phong: { name: "Phong Ha Nguyen", website: "https://phongnhhn.info/" },
  khoi: { name: "Khoi Nguyen", website: "https://www.khoinguyen.org/" },
  son: { name: "Binh-Son Hua", website: "https://sonhua.github.io/" },
  phuc: { name: "Phuc Nguyen", website: "https://phucnda.github.io/" },
  // the same person, as the name is printed on OE-3DIS
  phucDA: { name: "Phuc D. A. Nguyen", website: "https://phucnda.github.io/" },
  anh: { name: "Anh Tran", website: "https://scholar.google.com/citations?user=FYZ5ODQAAAAJ&hl=en" },
  cuong: { name: "Cuong Pham", website: "https://sites.google.com/view/cuongpham/home" },
  quangBinh: { name: "Quang-Binh Nguyen", website: "https://nqbinhcs.github.io/" },
  quang: { name: "Quang Nguyen", website: "https://quang-ngh.github.io/" },
} satisfies Record<string, Person>;

export type PersonId = keyof typeof people;

export const topics = ["3D generation", "3D understanding", "Image generation"] as const;
export type Topic = (typeof topics)[number];

export type Publication = {
  id: string;
  title: string;
  /** Short label shown as a badge, e.g. "CVPR 2025". */
  venue: string;
  venueType: "conference" | "workshop" | "preprint";
  /** Optional longer text shown after the badge. */
  venueNote?: string;
  description: string;
  projectPage?: string;
  arxiv: string;
  /** Still image under public/images/, with its pixel size. */
  image: { src: string; width: number; height: number; fit?: "cover" | "contain" };
  /** Optional animation under public/images/, played only while the pointer is over the tile. */
  animation?: string;
  /** Research area, used by the filter on the home page. */
  topic: Topic;
  /** Authors in order. `equal: true` marks equal contribution. */
  authors: { id: PersonId; equal?: boolean }[];
};

export const publications: Publication[] = [
  {
    id: "csd-var",
    topic: "Image generation",
    title: "CSD-VAR: Content-Style Decomposition in Visual Autoregressive Models",
    venue: "ICCV 2025",
    venueType: "conference",
    description: "A content-style personalization method for visual autoregressive models.",
    projectPage: "https://qualcomm-ai-research.github.io/CSD-VAR/",
    arxiv: "2507.13984",
    image: { src: "opt/csdvar-poster.jpg", width: 800, height: 293, fit: "cover" },
    animation: "demo_csdvar.gif",
    authors: [{ id: "quangBinh" }, { id: "minh" }, { id: "quang" }, { id: "anh" }, { id: "khoi" }],
  },
  {
    id: "any3dis",
    topic: "3D understanding",
    title: "Any3DIS: Class-Agnostic 3D Instance Segmentation by 2D Mask Tracking",
    venue: "CVPR 2025",
    venueType: "conference",
    description:
      "A class-agnostic approach to 3D instance segmentation that uses 2D mask tracking to segment 3D objects in point cloud scenes.",
    projectPage: "https://any3dis.github.io/",
    arxiv: "2411.16183",
    image: { src: "opt/any3dis.jpg", width: 900, height: 711 },
    authors: [{ id: "phuc" }, { id: "minh" }, { id: "anh" }, { id: "cuong" }, { id: "khoi" }],
  },
  {
    id: "oe3dis",
    topic: "3D understanding",
    title: "OE-3DIS: Open-Ended 3D Point Cloud Instance Segmentation",
    venue: "ICCV 2025 Workshop",
    venueType: "workshop",
    venueNote: "OpenSUN3D: Open-World 3D Scene Understanding with Foundation Models",
    description:
      "Introduces vocabulary-free 3D point cloud instance segmentation, with several solid baselines and a new pointwise method built on a multimodal LLM.",
    arxiv: "2408.11747",
    image: { src: "opt/oe3dis.jpg", width: 900, height: 530 },
    authors: [
      { id: "minh", equal: true },
      { id: "phucDA", equal: true },
      { id: "anh" },
      { id: "cuong" },
      { id: "khoi" },
    ],
  },
  {
    id: "diversedream",
    topic: "3D generation",
    title: "DiverseDream: Diverse Text-to-3D Synthesis with Augmented Text Embedding",
    venue: "ECCV 2024",
    venueType: "conference",
    description:
      "Tackles mode collapse in text-to-3D generation by using personalized text prompts to diversify the joint generation.",
    projectPage: "https://diversedream.github.io/",
    arxiv: "2312.02192v2",
    image: { src: "diversedream_before.jpg", width: 221, height: 231 },
    authors: [
      { id: "minh", equal: true },
      { id: "uy", equal: true },
      { id: "phong" },
      { id: "khoi" },
      { id: "son" },
    ],
  },
  {
    id: "modedreamer",
    topic: "3D generation",
    title:
      "ModeDreamer: Mode Guiding Score Distillation for Text-to-3D Generation using Reference Image Prompts",
    venue: "arXiv 2024",
    venueType: "preprint",
    description:
      "Introduces an Image Prompt Score Distillation (ISD) loss that addresses the over-smoothing and low-quality outputs caused by mode-seeking in SDS-based text-to-3D methods.",
    arxiv: "2411.18135",
    image: { src: "opt/modedreamer-poster.jpg", width: 512, height: 512, fit: "cover" },
    animation: "opt/modedreamer.gif",
    authors: [
      { id: "minh", equal: true },
      { id: "uy", equal: true },
      { id: "phong" },
      { id: "khoi" },
      { id: "son" },
    ],
  },
];

/** Where a publication's title and thumbnail link to. */
export function publicationLink(pub: Publication): string {
  return pub.projectPage ?? `https://arxiv.org/abs/${pub.arxiv}`;
}
