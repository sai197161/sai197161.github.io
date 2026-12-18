/* ==========================================================================
   content.js — EVERYTHING ON THE SITE COMES FROM THIS FILE.
   To update the site you only ever edit this file (and drop files into
   /assets or /resumes). No build step: save, refresh, done.

   - New project:  copy one block in `projects`, change the fields,
                   put the image in assets/projects/ (optional).
   - New resume:   drop the PDF in resumes/, add a line to `resumes`.
   - New post:     add a block to `posts` (markdown goes in `body`).
   - Hide writing: set `showWriting: false`.

   Text fields in backticks (`...`) are markdown: **bold**, *italic*,
   [links](https://...), `code`, - lists, ## headings, ``` code blocks ```.
   ========================================================================== */

window.SITE = {
  name: "Sai Gayathri Prakash",

  tagline: "CS @ Georgia Tech",
  about: `I like math.`,

  contact: {
    email: "saigayathri.prakash@gmail.com",
    github: "sai197161",
    linkedin: "sai-gayathri-prakash-630990277",
    other: [],
  },

  hero: {
    video: "assets/hero.mp4",
    credit: "",
    tracker: true,
  },

  // Resume variants
  resumes: [
    { id: "swe", label: "software engineering", file: "resumes/swe.pdf", updated: "2026-12" },
    { id: "research", label: "research", file: "resumes/research.pdf", updated: "2026-12" },
  ],

  // Where the "want more?" tile at the end of the projects strip points.
  moreProjectsUrl: "https://github.com/sai197161",

  /* ------------------------------------------------------------------------
     PROJECTS -> order here.
     slug:     url-safe id (#/projects/<slug>)
     image:    path or URL; leave "" for an auto-generated cover
     skills:   used = what you built it with, learned = what you picked up
     links:    repo / live / more (more = any extra link: paper, video, demo).
               If `more` is empty but `body` exists, "more" jumps to the write-up.
     body:     optional long write-up (markdown)
     ------------------------------------------------------------------------ */
  projects: [
    {
      slug: "example-perception",
      title: "Project title",
      year: "2026",
      role: "Solo · course project",
      summary: "One line that shows on the card.",
      description: `Two to four sentences: the problem, what you built, and the
result. Replace this with a real project.`,
      image: "",
      skills: {
        used: ["Python", "OpenCV", "ROS 2"],
        learned: ["Kalman filtering", "Camera calibration"],
      },
      links: { repo: "https://github.com/sai197161", live: "", more: "" },
    },
    {
      slug: "example-systems",
      title: "Another project",
      year: "2025",
      role: "Team of 4",
      summary: "One line that shows on the card.",
      description: `Short description of the project.`,
      image: "",
      skills: { used: ["C++", "Linux"], learned: ["Cache simulation"] },
      links: { repo: "", live: "", more: "" },
    },
    {
      slug: "example-game",
      title: "Third project",
      year: "2025",
      role: "Solo",
      summary: "One line that shows on the card.",
      description: `Short description of the project.`,
      image: "",
      skills: { used: ["Godot", "GDScript"], learned: ["Editor plugins"] },
      links: { repo: "", live: "", more: "" },
    },
  ],

  /* ------------------------------------------------------------------------
     WRITING — notes, research logs, project write-ups. Newest first is
     handled automatically (sorted by date).
     ------------------------------------------------------------------------ */
  showWriting: true,
  posts: [
    {
      slug: "hello-blob-tracker",
      title: "The blob tracker on the home page",
      date: "2026-12-13",
      tags: ["computer vision", "javascript"],
      summary: "Background subtraction, connected components and a greedy tracker in ~200 lines of browser JS.",
      body: `Every frame of the video on the home page goes through a tiny CV pipeline:

1. **Downsample** the frame to ~192×108 and convert to grayscale.
2. **Background model**: an exponential running average, \`bg = (1-α)·bg + α·frame\`.
3. **Foreground mask**: pixels where \`|frame − bg|\` beats a threshold, then one dilation pass.
4. **Connected components** (4-connectivity flood fill) → bounding boxes, filtered by area.
5. **Tracking**: greedy nearest-centroid matching to last frame's tracks, so IDs persist.

It's deliberately simple: no learned detector, no Kalman filter. That would be a good next step.`,
    },
  ],
};
